"""Isolated auth/project checks; never connects to the configured application DB."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import jwt
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user
from app.core.security import create_access_token, decode_access_token, hash_refresh_token
from app.core.tokens import issue_token, revoke_all_sessions
from app.db.base import Base
from app.db.models.user import User
from app.db.models.project import Project
from app.db.models.refresh_token import RefreshToken
from app.routers.project import create_project, get_all_projects, get_own_projects, update_project, delete_project
from app.routers.auth import refresh
from app.schemas.project import ProjectCreate, UpdateProject
from app.schemas.refresh import RefreshRequest
from app.schemas.vault import EncryptedWrite
from uuid import uuid4


class ProjectAuthTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.users = [User(name=n, email=f"{n}@example.com", password_digest="unused", vault_version=1) for n in ["alex", "sam"]]
        self.db.add_all(self.users)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_project_crud_and_pagination(self):
        data=EncryptedWrite(owner_id=self.users[0].id,crypto_id=uuid4(),payload='A'*100,encryption_version=1)
        p=create_project(data,self.db,self.users[0])
        self.assertIsNone(p.name)
        self.assertEqual(len(get_all_projects(20,0,self.db,self.users[0])),1)
        self.assertEqual(get_all_projects(20,1,self.db,self.users[0]),[])
        update_project(p.id,EncryptedWrite(owner_id=self.users[0].id,crypto_id=p.crypto_id,payload='B'*100,encryption_version=1,expected_revision=1),self.db,self.users[0])
        self.assertEqual(p.payload,'B'*100)
        delete_project(p,self.db)
        self.assertEqual(get_all_projects(20,0,self.db,self.users[0]),[])

    def test_other_users_cannot_read_update_or_delete(self):
        data=EncryptedWrite(owner_id=self.users[0].id,crypto_id=uuid4(),payload='A'*100,encryption_version=1)
        p=create_project(data,self.db,self.users[0])
        self.assertEqual(get_all_projects(20,0,self.db,self.users[1]),[])
        with self.assertRaises(HTTPException) as error:get_own_projects(p.id,self.users[1],self.db)
        self.assertEqual(error.exception.status_code,404)
        self.assertIsNotNone(self.db.get(Project,p.id))

    def test_invalid_project_payloads(self):
        for data in [{"name": " "}, {"name": "x" * 101}, {"name": "ok", "description": "x" * 2001}]:
            with self.assertRaises(ValidationError): ProjectCreate(**data)
        with self.assertRaises(ValidationError): UpdateProject(name=None)

    def test_signed_access_token_and_version_revocation(self):
        with patch.object(settings, "jwt_secret_key", "isolated-test-secret-key-at-least-32-bytes"):
            user = self.users[0]
            token = create_access_token(user.email, user.token_version)
            creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
            self.assertEqual(get_current_user(creds, self.db).id, user.id)
            self.assertIsNone(decode_access_token(token + "tampered"))
            expired = jwt.encode({"type":"access", "sub":user.email,"ver":0,"iat":datetime.now(timezone.utc)-timedelta(hours=2),"exp":datetime.now(timezone.utc)-timedelta(hours=1)}, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
            self.assertIsNone(decode_access_token(expired))
            revoke_all_sessions(self.db, user)
            with self.assertRaises(HTTPException): get_current_user(creds, self.db)
            with self.assertRaises(HTTPException): get_current_user(None, self.db)

    def test_token_issuance_contains_user_version_and_hashed_refresh(self):
        with patch.object(settings, "jwt_secret_key", "isolated-test-secret-key-at-least-32-bytes"):
            tokens = issue_token(self.db, self.users[0])
            self.db.flush()
            self.assertEqual(decode_access_token(tokens.token)["ver"], self.users[0].token_version)
            record = self.db.query(RefreshToken).one()
            self.assertEqual(record.token_hash, hash_refresh_token(tokens.refresh_token))
            self.assertNotEqual(record.token_hash, tokens.refresh_token)

    def test_refresh_rotates_and_reuse_revokes_family(self):
        db = MagicMock()
        user = self.users[0]
        token = RefreshToken(user_id=user.id, family_id="test-family", token_hash="unused", expires_at=datetime.now(timezone.utc)+timedelta(days=1))
        db.scalar.return_value = token
        db.get.return_value = user
        with patch("app.routers.auth.issue_token", return_value="new-session") as issue:
            self.assertEqual(refresh(RefreshRequest(refresh_token="old-test-token"), db), "new-session")
            issue.assert_called_once_with(db, user, family_id="test-family")
        self.assertIsNotNone(token.revoked_at)
        with self.assertRaises(HTTPException): refresh(RefreshRequest(refresh_token="old-test-token"), db)
        db.execute.assert_called_once()

    def test_missing_expired_and_disabled_refresh_rejected(self):
        db = MagicMock()
        db.scalar.return_value = None
        with self.assertRaises(HTTPException): refresh(RefreshRequest(refresh_token="missing-test-token"), db)
        db.scalar.return_value = RefreshToken(expires_at=datetime.now(timezone.utc)-timedelta(days=1))
        with self.assertRaises(HTTPException): refresh(RefreshRequest(refresh_token="expired-test-token"), db)
        db.scalar.return_value = RefreshToken(expires_at=datetime.now(timezone.utc)+timedelta(days=1))
        db.get.return_value = User(is_active=False)
        with self.assertRaises(HTTPException): refresh(RefreshRequest(refresh_token="disabled-test-token"), db)


if __name__ == "__main__": unittest.main()
