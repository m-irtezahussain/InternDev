import importlib.util
import json
from pathlib import Path
import unittest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from pydantic import ValidationError
from sqlalchemy import create_engine, text
from app.schemas.note import NoteCreate


def document(marks=None):
    return json.dumps({"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Keep <script> as text", "marks":marks or []}]}]})


class RichNotesTests(unittest.TestCase):
    def test_existing_text_remains_plain(self):
        note = NoteCreate(title="Legacy", content="<b>not markup</b>\nNext line")
        self.assertEqual(note.content_format, "plain")
        self.assertEqual(note.content, "<b>not markup</b>\nNext line")

    def test_formatting_and_links(self):
        marks = [{"type":"bold"}, {"type":"underline"}, {"type":"textStyle","attrs":{"fontSize":"24px","color":"var(--note-ink-blue)"}}, {"type":"link","attrs":{"href":"https://example.com","target":"_blank","rel":"noopener noreferrer"}}]
        self.assertEqual(NoteCreate(title="Rich", content=document(marks), content_format="tiptap").content_format, "tiptap")

    def test_unsafe_or_malformed_documents_rejected(self):
        invalid = ["not json", "[]", json.dumps({"type":"script"}), json.dumps({"type":[]}), document([{"type":"link","attrs":{"href":"javascript:alert(1)"}}]), document([{"type":"textStyle","attrs":{"color":"url(https://example.com)"}}]), document([{"type":"textStyle","attrs":{"fontSize":[]}}]), document([{"type":"textStyle","attrs":{"fontSize":"999px"}}])]
        for content in invalid:
            with self.subTest(content=content), self.assertRaises(ValidationError):
                NoteCreate(title="Invalid", content=content, content_format="tiptap")

    def test_content_limits(self):
        with self.assertRaises(ValidationError): NoteCreate(title="Long", content="x"*50001)
        with self.assertRaises(ValidationError): NoteCreate(title="Long", content="x"*200001, content_format="tiptap")

    def test_migration_preserves_existing_text(self):
        path = Path('/app/alembic/versions/d032a9c74b18_note_content_format.py')
        spec = importlib.util.spec_from_file_location('rich_notes_migration',path)
        migration=importlib.util.module_from_spec(spec);spec.loader.exec_module(migration)
        engine=create_engine('sqlite://')
        with engine.begin() as connection:
            connection.execute(text('CREATE TABLE notes (id INTEGER PRIMARY KEY, content TEXT NOT NULL)'))
            connection.execute(text("INSERT INTO notes VALUES (1, '<b>old text</b>')"))
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
                self.assertEqual(connection.execute(text('SELECT content, content_format FROM notes')).one(), ('<b>old text</b>','plain'))
        engine.dispose()


    def test_legacy_content_remains_available_for_browser_migration(self):
        from sqlalchemy.orm import Session
        from app.db.base import Base
        from app.db.models.user import User
        from app.db.models.project import Project
        from app.db.models.notes import Note
        from app.routers.vault import legacy
        engine=create_engine('sqlite://');Base.metadata.create_all(engine)
        with Session(engine) as db:
            user=User(name='Test',email='test@example.com',password_digest='unused',vault_version=1)
            db.add(user);db.flush()
            note=Note(user_id=user.id,title='Rich legacy',content=document([{'type':'bold'}]),content_format='tiptap')
            db.add(note);db.commit()
            exported=legacy('notes',20,user,db)[0]
            self.assertEqual(exported.content,note.content)
            self.assertEqual(exported.content_format,'tiptap')
        engine.dispose()


if __name__ == '__main__': unittest.main()
