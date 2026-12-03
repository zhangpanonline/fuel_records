"""油耗域数据契约包：入参校验与出参形状（Pydantic）放这里。"""

from domain_fuel.schema.record import (
    FuelRecordCreate,
    FuelRecordListOut,
    FuelRecordOut,
    FuelRecordUpdate,
)
from domain_fuel.schema.stats import MonthlyOut, StatsItem, SummaryOut, TimelineOut
from domain_fuel.schema.vehicle import VehicleCreate, VehicleOut
# 官方概念：包级导入把分散在各模块的 Pydantic 模型集中到稳定命名空间
# 当前实现：api 层 router 从 domain_fuel.schema 统一取模型，域内拆分文件不影响上层

__all__ = [
    "FuelRecordCreate",
    "FuelRecordListOut",
    "FuelRecordOut",
    "FuelRecordUpdate",
    "MonthlyOut",
    "StatsItem",
    "SummaryOut",
    "TimelineOut",
    "VehicleCreate",
    "VehicleOut",
]
# 官方概念：__all__ 限定对外公开的模型名；当前实现：共 10 个契约模型
