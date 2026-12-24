"""Verify credential migration constraints without touching the application DB."""
import importlib.util
from pathlib import Path
import unittest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError


class CredentialMigrationTests(unittest.TestCase):
    def test_upgrade_constraints_and_downgrade(self):
        path = Path('/app/alembic/versions/7ac1340f582e_credentials_storage.py')
        if not path.exists(): path = Path(__file__).resolve().parents[1] / 'alembic/versions/7ac1340f582e_credentials_storage.py'
        spec = importlib.util.spec_from_file_location('credential_migration', path)
        migration = importlib.util.module_from_spec(spec); spec.loader.exec_module(migration)
        engine = create_engine('sqlite://')
        with engine.begin() as connection:
            connection.execute(text('PRAGMA foreign_keys=ON'))
            connection.execute(text('CREATE TABLE users (id INTEGER PRIMARY KEY)'))
            connection.execute(text('CREATE TABLE projects (id INTEGER PRIMARY KEY)'))
            connection.execute(text('INSERT INTO users VALUES (1),(2)'))
            connection.execute(text('INSERT INTO projects VALUES (42)'))
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
                self.assertEqual({i['name'] for i in inspect(connection).get_indexes('credentials')}, {'ix_credentials_user_id', 'ix_credentials_project_id'})
                insert = text("INSERT INTO credentials (user_id,project_id,crypto_id,payload) VALUES (:owner,42,:identity,'opaque-ciphertext')")
                connection.execute(insert, {'owner': 1, 'identity': 'same-id'})
                connection.execute(insert, {'owner': 2, 'identity': 'same-id'})
                with self.assertRaises(IntegrityError): connection.execute(insert, {'owner': 1, 'identity': 'same-id'})
                with self.assertRaises(IntegrityError): connection.execute(insert, {'owner': 99, 'identity': 'missing-owner'})
                with self.assertRaises(IntegrityError): connection.execute(text("INSERT INTO credentials (user_id,crypto_id) VALUES (1,'missing-payload')"))
                connection.execute(text('DELETE FROM projects WHERE id=42'))
                self.assertEqual(connection.scalar(text('SELECT COUNT(*) FROM credentials WHERE project_id IS NULL')), 2)
                connection.execute(text('DELETE FROM users WHERE id=1'))
                self.assertEqual(connection.scalar(text('SELECT COUNT(*) FROM credentials')), 1)
                migration.downgrade(); self.assertFalse(inspect(connection).has_table('credentials'))
        engine.dispose()


if __name__ == '__main__': unittest.main()
