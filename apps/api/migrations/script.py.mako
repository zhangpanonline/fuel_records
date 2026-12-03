"""${message}

Revision ID: ${up_revision}
Revises: ${down_revision | comma,n}
Create Date: ${create_date}

"""
from typing import Sequence, Union
# 官方概念：typing 提供类型注解工具；Sequence=序列、Union=联合类型；Alembic 生成的 revision 变量用它们标注类型
# 当前实现：framework 同款，保持生成的迁移脚本类型标注完整

from alembic import op  # 官方概念：alembic.op 提供 create_table/add_column 等迁移操作 API；当前实现：upgrade/downgrade 里调它改 schema
import sqlalchemy as sa  # 官方概念：SQLAlchemy 是 ORM/核心 SQL 库；sa 是惯例别名；当前实现：生成的列类型用它（sa.Column/sa.Integer）
${imports if imports else ""}
# 官方概念：Mako 的条件表达式——autogenerate 检测到需要额外 import 时填入，否则留空
# 当前实现：framework 同款占位

# revision identifiers, used by Alembic.
revision: str = ${repr(up_revision)}  # 官方概念：repr 把字符串转成带引号的 Python 字面量；当前实现：填入本次 revision id
down_revision: Union[str, Sequence[str], None] = ${repr(down_revision)}
branch_labels: Union[str, Sequence[str], None] = ${repr(branch_labels)}
depends_on: Union[str, Sequence[str], None] = ${repr(depends_on)}


def upgrade() -> None:
    """Upgrade schema."""
    ${upgrades if upgrades else "pass"}
    # 官方概念：upgrade 是 Alembic 执行 upgrade 命令时调用的函数
    # 当前实现：autogenerate 把建表/加列语句填这里；空迁移则填 pass


def downgrade() -> None:
    """Downgrade schema."""
    ${downgrades if downgrades else "pass"}
    # 官方概念：downgrade 是回滚时调用的函数；当前实现：autogenerate 把 drop 语句填这里
