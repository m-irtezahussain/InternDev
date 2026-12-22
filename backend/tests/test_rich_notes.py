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


    def test_note_crud_preserves_legacy_and_rich_documents(self):
        from sqlalchemy.orm import Session
        from app.db.base import Base
        from app.db.models.user import User
        from app.db.models.project import Project
        from app.db.models.notes import Note
        from app.routers.note import create_note, update_note, get_owned_note, delete_note
        from app.schemas.note import NoteUpdate
        engine=create_engine('sqlite://')
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            user=User(name='Test',email='test@example.com',password_digest='unused')
            db.add(user);db.flush()
            project=Project(id=42,user_id=user.id,name='Example')
            db.add(project);db.commit()
            legacy=create_note(NoteCreate(title='Old',content='<b>literal</b>'),user,db)
            update_note(NoteUpdate(title='Rename only'),legacy,user,db)
            self.assertEqual(legacy.content_format,'plain')
            self.assertEqual(legacy.content,'<b>literal</b>')
            rich=create_note(NoteCreate(title='Rich',content=document([{'type':'bold'}]),content_format='tiptap',project_id=42),user,db)
            self.assertEqual(get_owned_note(rich.id,user,db).content_format,'tiptap')
            legacy_id=legacy.id
            update_note(NoteUpdate(content=document(),content_format='tiptap'),legacy,user,db)
            self.assertEqual(legacy.id,legacy_id)
            self.assertEqual(legacy.content_format,'tiptap')
            delete_note(rich,db)
            self.assertIsNone(db.get(Note,rich.id))
        engine.dispose()


if __name__ == '__main__': unittest.main()
