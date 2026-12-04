"""add app artifacts

Revision ID: b7c4e1a92d30
Revises: 2c93d1fea1a2
Create Date: 2026-12-04 08:45:00.000000

"""
from typing import Sequence, Union
# 官方概念：typing 提供类型注解工具；Alembic 迁移脚本用 Sequence/Union 标注 revision 变量
# 当前实现：与批量生成的迁移保持同一写法

from alembic import op  # 官方概念：alembic.op 提供 schema 变更 API；当前实现：建/删表
import sqlalchemy as sa  # 官方概念：SQLAlchemy 核心列类型；当前实现：bytea 用 sa.LargeBinary

revision: str = 'b7c4e1a92d30'
# 官方概念：revision 是迁移链唯一标识；当前实现：接在 2c93d1fea1a2 之后
down_revision: Union[str, Sequence[str], None] = '2c93d1fea1a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """建发布产物表：APK 二进制存进 v2 库，替代旧 Supabase Storage 回源。"""
    op.create_table(
        'app_artifacts',
        sa.Column('name', sa.String(length=64), nullable=False, comment='产物名，固定 apk'),
        sa.Column('content', sa.LargeBinary(), nullable=False, comment='已签名 APK 二进制'),
        sa.Column('content_type', sa.String(length=128), nullable=False, comment='下载 MIME 类型'),
        sa.Column('size', sa.Integer(), nullable=False, comment='APK 字节数'),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False, comment='发版时间'),
        sa.PrimaryKeyConstraint('name'),
    )


def downgrade() -> None:
    """回滚：删表即可，无外键依赖。"""
    op.drop_table('app_artifacts')
