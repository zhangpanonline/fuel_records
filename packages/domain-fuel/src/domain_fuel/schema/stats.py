"""油耗统计 Pydantic 契约：summary / timeline / monthly 三类出参。"""

from pydantic import BaseModel  # 官方概念：pydantic 的 BaseModel 用类型注解声明数据结构与校验规则；当前实现：作为统计出参基类


class SummaryOut(BaseModel):
    """汇总统计：前端 SummaryStats。"""

    record_count: int
    total_mileage: float
    total_fuel_volume: float
    total_fuel_cost: float
    avg_consumption: float | None
    avg_unit_price: float | None
    # 官方概念：float | None 表示可能为空；当前实现：无记录时 avg 为 None、总量为 0，与 v1 一致


class StatsItem(BaseModel):
    """单个时间桶：timeline 与 monthly 共用。"""

    period: str
    count: int
    total_volume: float
    total_cost: float
    avg_consumption: float | None
    # 官方概念：复用同一模型保证两个接口字段一致；当前实现：period 形如 '2026-12' 或 '12-01~12-07'


class TimelineOut(BaseModel):
    """时间线统计出参。"""

    items: list[StatsItem]
    # 官方概念：list[模型] 声明嵌套列表；当前实现：前端 TimelineStats.items


class MonthlyOut(BaseModel):
    """月度统计出参。"""

    months: list[StatsItem]
    # 官方概念：与 TimelineOut 字段不同但元素相同，避免前端改解包逻辑；当前实现：前端 MonthlyStats.months
