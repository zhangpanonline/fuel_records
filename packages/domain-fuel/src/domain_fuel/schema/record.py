"""加油记录 Pydantic 契约：入参校验、出参形状与分页列表。"""

from datetime import datetime  # 官方概念：datetime 是标准库日期时间类型；当前实现：record_date / created_at 的类型
from decimal import Decimal  # 官方概念：Decimal 是十进制精确数；当前实现：金额/油量入参用它

from pydantic import BaseModel, ConfigDict, Field  # 官方概念：pydantic 做数据校验；当前实现：BaseModel 定义请求/响应模型，Field 写约束

from domain_fuel.schema._base import as_float  # 当前实现：复用 Decimal→float 转换，保证前端拿到数字


class FuelRecordCreate(BaseModel):
    """创建加油记录请求体（user_id 与派生字段由服务端填）。"""

    vehicle_id: int = Field(..., gt=0, description="所属车辆 ID")
    # 官方概念：gt=0 是数值下限约束；当前实现：车辆 id 从 1 开始，0 或负数非法

    mileage: Decimal = Field(..., gt=0, decimal_places=1, description="当前里程表读数（km）")
    # 官方概念：decimal_places 限制小数位；当前实现：对齐数据库 Numeric(10, 1)

    fuel_volume: Decimal = Field(..., gt=0, decimal_places=2, description="加油量（L）")
    # 官方概念：gt=0 排除 0 与负数；当前实现：油量为 0 时无法算单价，必须在入口挡住

    fuel_cost: Decimal = Field(..., gt=0, decimal_places=2, description="加油金额（元）")
    # 官方概念：Decimal 避免浮点误差；当前实现：金额来自前端输入，保留 2 位小数

    is_full_tank: bool = Field(True, description="是否加满")
    # 官方概念：默认值让字段可省；当前实现：与 v1 和前端表单默认一致

    note: str = Field("", description="备注")
    # 官方概念：空字符串默认值；当前实现：前端 note 可为空，数据库列可空但统一存 ""

    record_date: datetime | None = Field(None, description="记录时间，缺省由数据库填 now()")
    # 官方概念：datetime | None 允许省略；当前实现：不传时让 PG 的 server_default 生成时间


class FuelRecordUpdate(BaseModel):
    """修改加油记录请求体：所有字段可选，只更新显式传入的字段。"""

    mileage: Decimal | None = Field(None, gt=0, decimal_places=1)
    fuel_volume: Decimal | None = Field(None, gt=0, decimal_places=2)
    fuel_cost: Decimal | None = Field(None, gt=0, decimal_places=2)
    is_full_tank: bool | None = None
    note: str | None = None
    record_date: datetime | None = None
    # 官方概念：每个字段默认 None，router 用 model_dump(exclude_unset=True) 区分"没传"和"传了 null"
    # 当前实现：改金额/油量要重算 unit_price；改时间要从更早的起点重算油耗


class FuelRecordOut(BaseModel):
    """加油记录出参：13 个字段与前端契约逐项对齐。"""

    model_config = ConfigDict(from_attributes=True)
    # 官方概念：from_attributes 允许从 ORM 对象属性构造模型；当前实现：方便 router 序列化 SQLAlchemy 实例

    id: int
    user_id: int | None
    vehicle_id: int | None
    mileage: float
    fuel_volume: float
    fuel_cost: float
    unit_price: float | None
    is_full_tank: bool
    is_baseline: bool
    fuel_consumption: float | None
    note: str | None
    record_date: datetime
    created_at: datetime
    # 官方概念：模型字段就是出参白名单，额外属性不会泄露
    # 当前实现：数值字段一律 float，避免 Pydantic 把 Decimal 序列化成字符串导致前端渲染异常

    @staticmethod
    def from_orm_model(record: object) -> "FuelRecordOut":
        """把 ORM 记录对象转成出参模型，显式转换 Decimal 字段。"""
        # 官方概念：静态方法不需要实例即可调用；当前实现：集中完成 6 个 Decimal 字段的转换
        return FuelRecordOut(
            id=record.id,  # type: ignore[attr-defined]
            user_id=record.user_id,  # type: ignore[attr-defined]
            vehicle_id=record.vehicle_id,  # type: ignore[attr-defined]
            mileage=as_float(record.mileage),  # type: ignore[attr-defined]
            fuel_volume=as_float(record.fuel_volume),  # type: ignore[attr-defined]
            fuel_cost=as_float(record.fuel_cost),  # type: ignore[attr-defined]
            unit_price=as_float(record.unit_price),  # type: ignore[attr-defined]
            is_full_tank=record.is_full_tank,  # type: ignore[attr-defined]
            is_baseline=record.is_baseline,  # type: ignore[attr-defined]
            fuel_consumption=as_float(record.fuel_consumption),  # type: ignore[attr-defined]
            note=record.note,  # type: ignore[attr-defined]
            record_date=record.record_date,  # type: ignore[attr-defined]
            created_at=record.created_at,  # type: ignore[attr-defined]
        )


class FuelRecordListOut(BaseModel):
    """分页列表出参：前端 RecordsResponse 的形状。"""

    total: int
    page: int
    page_size: int
    records: list[FuelRecordOut]
    # 官方概念：嵌套模型声明让 pydantic 递归校验列表元素；当前实现：一次响应把总数与当前页数据一起返回
