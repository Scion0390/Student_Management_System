"""add payment idempotency key

Revision ID: 8a3b8370d42e
Revises: 2ba2f5b7c9c9
"""

from alembic import op
import sqlalchemy as sa


# Revision identifiers
revision = "8a3b8370d42e"
down_revision = "2ba2f5b7c9c9"
branch_labels = None
depends_on = None


# ==========================================
# UPGRADE
# ==========================================

def upgrade():

    op.add_column(
        "fee_payments",
        sa.Column(
            "idempotency_key",
            sa.String(length=36),
            nullable=True
        )
    )

    op.create_unique_constraint(
        "unique_payment_idempotency_key",
        "fee_payments",
        ["idempotency_key"]
    )


# ==========================================
# DOWNGRADE
# ==========================================

def downgrade():

    op.drop_constraint(
        "unique_payment_idempotency_key",
        "fee_payments",
        type_="unique"
    )

    op.drop_column(
        "fee_payments",
        "idempotency_key"
    )