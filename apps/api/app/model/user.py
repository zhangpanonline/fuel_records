"""用户 ORM 模型：认证域的核心表，四张业务表的 user_id 外键指向它。"""

from sqlalchemy import Boolean, String, text  # 官方概念：String/Boolean 是列类型、text 生成原生 SQL 片段；当前实现：用户名唯一、账号可停用
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：Mapped 标记类型注解，mapped_column 生成真实列

from fuel_core.orm import Base, IDMixin, TimestampMixin  # 当前实现：共用共享内核的声明式基类


class User(Base, IDMixin, TimestampMixin):
    """用户表：字段对齐 v1，出参按契约补 created_at。"""

    __tablename__ = "users"
    # 官方概念：显式表名；当前实现：批 10 历史用户按原主键导入

    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, comment="用户名")
    email: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True, comment="邮箱")
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False, comment="bcrypt 哈希（含盐）")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"), comment="是否激活")
    # 官方概念：unique=True 生成唯一约束；server_default 给绕过 ORM 的写入兜底
    # 当前实现：密码只存 bcrypt 哈希；created_at 由 TimestampMixin 提供，满足前端 UserInfo.created_at? 字段
