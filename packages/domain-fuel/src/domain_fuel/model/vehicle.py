"""车辆表 ORM 模型：一辆车属于一个用户，下面挂多条加油记录。"""

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, text  # 官方概念：sqlalchemy 提供列类型与 SQL 表达式；ForeignKey 声明外键依赖
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：Mapped 是类型注解标记，mapped_column 把注解变成真实数据库列

from fuel_core.orm import Base, IDMixin, TimestampMixin  # 当前实现：从共享内核取声明式基类与两个公共 mixin，保持 api → domain-fuel → fuel-core 单向依赖


class Vehicle(Base, IDMixin, TimestampMixin):
    """车辆表：字段对齐 v1，user_id 在批 9 接入认证前固定填 1。"""

    __tablename__ = "vehicles"  # 官方概念：__tablename__ 是 SQLAlchemy 指令，指定模型对应的物理表名；当前实现：覆盖 Base 默认的类名小写，沿用 v1 表名方便批 10 迁移

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, comment="所属用户")
    # 官方概念：Mapped[int] + mapped_column(Integer) 声明一个非空整数列；nullable=False 让数据库也拒绝 NULL
    # 当前实现：暂不建指向 users.id 的外键（批 9 才有 users 表），但列保持 NOT NULL，批 10 迁历史数据时保留原值

    name: Mapped[str] = mapped_column(String(50), nullable=False, comment="车辆名称，如 KPT400")
    # 官方概念：String(50) 映射为 VARCHAR(50)，长度限制由数据库与 ORM 双重约束
    # 当前实现：车辆名必填，前端表单与 v1 一致

    plate: Mapped[str | None] = mapped_column(String(20), nullable=True, comment="车牌号")
    # 官方概念：Mapped[str | None] 表示 Python 侧允许 None；SQLAlchemy 会自动把 nullable 设为 True
    # 当前实现：车牌选填，前端 Vehicle.plate 字段可为空

    initial_mileage: Mapped[float] = mapped_column(Numeric(10, 1), nullable=False, comment="初始里程（km，保留 1 位小数）")
    # 官方概念：Numeric(precision, scale) 映射为 DECIMAL(p, s)，适合金额/里程这类不能丢精度的十进制数
    # 当前实现：对齐 v1 的 Numeric(10, 1)，避免浮点误差影响油耗计算

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"), comment="是否启用")
    # 官方概念：server_default=text("true") 让数据库在 INSERT 未给值时填 true；Python 侧仍由 Mapped[bool] 标注类型
    # 当前实现：默认启用车辆；前端当前不提供停用操作，但字段保留以对齐契约

    # 官方概念：IDMixin 提供 id 自增主键；TimestampMixin 提供 created_at / updated_at
    # 当前实现：三个字段通过多继承注入，Alembic 会把它们写进建表语句
