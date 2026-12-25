"""create matches, balls, and innings_scores tables

Revision ID: 0002_matches_balls
Revises: 0001_create_users_table
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_matches_balls"
down_revision: Union[str, Sequence[str], None] = "0001_create_users_table"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    match_status_enum = sa.Enum("upcoming", "live", "completed", name="match_status")
    op.create_table(
        "matches",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("team_a", sa.String(length=80), nullable=False),
        sa.Column("team_b", sa.String(length=80), nullable=False),
        sa.Column(
            "status",
            match_status_enum,
            server_default="live",
            nullable=False,
        ),
        sa.Column(
            "current_innings",
            sa.Integer(),
            server_default="1",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "balls",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("over_number", sa.Integer(), nullable=False),
        sa.Column("ball_number", sa.Integer(), nullable=False),
        sa.Column("batter", sa.String(length=120), nullable=False),
        sa.Column("bowler", sa.String(length=120), nullable=False),
        sa.Column("runs_batter", sa.Integer(), nullable=False),
        sa.Column("extras", sa.Integer(), nullable=False),
        sa.Column("total_runs", sa.Integer(), nullable=False),
        sa.Column("wicket", sa.Boolean(), nullable=False),
        sa.Column("wicket_type", sa.String(length=40), nullable=True),
        sa.Column("extra_type", sa.String(length=20), nullable=True),
        sa.Column("commentary", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "seq", name="uq_balls_match_seq"),
    )
    op.create_index("ix_balls_match_id", "balls", ["match_id"], unique=False)
    op.create_index("ix_balls_match_id_seq", "balls", ["match_id", "seq"], unique=False)

    op.create_table(
        "innings_scores",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("total_runs", sa.Integer(), nullable=False),
        sa.Column("wickets", sa.Integer(), nullable=False),
        sa.Column("legal_balls", sa.Integer(), nullable=False),
        sa.Column("overs", sa.String(length=16), nullable=False),
        sa.Column("run_rate", sa.Float(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "innings", name="uq_innings_scores_match_innings"),
    )
    op.create_index(
        "ix_innings_scores_match_id", "innings_scores", ["match_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_innings_scores_match_id", table_name="innings_scores")
    op.drop_table("innings_scores")
    op.drop_index("ix_balls_match_id_seq", table_name="balls")
    op.drop_index("ix_balls_match_id", table_name="balls")
    op.drop_table("balls")
    op.drop_table("matches")
    sa.Enum("upcoming", "live", "completed", name="match_status").drop(
        op.get_bind(), checkfirst=True
    )
