"""ORM 模型：一条 TradeCycle = 某个网格点的一次完整买入→卖出循环。"""

from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import DateTime, Integer, Numeric, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class TradeCycle(Base):
    __tablename__ = "trade_cycles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # 挂单点价格（1200–3000 内每 50U 的网格价）
    grid_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, index=True)

    # 买入侧记录
    invest_amount: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    buy_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    buy_fill_price: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    buy_fee_type: Mapped[str] = mapped_column(String(10), nullable=False, default="maker")

    # 卖出侧记录：卖出时间 / 卖出成交价同时为空 = 持仓中
    sell_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sell_fill_price: Mapped[Decimal | None] = mapped_column(Numeric(20, 8), nullable=True)
    sell_fee_type: Mapped[str | None] = mapped_column(String(10), nullable=True)

    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
