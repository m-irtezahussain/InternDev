"""Add encrypted storage without deleting existing plaintext records."""
from uuid import uuid4
from alembic import op
import sqlalchemy as sa
revision = "e14f8a02c9b1"
down_revision = "d032a9c74b18"
branch_labels = None
depends_on = None

def upgrade():
    for name, length in [("vault_salt",22),("wrapped_vault_key",96),("recovery_wrapped_key",96),("recovery_digest",255)]:
        op.add_column("users",sa.Column(name,sa.String(length),nullable=True))
    op.add_column("users",sa.Column("vault_version",sa.Integer(),nullable=False,server_default="0"))
    for table in ["projects","notes"]:
        op.add_column(table,sa.Column("crypto_id",sa.String(36),nullable=True))
        op.add_column(table,sa.Column("payload",sa.Text(),nullable=True))
        op.add_column(table,sa.Column("encryption_version",sa.Integer(),nullable=False,server_default="0"))
        op.add_column(table,sa.Column("revision",sa.Integer(),nullable=False,server_default="0"))
        connection=op.get_bind()
        for row in connection.execute(sa.text(f"SELECT id FROM {table}")):
            connection.execute(sa.text(f"UPDATE {table} SET crypto_id=:crypto_id WHERE id=:id"),{"crypto_id":str(uuid4()),"id":row.id})
        op.alter_column(table,"crypto_id",nullable=False)
        op.create_unique_constraint(f"uq_{table}_owner_crypto_id",table,["user_id","crypto_id"])
    op.alter_column("projects","name",nullable=True)
    for name in ["title","content","content_format"]:
        op.alter_column("notes",name,nullable=True)
    op.alter_column("notes","content_format",server_default=None)

def downgrade():
    # Reverting would discard vault keys and make encrypted records unrecoverable.
    raise RuntimeError("Encryption migration cannot be downgraded safely. Restore a complete pre-migration backup instead.")
