"""Verify credential uniqueness without touching the application database."""
import unittest

from sqlalchemy import UniqueConstraint, create_engine, select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models.user import User
from app.db.models.project import Project
from app.db.models.notes import Note
from app.db.models.credentials import Credential


class CredentialModelTests(unittest.TestCase):
    def test_unique_constraint_names_both_columns(self):
        for model in [Credential, Project, Note]:
            with self.subTest(model=model.__name__):
                self.assertIsInstance(model.__table_args__, tuple)
                constraints = [
                    constraint for constraint in model.__table__.constraints
                    if isinstance(constraint, UniqueConstraint)
                ]
                self.assertEqual(len(constraints), 1)
                self.assertEqual(list(constraints[0].columns.keys()), ["user_id", "crypto_id"])

    def test_crypto_identity_is_unique_per_owner(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        try:
            with Session(engine) as db:
                users = [
                    User(name=name, email=f"{name}@example.com", password_digest="unused")
                    for name in ["first", "second"]
                ]
                db.add_all(users)
                db.commit()
                crypto_id = "08d2f4be-6a4c-4aa5-bcaa-c4568b61c328"
                for user in users:
                    db.add(Credential(user_id=user.id, crypto_id=crypto_id, payload="A" * 100))
                db.commit()

                db.add(Credential(user_id=users[0].id, crypto_id=crypto_id, payload="B" * 100))
                with self.assertRaises(IntegrityError):
                    db.commit()
                db.rollback()
                self.assertEqual(db.scalar(select(func.count()).select_from(Credential)), 2)
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
