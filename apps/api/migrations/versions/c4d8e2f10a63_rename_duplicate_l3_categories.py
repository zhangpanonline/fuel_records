"""rename duplicate L3 categories (房费→月租 / 水果→鲜果)

Revision ID: c4d8e2f10a63
Revises: b7c4e1a92d30
Create Date: 2026-12-04 16:50:00.000000

"""
from typing import Sequence, Union
# 官方概念：typing 提供类型注解工具；Alembic 迁移脚本用 Sequence/Union 标注 revision 变量
# 当前实现：与批量生成的迁移保持同一写法

from alembic import op  # 官方概念：alembic.op 提供迁移操作 API；当前实现：取连接执行数据 UPDATE
import sqlalchemy as sa  # 官方概念：SQLAlchemy 核心；当前实现：用 sa.text 写参数化 SQL

revision: str = 'c4d8e2f10a63'
# 官方概念：revision 是迁移链唯一标识；当前实现：接在 b7c4e1a92d30 之后
down_revision: Union[str, Sequence[str], None] = 'b7c4e1a92d30'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# 官方概念：显式映射表把「改名」这种业务规则集中在一处，upgrade/downgrade 共用，避免两边写反
# 当前实现：2026-12-04 分类树消歧——仅处理 L3 与父 L2 完全同名的两处；其余近义/跨分支同名一律不碰
# 每项：(l1, l2, 旧 L3, 新 L3, L3 节点 id)；id 一起带上是为了在分类树里精确改名，不误伤同名节点
_RENAMES = [
    ('租房', '房费', '房费', '月租', 63),
    ('日常消费', '水果', '水果', '鲜果', 80),
]


def _apply(reverse: bool) -> None:
    """按映射表改分类节点名与账目分类快照。"""
    # 官方概念：op.get_bind() 拿到当前迁移连接；本项目用异步引擎跑迁移，text() SQL 经 greenlet 桥接执行
    # 当前实现：参数化绑定变量，中文名不拼进 SQL 字符串，避免注入与转义问题
    conn = op.get_bind()
    for l1, l2, old_l3, new_l3, category_id in _RENAMES:
        from_l3, to_l3 = (new_l3, old_l3) if reverse else (old_l3, new_l3)

        # 官方概念：ADR-003 分类名快照——账目分类名是冗余字符串，不是外键；改名必须同时改两边才彻底
        # 当前实现：分类树节点按 id 精确改名；WHERE name=from_l3 保证重复执行/回滚幂等，不动已改过的节点
        conn.execute(
            sa.text(
                "UPDATE expense_categories SET name = :to_name, updated_at = now() "
                "WHERE id = :cat_id AND name = :from_name"
            ),
            {"to_name": to_l3, "cat_id": category_id, "from_name": from_l3},
        )

        # 当前实现：历史账快照按完整三元组精确匹配；只命中该分支的记录，不误伤别处同名叶子
        conn.execute(
            sa.text(
                "UPDATE expenses SET category_l3 = :to_name, updated_at = now() "
                "WHERE category_l1 = :l1 AND category_l2 = :l2 AND category_l3 = :from_name"
            ),
            {"to_name": to_l3, "l1": l1, "l2": l2, "from_name": from_l3},
        )


def upgrade() -> None:
    """改名：房费→月租、水果→鲜果（分类节点 + 历史账快照）。"""
    _apply(reverse=False)


def downgrade() -> None:
    """回滚：月租→房费、鲜果→水果（分类节点 + 历史账快照）。"""
    _apply(reverse=True)
