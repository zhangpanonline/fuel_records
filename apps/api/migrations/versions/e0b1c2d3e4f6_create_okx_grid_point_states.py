"""create okx grid point states

Revision ID: e0b1c2d3e4f6
Revises: d9a1b2c3e4f5
Create Date: 2026-12-18 13:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e0b1c2d3e4f6'
down_revision: Union[str, Sequence[str], None] = 'd9a1b2c3e4f5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """建网格挂单点状态表：人工标记每个点是否有挂单在途。"""
    op.create_table(
        'okx_grid_point_states',
        sa.Column('user_id', sa.Integer(), nullable=False, comment='所属用户'),
        sa.Column('grid_price', sa.Numeric(precision=18, scale=4), nullable=False, comment='挂单点价格（U）'),
        sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False, comment='是否进行中（有挂单在途，绿色）'),
        sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'grid_price', name='uq_okx_grid_point_states_user_point'),
    )


def downgrade() -> None:
    """回滚：删表。"""
    op.drop_table('okx_grid_point_states')
