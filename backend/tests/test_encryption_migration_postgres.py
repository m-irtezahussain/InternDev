"""Run only against the disposable PostgreSQL service named below."""
import unittest
from unittest.mock import patch,PropertyMock
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine,text,make_url,inspect
from app.core.config import settings

class MigrationTests(unittest.TestCase):
    def test_upgrade_preserves_plaintext_and_accounts(self):
        url=make_url('postgresql+psycopg://postgres:isolated-migration-test@interndev-encryption-test-db/postgres')
        engine=create_engine(url)
        config=Config('/app/alembic.ini')
        with patch.object(type(settings),'database_url',new_callable=PropertyMock,return_value=url):
            command.upgrade(config,'d032a9c74b18')
            with engine.begin() as connection:
                connection.execute(text("INSERT INTO users (id,name,email,password_digest,is_active) VALUES (1,'Existing','migration@example.com','unchanged-digest',true)"))
                connection.execute(text("INSERT INTO projects (id,user_id,name,description) VALUES (1,1,'Existing project','Existing description')"))
                connection.execute(text("INSERT INTO notes (id,user_id,project_id,title,content,content_format) VALUES (1,1,1,'Existing note','Existing content','plain')"))
            command.upgrade(config,'head')
            with engine.connect() as connection:
                self.assertEqual(connection.execute(text('SELECT name,password_digest,vault_version FROM users')).one(),('Existing','unchanged-digest',0))
                self.assertEqual(connection.execute(text('SELECT name,description,encryption_version,revision,payload FROM projects')).one(),('Existing project','Existing description',0,0,None))
                self.assertEqual(connection.execute(text('SELECT title,content,content_format,project_id FROM notes')).one(),('Existing note','Existing content','plain',1))
                self.assertEqual(len(connection.scalar(text('SELECT crypto_id FROM notes'))),36)
                self.assertEqual(connection.scalar(text('SELECT version_num FROM alembic_version')),'7ac1340f582e')
                self.assertTrue(inspect(connection).has_table('credentials'))
                self.assertTrue(next(column for column in inspect(connection).get_columns('notes') if column['name']=='title')['nullable'])
        engine.dispose()

if __name__=='__main__':unittest.main()
