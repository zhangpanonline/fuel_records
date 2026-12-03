"""油耗域 ORM 模型包：表结构定义集中在这里，供 Alembic 元数据与 service 共用。"""

from domain_fuel.model.fuel_record import FuelRecord
from domain_fuel.model.vehicle import Vehicle
# 官方概念：import 模块会执行其顶层代码，从而把 ORM 类注册进 Base.metadata
# 当前实现：这里既做注册（Alembic autogenerate 能看到两张表），也做包级导出

__all__ = ["FuelRecord", "Vehicle"]
# 官方概念：__all__ 是模块级特殊变量，控制 from 模块 import * 时导出哪些名字
# 当前实现：对外只暴露两张表的模型类，隐藏内部模块划分

