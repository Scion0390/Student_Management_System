"""create exam results table

Revision ID: 3351439ac249
Revises:
Create Date: 2026-12-08 15:27:49.775455
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '3351439ac249'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    op.create_table(
        'exam_results',

        sa.Column('id', sa.Integer(), nullable=False),

        sa.Column('exam_id', sa.Integer(), nullable=False),

        sa.Column('student_id', sa.Integer(), nullable=False),

        sa.Column('marks_obtained', sa.Numeric(6, 2), nullable=False),

        sa.Column('percentage', sa.Numeric(5, 2), nullable=False),

        sa.Column('grade', sa.String(5), nullable=False),

        sa.Column('status', sa.String(10), nullable=False),

        sa.Column('remarks', sa.String(255), nullable=True),

        sa.Column(
            'is_published',
            sa.Boolean(),
            nullable=False
        ),

        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),

        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            nullable=True
        ),

        sa.CheckConstraint(
            'marks_obtained >= 0',
            name='check_result_marks_non_negative'
        ),

        sa.CheckConstraint(
            'percentage BETWEEN 0 AND 100',
            name='check_result_percentage'
        ),

        sa.ForeignKeyConstraint(
            ['exam_id'],
            ['examinations.id'],
            ondelete='CASCADE'
        ),

        sa.ForeignKeyConstraint(
            ['student_id'],
            ['students.id'],
            ondelete='CASCADE'
        ),

        sa.PrimaryKeyConstraint('id'),

        sa.UniqueConstraint(
            'exam_id',
            'student_id',
            name='unique_student_exam_result'
        )
    )

    op.create_index(
        'ix_exam_results_exam_id',
        'exam_results',
        ['exam_id']
    )

    op.create_index(
        'ix_exam_results_student_id',
        'exam_results',
        ['student_id']
    )


def downgrade() -> None:

    op.drop_index(
        'ix_exam_results_student_id',
        table_name='exam_results'
    )

    op.drop_index(
        'ix_exam_results_exam_id',
        table_name='exam_results'
    )

    op.drop_table('exam_results')