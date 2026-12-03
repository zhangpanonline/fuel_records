"""支出分类 ORM 模型：自引用树，固定三级。"""

from sqlalchemy import ForeignKey, Integer, SmallInteger, String  # 官方概念：ForeignKey 声明外键；SmallInteger 映射 SMALLINT；当前实现：parent_id 自引用、user_id 指向 users.id
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：声明式映射工具；当前实现：把注解转成列定义

from fuel_core.orm import Base, IDMixin, TimestampMixin  # 当前实现：共用内核 Base，Alembic 元数据统一


class ExpenseCategory(Base, IDMixin, TimestampMixin):
    """分类表：parent_id 为空即一级；level 由服务端按父节点推导。"""

    __tablename__ = "expense_categories"
    # 官方概念：显式表名；当前实现：沿用 v1 表名，批 10 导入历史分类树

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, comment="所属用户")
    # 官方概念：Integer 列；当前实现：暂不建 users 外键

    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("expense_categories.id"), nullable=True, comment="父分类 id，NULL 表示一级"
    )
    # 官方概念：自引用外键指向本表主键；当前实现：树形结构靠 parent_id 表达，不用 relationship 也能查询

    name: Mapped[str] = mapped_column(String(50), nullable=False, comment="分类名称")
    # 官方概念：String(50) 映射 VARCHAR(50)；当前实现：与记账记录的冗余分类名对应

    level: Mapped[int] = mapped_column(SmallInteger, nullable=False, comment="层级：1 / 2 / 3")
    # 官方概念：SmallInteger 省空间；当前实现：服务端强制 level = parent.level + 1 且 <= 3

    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0", comment="排序权重")
    # 官方概念：default 是 ORM 侧默认值，server_default 是数据库侧默认值；两者并存可覆盖绕过 ORM 的写入
    # 当前实现：与 v1 一致，按 id 升序即展示顺序（sort_order 全 0），但仍保留排序字段


# 官方概念：IDMixin / TimestampMixin 注入 id、created_at、updated_at；当前实现：分类出参不需要时间戳，由 schema 裁剪
