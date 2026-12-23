from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True, hide_parameters=True)

sessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

def get_db():
    db = sessionLocal()
    try:
        yield db
    finally:
        db.close()