"""请求体 Schema 与输入校验。"""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from domain_okxgrid.calc import ensure_utc
from domain_okxgrid.constants import GRID_POINT_SET

FeeType = Literal["maker", "taker"]


def _validate_grid(value: Decimal | None) -> Decimal | None:
    if value is None:
        return value
    if value not in GRID_POINT_SET:
        raise ValueError("挂单点价格必须是 1200U–3000U 区间内每 50U 的网格点")
    return value


class CycleCreate(BaseModel):
    """新建一条交易记录（买入记录；若同时带卖出字段则直接录成完整循环）。"""

    grid_price: Decimal
    invest_amount: Decimal = Field(gt=0)
    buy_time: datetime
    buy_fill_price: Decimal = Field(gt=0)
    buy_fee_type: FeeType = "maker"
    sell_time: datetime | None = None
    sell_fill_price: Decimal | None = Field(default=None, gt=0)
    sell_amount: Decimal | None = Field(default=None, gt=0)
    sell_fee_type: FeeType | None = None
    note: str | None = Field(default=None, max_length=500)

    @field_validator("grid_price")
    @classmethod
    def _grid_point(cls, v: Decimal) -> Decimal:
        _validate_grid(v)
        return v

    @field_validator("buy_time", "sell_time")
    @classmethod
    def _normalize_time(cls, v: datetime | None) -> datetime | None:
        return ensure_utc(v) if v is not None else v

    @model_validator(mode="after")
    def _check_sell_pair(self) -> "CycleCreate":
        if self.sell_time is None:
            if self.sell_amount is not None or self.sell_fill_price is not None:
                raise ValueError("卖出时间与卖出金额必须同时填写或同时留空")
            self.sell_fee_type = None
            return self
        if self.sell_amount is None and self.sell_fill_price is None:
            raise ValueError("卖出时间与卖出金额必须同时填写或同时留空")
        if self.sell_fee_type is None:
            self.sell_fee_type = "maker"
        if self.sell_time < self.buy_time:
            raise ValueError("卖出时间不能早于买入时间")
        return self


class CycleSell(BaseModel):
    """记录卖出：把持仓中的循环补全为已平仓（金额制按实际到手金额，无需手续费）。"""

    sell_time: datetime
    sell_amount: Decimal | None = Field(default=None, gt=0)
    sell_fill_price: Decimal | None = Field(default=None, gt=0)
    sell_fee_type: FeeType | None = "maker"

    @field_validator("sell_time")
    @classmethod
    def _normalize_time(cls, v: datetime) -> datetime:
        return ensure_utc(v)

    @model_validator(mode="after")
    def _check_amount(self) -> "CycleSell":
        if self.sell_amount is None and self.sell_fill_price is None:
            raise ValueError("卖出金额必须大于 0")
        return self


class PointActiveUpdate(BaseModel):
    """手动标记网格挂单点是否处于挂单进行中。"""

    is_active: bool


class CycleUpdate(BaseModel):
    """部分更新交易记录：任何字段随时可改（未传的字段不变）。"""

    grid_price: Decimal | None = None
    invest_amount: Decimal | None = Field(default=None, gt=0)
    buy_time: datetime | None = None
    buy_fill_price: Decimal | None = Field(default=None, gt=0)
    buy_fee_type: FeeType | None = None
    sell_time: datetime | None = None
    sell_fill_price: Decimal | None = Field(default=None, gt=0)
    sell_amount: Decimal | None = Field(default=None, gt=0)
    sell_fee_type: FeeType | None = None
    note: str | None = Field(default=None, max_length=500)

    @field_validator("grid_price")
    @classmethod
    def _grid_point(cls, v: Decimal | None) -> Decimal | None:
        return _validate_grid(v)

    @field_validator("buy_time", "sell_time")
    @classmethod
    def _normalize_time(cls, v: datetime | None) -> datetime | None:
        return ensure_utc(v) if v is not None else v

    @model_validator(mode="after")
    def _check_non_null(self) -> "CycleUpdate":
        for name in ("grid_price", "invest_amount", "buy_time", "buy_fill_price", "buy_fee_type"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} 不能为空")
        return self
