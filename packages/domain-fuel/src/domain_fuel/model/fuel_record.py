"""加油记录表 ORM 模型：记录一次加油，派生单价与百公里油耗。"""

from datetime import datetime  # 官方概念：datetime 是 Python 标准库日期时间类型；当前实现：record_date 的类型注解

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, Text, func, text  # 官方概念：ForeignKey 声明外键依赖，func/text 生成 SQL 表达式；当前实现：user_id/vehicle_id 都是外键
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：Mapped 标记类型注解，mapped_column 生成真实列

from fuel_core.orm import Base, IDMixin, TimestampMixin  # 当前实现：与 Vehicle 共用同一份 Base.metadata，Alembic 才能一次看到两张表


class FuelRecord(Base, IDMixin, TimestampMixin):
    """加油记录表：字段名与 v1 保持一致，便于批 10 原样导入历史数据。"""

    __tablename__ = "fuel_records"  # 官方概念：__tablename__ 指定物理表名；当前实现：显式写复数表名，覆盖 Base 默认的类名小写

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, comment="所属用户")
    # 官方概念：Integer 映射为 INTEGER；nullable=False 是数据库级约束，不只靠应用校验
    # 当前实现：与 Vehicle 同样暂不建 users 外键，批 9 后补

    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id"), nullable=False, comment="所属车辆")
    # 官方概念：ForeignKey("vehicles.id") 声明本列引用 vehicles 表的 id，数据库会拒绝不存在的车辆
    # 当前实现：两张表在同一条迁移里创建（vehicles 在前），所以外键可以立即生效

    mileage: Mapped[float] = mapped_column(Numeric(10, 1), nullable=False, comment="当前里程表读数（km）")
    # 官方概念：Numeric(p, s) 是定点小数，避免二进制浮点误差
    # 当前实现：对齐 v1 的 Numeric(10, 1)，里程保留 1 位小数

    fuel_volume: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False, comment="加油量（L）")
    # 官方概念：同上，10 位总长、2 位小数
    # 当前实现：油价与油耗计算的分子分母之一

    fuel_cost: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False, comment="加油金额（元）")
    # 官方概念：金额用定点小数而非 float，是财务数据的常见做法
    # 当前实现：油价 = fuel_cost / fuel_volume，由 service 派生，不由前端计算

    unit_price: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True, comment="单价 = 金额 / 油量")
    # 官方概念：Mapped[float | None] 表示可为 NULL；可空列不参与 NOT NULL 约束
    # 当前实现：PUT 修改金额/油量时由 service 重算；油量为 0 时保持 NULL（契约要求）

    is_full_tank: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"), comment="是否加满")
    # 官方概念：server_default 把默认值交给数据库，绕过 ORM 写入也能拿到合理值
    # 当前实现：默认加满，与 v1 及前端表单默认一致

    is_baseline: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"), comment="基线记录（首次加油，不参与油耗计算）")
    # 官方概念：布尔列映射 PostgreSQL BOOLEAN
    # 当前实现：由 service 按车辆首条记录判定；基线记录不参与平均油耗统计

    fuel_consumption: Mapped[float | None] = mapped_column(Numeric(5, 2), nullable=True, comment="百公里油耗（L/100km）")
    # 官方概念：Numeric(5, 2) 最多 3 位整数 + 2 位小数，适配油耗量级
    # 当前实现：由 recalculate_consumption 重算并落库，知识点 17 会在这里做长/短事务对比

    note: Mapped[str | None] = mapped_column(Text, nullable=True, comment="备注")
    # 官方概念：Text 映射无长度限制的 TEXT 类型，适合自由输入
    # 当前实现：备注选填，前端列表第三行展示

    record_date: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now(), comment="记录时间")
    # 官方概念：func.now() 作为 server_default 时由数据库生成时间戳；当前实现：前端不传时由 PG 填当前时间

    # 官方概念：IDMixin / TimestampMixin 注入 id、created_at、updated_at
    # 当前实现：契约要求的 13 个字段全部齐备（含 mixin 三个），前端可直接渲染
