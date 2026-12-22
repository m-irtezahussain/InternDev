"""Distinguish existing plain text from rich-text note documents."""
from alembic import op
import sqlalchemy as sa
revision = "d032a9c74b18"
down_revision = "c21d6f90a723"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.add_column("notes", sa.Column("content_format", sa.String(16), nullable=False, server_default="plain"))

def downgrade() -> None:
    op.drop_column("notes", "content_format")
