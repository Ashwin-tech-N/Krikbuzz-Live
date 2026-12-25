"""add ai_commentary column to balls

Revision ID: 0005_add_ai_commentary
Revises: 0004_create_chat_messages
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_add_ai_commentary"
down_revision: Union[str, Sequence[str], None] = "0004_create_chat_messages"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "balls",
        sa.Column("ai_commentary", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("balls", "ai_commentary")
