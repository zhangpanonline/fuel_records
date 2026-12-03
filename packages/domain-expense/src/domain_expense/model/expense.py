"""支出记录 ORM 模型：分类以名称冗余存储，便于按路径直接筛选与聚合。"""

from datetime import datetime  # 官方概念：标准库日期时间类型；当前实现：expense_date / created_at / updated_at 的类型

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text  # 官方概念：SQLAlchemy 列类型与外键；当前实现：金额用 Numeric、user_id 外键指向 users.id
from sqlalchemy.orm import Mapped, mapped_column  # 官方概念：Mapped 标记类型注解，mapped_column 生成真实列

from fuel_core.orm import Base, IDMixin, TimestampMixin  # 当前实现：与 fuel 域共用同一份 Base.metadata，Alembic 能一次看到所有表


class Expense(Base, IDMixin, TimestampMixin):
    """支出记录表：字段对齐 v1，user_id 在批 9 接认证前固定填 1。"""

    __tablename__ = "expenses"
    # 官方概念：__tablename__ 指定物理表名；当前实现：沿用 v1 表名，批 10 历史数据可原样导入

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, comment="所属用户")
    # 官方概念：Integer 映射 INTEGER；当前实现：暂不建 users 外键，批 9 补

    amount: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False, comment="金额（元）")
    # 官方概念：Numeric(p, s) 是定点小数，金额优先用它；当前实现：对齐 v1 的 Numeric(10, 2)

    category_l1: Mapped[str] = mapped_column(String(50), nullable=False, comment="一级分类名称")
    category_l2: Mapped[str] = mapped_column(String(50), nullable=False, comment="二级分类名称")
    category_l3: Mapped[str] = mapped_column(String(50), nullable=False, comment="三级分类名称")
    # 官方概念：三列冗余存完整路径；当前实现：前端筛选与 breakdown 都按这三列分组，不必 join 分类表

    note: Mapped[str | None] = mapped_column(Text, nullable=True, comment="备注")
    # 官方概念：Text 无长度限制；当前实现：备注可空

    expense_date: Mapped[datetime] = mapped_column(DateTime, nullable=False, comment="支出时间（含时分）")
    # 官方概念：DateTime 映射 TIMESTAMP；当前实现：字段名是 expense_date，与 fuel 的 record_date 不同，不要混用


# 官方概念：IDMixin / TimestampMixin 注入 id、created_at、updated_at
# 当前实现：Expense 出参契约含 updated_at，正好由 TimestampMixin 提供
