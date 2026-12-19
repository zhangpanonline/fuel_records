"""add okx grid sell amount

Revision ID: f1a2b3c4d5e6
Revises: e0b1c2d3e4f6
Create Date: 2026-12-19 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'e0b1c2d3e4f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """交易记录新增实际卖出到手金额列：金额制不再计手续费。"""
    op.add_column(
        'okx_grid_cycles',
        sa.Column(
            'sell_amount',
            sa.Numeric(precision=20, scale=8),
            nullable=True,
            comment='实际卖出到手金额（USDT）',
        ),
    )


def downgrade() -> None:
    """回滚：删除卖出到手金额列。"""
    op.drop_column('okx_grid_cycles', 'sell_amount')
