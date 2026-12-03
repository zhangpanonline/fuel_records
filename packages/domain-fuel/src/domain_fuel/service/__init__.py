"""油耗域业务服务包：派生字段计算、油耗重算与统计口径放这里。"""

from domain_fuel.service.errors import FuelConflict, FuelDomainError, FuelNotFound
from domain_fuel.service.record import (
    create_record,
    delete_record,
    list_records,
    recalculate_consumption,
    update_record,
)
from domain_fuel.service.stats import get_monthly, get_summary, get_timeline
from domain_fuel.service.vehicle import create_vehicle, list_vehicles
# 官方概念：包级 import 把内部模块的实现集中到稳定命名空间，调用方不必知道文件划分
# 当前实现：api 层 router 只从 domain_fuel.service 导入，域内部重构不会波及上层

__all__ = [
    "FuelConflict",
    "FuelDomainError",
    "FuelNotFound",
    "create_record",
    "create_vehicle",
    "delete_record",
    "get_monthly",
    "get_summary",
    "get_timeline",
    "list_records",
    "list_vehicles",
    "recalculate_consumption",
    "update_record",
]
# 官方概念：__all__ 控制通配符导入范围；当前实现：公开 12 个服务函数与三类领域异常
