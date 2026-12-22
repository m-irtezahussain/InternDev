"""Exercise the notes migration on an isolated database, including constraints."""
import importlib.util
from pathlib import Path
import unittest

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError


class NotesMigrationTests(unittest.TestCase):
    def test_upgrade_constraints_and_downgrade(self):
        path = Path('/app/alembic/versions/c21d6f90a723_create_notes_table.py')
        if not path.exists():
            path = Path(__file__).resolve().parents[1] / 'alembic/versions/c21d6f90a723_create_notes_table.py'
        spec = importlib.util.spec_from_file_location('notes_migration', path)
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        engine = create_engine('sqlite://')
        with engine.begin() as connection:
            connection.execute(text('PRAGMA foreign_keys=ON'))
            connection.execute(text('CREATE TABLE users (id INTEGER PRIMARY KEY)'))
            connection.execute(text('CREATE TABLE projects (id INTEGER PRIMARY KEY)'))
            connection.execute(text('INSERT INTO users VALUES (1)'))
            connection.execute(text('INSERT INTO projects VALUES (42)'))
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
                inspector = inspect(connection)
                self.assertTrue(inspector.has_table('notes'))
                self.assertEqual({i['name'] for i in inspector.get_indexes('notes')}, {'ix_notes_user_id', 'ix_notes_project_id'})
                connection.execute(text("INSERT INTO notes (user_id, project_id, title, content) VALUES (1, 42, 'Project note', '')"))
                connection.execute(text("INSERT INTO notes (user_id, project_id, title, content) VALUES (1, NULL, 'Personal note', '')"))
                with self.assertRaises(IntegrityError):
                    connection.execute(text("INSERT INTO notes (user_id, project_id, title, content) VALUES (1, 99, 'Invalid project', '')"))
                connection.execute(text('DELETE FROM projects WHERE id=42'))
                self.assertEqual(connection.scalar(text('SELECT COUNT(*) FROM notes WHERE project_id IS NULL')), 2)
                connection.execute(text('DELETE FROM users WHERE id=1'))
                self.assertEqual(connection.scalar(text('SELECT COUNT(*) FROM notes')), 0)
                migration.downgrade()
                self.assertFalse(inspect(connection).has_table('notes'))
        engine.dispose()


if __name__ == '__main__':
    unittest.main()
