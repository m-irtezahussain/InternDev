"""Encryption plumbing tests use opaque fixtures and an isolated SQLite database."""
import unittest
from uuid import uuid4
from pydantic import ValidationError
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.db.base import Base
from app.db.models.user import User
from app.db.models.project import Project
from app.db.models.notes import Note
from app.db.models.refresh_token import RefreshToken
from app.schemas.vault import EncryptedWrite,VaultSetup,EncryptedItem
from app.services.encrypted_items import write
from app.routers.vault import legacy,status,setup
from app.core.security import hash_password,verify_password


def payload(owner,crypto_id=None,revision=0,project=None):
    return EncryptedWrite(owner_id=owner,crypto_id=crypto_id or uuid4(),payload="A"*100,encryption_version=1,expected_revision=revision,project_id=project)

class EncryptedVaultTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine('sqlite://');Base.metadata.create_all(self.engine);self.db=Session(self.engine)
        self.user=User(name='Existing',email='existing@example.com',password_digest=hash_password('old-password'))
        self.other=User(name='Other',email='other@example.com',password_digest='unused',vault_version=1)
        self.db.add_all([self.user,self.other]);self.db.commit()
    def tearDown(self):self.db.close();self.engine.dispose()
    def test_plaintext_preserved_until_individual_migration_then_cleared(self):
        project=Project(user_id=self.user.id,name='private name',description='private description')
        self.db.add(project);self.db.flush();note=Note(user_id=self.user.id,project_id=project.id,title='private title',content='private content',content_format='plain')
        self.db.add(note);self.db.commit()
        self.assertEqual(status(self.user,self.db).remaining,2)
        self.user.vault_version=1;self.db.commit()
        records=legacy('projects',20,self.user,self.db);self.assertEqual(records[0].name,'private name')
        write(self.db,self.user,'projects',payload(self.user.id,project.crypto_id),project.id,True)
        self.assertIsNone(project.name);self.assertIsNone(project.description);self.assertEqual(note.content,'private content')
        write(self.db,self.user,'notes',payload(self.user.id,note.crypto_id,project=project.id),note.id,True)
        self.assertIsNone(note.title);self.assertIsNone(note.content);self.assertIsNone(note.content_format)
        self.assertEqual(status(self.user,self.db).remaining,0)
        self.assertEqual(note.project_id,project.id)
        self.assertNotIn('content',EncryptedItem.model_validate(note).model_dump())
    def test_migration_is_resumable_and_idempotent(self):
        self.user.vault_version=1;record=Project(user_id=self.user.id,name='original');self.db.add(record);self.db.commit()
        data=payload(self.user.id,record.crypto_id)
        first=write(self.db,self.user,'projects',data,record.id,True)
        second=write(self.db,self.user,'projects',data,record.id,True)
        self.assertEqual(first.payload,second.payload);self.assertEqual(second.revision,1)
        self.assertEqual(legacy('projects',20,self.user,self.db),[])
    def test_ownership_revision_and_identity_enforced(self):
        self.user.vault_version=1
        item=write(self.db,self.user,'projects',payload(self.user.id))
        for actor,data in [(self.other,payload(self.other.id,item.crypto_id)),(self.user,payload(self.other.id,item.crypto_id)),(self.user,payload(self.user.id)),(self.user,payload(self.user.id,item.crypto_id,0))]:
            with self.assertRaises(HTTPException):write(self.db,actor,'projects',data,item.id)
        updated=write(self.db,self.user,'projects',payload(self.user.id,item.crypto_id,1),item.id)
        self.assertEqual(updated.revision,2)
    def test_plaintext_writes_and_invalid_wire_values_rejected(self):
        with self.assertRaises(ValidationError):EncryptedWrite(owner_id=1,name='plaintext',payload='A'*100,encryption_version=1,crypto_id=uuid4())
        for value in ['invalid padding=', 'A'*54, '<script>']:
            with self.assertRaises(ValidationError):EncryptedWrite(owner_id=1,payload=value,encryption_version=1,crypto_id=uuid4())
        with self.assertRaises(HTTPException):write(self.db,self.user,'projects',payload(self.user.id))
    def test_setup_preserves_accounts_and_replaces_legacy_auth_once(self):
        data=VaultSetup(expected_owner_id=self.user.id,salt='S'*22,auth_key='A'*43,wrapped_vault_key='W'*96,recovery_wrapped_key='R'*96,recovery_auth='C'*43)
        original_id=self.user.id;tokens=setup(data,self.user,self.db)
        self.assertTrue(tokens.token);self.assertEqual(self.user.id,original_id)
        self.assertTrue(verify_password(data.auth_key,self.user.password_digest));self.assertFalse(verify_password('old-password',self.user.password_digest))
        self.assertEqual(self.user.token_version,1);self.assertEqual(self.user.vault_version,1)
        with self.assertRaises(HTTPException):setup(data,self.user,self.db)
    def test_project_ownership_and_create_retry(self):
        self.user.vault_version=1
        first=payload(self.user.id)
        item=write(self.db,self.user,'projects',first)
        self.assertEqual(write(self.db,self.user,'projects',first).id,item.id)
        with self.assertRaises(HTTPException):write(self.db,self.other,'notes',payload(self.other.id,project=item.id))

    def test_encrypted_account_login_and_recovery(self):
        from app.routers.auth import login,recover,RecoveryRequest
        from app.schemas.session import LoginRequest
        data=VaultSetup(expected_owner_id=self.user.id,salt='S'*22,auth_key='A'*43,wrapped_vault_key='W'*96,recovery_wrapped_key='R'*96,recovery_auth='C'*43)
        setup(data,self.user,self.db)
        with self.assertRaises(HTTPException):login(LoginRequest(email=self.user.email,password='old-password'),self.db)
        self.assertTrue(login(LoginRequest(email=self.user.email,auth_key='A'*43),self.db).token)
        request=RecoveryRequest(email=self.user.email,recovery_credential='C'*43,salt='T'*22,auth_key='B'*43,wrapped_vault_key='X'*96,recovery_wrapped_key='Y'*96,recovery_auth='D'*43)
        self.assertTrue(recover(request,self.db).token)
        self.assertEqual(self.user.wrapped_vault_key,'X'*96)
        self.assertTrue(verify_password('B'*43,self.user.password_digest))
        with self.assertRaises(HTTPException):recover(request,self.db)

    def test_registration_requires_opaque_key_material(self):
        from app.schemas.user import CreateUser
        with self.assertRaises(ValidationError):CreateUser(name='Test',email='a@example.com',password='raw master password')
        with self.assertRaises(ValidationError):VaultSetup(salt='invalid=',auth_key='A'*43,wrapped_vault_key='W'*96,recovery_wrapped_key='R'*96,recovery_auth='C'*43)


if __name__=='__main__':unittest.main()
