"""车辆域 Pydantic 契约：入参校验与出参形状。"""

from datetime import datetime  # 官方概念：datetime 是 Python 标准库日期时间类型；当前实现：created_at 出参类型
from decimal import Decimal  # 官方概念：Decimal 是十进制精确数类型，适合里程/金额；当前实现：入参用它避免浮点误差

from pydantic import BaseModel, ConfigDict, Field  # 官方概念：pydantic 是基于类型注解的数据校验库；BaseModel 是模型基类、ConfigDict 配置行为、Field 声明字段约束

from domain_fuel.schema import _base  # 官方概念：import 包内子模块以模块对象方式引用其函数；当前实现：复用统一的 Decimal→float 出参转换，保证前端拿到 JSON 数字而非字符串


class VehicleCreate(BaseModel):
    """创建车辆请求体：user_id 由服务端固定填 1，客户端不传。"""

    name: str = Field(..., min_length=1, max_length=50, description="车辆名称，如 KPT400")
    # 官方概念：Field(...) 的省略号表示该字段必填；min_length/max_length 是字符串长度约束
    # 当前实现：对齐数据库 VARCHAR(50) 与前端表单校验

    plate: str | None = Field(None, max_length=20, description="车牌号")
    # 官方概念：str | None 表示可选字符串；默认值 None 让不传的字段合法
    # 当前实现：车牌选填，与数据库 nullable=True 一致

    initial_mileage: Decimal = Field(..., gt=0, decimal_places=1, description="初始里程（km）")
    # 官方概念：gt=0 要求严格大于 0；decimal_places=1 限制小数位，Pydantic 会校验并归一化
    # 当前实现：首条加油记录以它作为计算油耗的参考里程


class VehicleOut(BaseModel):
    """车辆出参：字段与前端 Vehicle 接口逐项对齐。"""

    model_config = ConfigDict(from_attributes=True)
    # 官方概念：from_attributes=True 让 Pydantic 能从 ORM 对象属性读取字段，而不是只接受 dict
    # 当前实现：router 可以直接把 SQLAlchemy 模型实例交给响应模型序列化

    id: int
    user_id: int
    name: str
    plate: str | None
    initial_mileage: float
    is_active: bool
    created_at: datetime
    # 官方概念：字段声明即出参白名单，未列出的属性不会泄露到响应
    # 当前实现：initial_mileage 用 float 而非 Decimal——Pydantic JSON 模式默认把 Decimal 序列化成字符串，前端要的是数字

    @staticmethod
    def from_orm_model(vehicle: object) -> "VehicleOut":
        """把 ORM 车辆对象转成出参模型，显式转换 Decimal。"""
        # 官方概念：静态方法属于类而非实例，用 @staticmethod 声明；当前实现：集中处理 Decimal→float，避免每个 router 重复写
        return VehicleOut(
            id=vehicle.id,  # type: ignore[attr-defined]
            user_id=vehicle.user_id,  # type: ignore[attr-defined]
            name=vehicle.name,  # type: ignore[attr-defined]
            plate=vehicle.plate,  # type: ignore[attr-defined]
            initial_mileage=_base.as_float(vehicle.initial_mileage),  # type: ignore[attr-defined]
            is_active=vehicle.is_active,  # type: ignore[attr-defined]
            created_at=vehicle.created_at,  # type: ignore[attr-defined]
        )
