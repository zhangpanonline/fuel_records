"""共享内核 ORM 声明式基类：所有域模型继承它，把列定义收进同一份元数据。"""

from datetime import datetime  # 官方概念：datetime 是 Python 标准库的日期时间类型；当前实现：created_at/updated_at 的类型注解用它

from sqlalchemy import DateTime, Identity, func  # 官方概念：SQLAlchemy 是 ORM 库；DateTime=列类型、Identity=自增策略、func=SQL 函数生成器
from sqlalchemy.orm import DeclarativeBase, Mapped, declared_attr, mapped_column  # 官方概念：orm 子模块提供声明式映射工具

# 官方概念：DeclarativeBase 是声明式映射的根类；所有模型继承它，列定义才会被收进 Base.metadata
# 当前实现：放在 fuel_core 而非 api，让 domain-fuel 能正向依赖共享内核；Alembic 的 target_metadata 指向它
class Base(DeclarativeBase):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        # 官方概念：declared_attr.directive 让每个子类动态生成自己的类属性；directive 用于 __tablename__ 这类 SQLAlchemy 指令
        # 当前实现：表名默认取类名小写；本批两张表显式覆盖为 vehicles / fuel_records，对齐 v1
        return cls.__name__.lower()


class IDMixin:
    """自增主键 mixin：给模型加一个 Identity 主键列。"""
    # 官方概念：Mapped[int] 告诉 ORM 这是映射到 int 列的字段；mapped_column 定义列的具体属性
    # 当前实现：PostgreSQL 的 IDENTITY 自增主键，framework 同款
    id: Mapped[int] = mapped_column(Identity(), primary_key=True)


class TimestampMixin:
    """时间戳 mixin：创建时间与更新时间，由数据库服务端填值。"""
    # 官方概念：server_default=func.now() 表示默认值由数据库计算（SQL 的 now()），而非 Python 传入
    # 当前实现：created_at 插入时填一次；updated_at 插入时填、行更新时由 onupdate 自动刷新
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )
