"""create okx grid cycles

Revision ID: d9a1b2c3e4f5
Revises: c4d8e2f10a63
Create Date: 2026-12-18 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd9a1b2c3e4f5'
down_revision: Union[str, Sequence[str], None] = 'c4d8e2f10a63'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """建网格套利交易循环表：按 user_id 隔离。"""
    op.create_table(
        'okx_grid_cycles',
        sa.Column('user_id', sa.Integer(), nullable=False, comment='所属用户'),
        sa.Column('grid_price', sa.Numeric(precision=18, scale=4), nullable=False, comment='挂单点价格（U）'),
        sa.Column('invest_amount', sa.Numeric(precision=20, scale=8), nullable=False, comment='买入投入金额（USDT）'),
        sa.Column('buy_time', sa.DateTime(timezone=True), nullable=False, comment='买入时间'),
        sa.Column('buy_fill_price', sa.Numeric(precision=20, scale=8), nullable=False, comment='实际买入成交价（USDT）'),
        sa.Column('buy_fee_type', sa.String(length=10), server_default='maker', nullable=False, comment='买入手续费类型 maker/taker'),
        sa.Column('sell_time', sa.DateTime(timezone=True), nullable=True, comment='卖出时间'),
        sa.Column('sell_fill_price', sa.Numeric(precision=20, scale=8), nullable=True, comment='实际卖出成交价（USDT）'),
        sa.Column('sell_fee_type', sa.String(length=10), nullable=True, comment='卖出手续费类型 maker/taker'),
        sa.Column('note', sa.Text(), nullable=True, comment='备注'),
        sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )


def downgrade() -> None:
    """回滚：删表。"""
    op.drop_table('okx_grid_cycles')
