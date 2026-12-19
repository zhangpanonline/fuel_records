"""网格套利交易循环表 ORM 模型：一条记录 = 某个网格点的一次买入→卖出循环。"""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from fuel_core.orm import Base, IDMixin, TimestampMixin


class TradeCycle(Base, IDMixin, TimestampMixin):
    """网格交易循环表：按 user_id 隔离，手动记录买卖数据。"""

    __tablename__ = "okx_grid_cycles"

    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, comment="所属用户"
    )

    # 挂单点价格（1200–3000 内每 50U 的网格价）
    grid_price: Mapped[Decimal] = mapped_column(
        Numeric(18, 4), nullable=False, comment="挂单点价格（U）"
    )

    # 买入侧记录
    invest_amount: Mapped[Decimal] = mapped_column(
        Numeric(20, 8), nullable=False, comment="买入投入金额（USDT）"
    )
    buy_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, comment="买入时间"
    )
    buy_fill_price: Mapped[Decimal] = mapped_column(
        Numeric(20, 8), nullable=False, comment="实际买入成交价（USDT）"
    )
    buy_fee_type: Mapped[str] = mapped_column(
        String(10), nullable=False, default="maker", server_default="maker", comment="买入手续费类型 maker/taker"
    )

    # 卖出侧记录：卖出时间 / 卖出成交价同时为空 = 持仓中
    sell_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, comment="卖出时间"
    )
    sell_fill_price: Mapped[Decimal | None] = mapped_column(
        Numeric(20, 8), nullable=True, comment="实际卖出成交价（USDT）"
    )
    sell_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(20, 8), nullable=True, comment="实际卖出到手金额（USDT）"
    )
    sell_fee_type: Mapped[str | None] = mapped_column(
        String(10), nullable=True, comment="卖出手续费类型 maker/taker"
    )

    note: Mapped[str | None] = mapped_column(Text, nullable=True, comment="备注")


class PointState(Base, IDMixin, TimestampMixin):
    """网格挂单点状态表：is_active 表示该点当前是否有挂单在途（人工标记）。"""

    __tablename__ = "okx_grid_point_states"
    __table_args__ = (
        UniqueConstraint("user_id", "grid_price", name="uq_okx_grid_point_states_user_point"),
    )

    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, comment="所属用户"
    )
    grid_price: Mapped[Decimal] = mapped_column(
        Numeric(18, 4), nullable=False, comment="挂单点价格（U）"
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
        comment="是否进行中（有挂单在途，绿色）",
    )
