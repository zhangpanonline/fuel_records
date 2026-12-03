"""记账统计 Pydantic 契约：六卡汇总与分组统计。"""

from pydantic import BaseModel  # 官方概念：pydantic 模型基类；当前实现：统计出参模型


class MultiSummaryOut(BaseModel):
    """六张卡的数据源：三个自然周期 + 三个滚动周期。"""

    current_year: float
    current_month: float
    current_week: float
    recent_year: float
    recent_month: float
    recent_week: float
    # 官方概念：六个字段都是 number；当前实现：口径见 SPEC/FRONTEND_API_CONTRACT.md §3.3，与前端 summaryPeriodRange 同源


class BreakdownItem(BaseModel):
    """纯叶子路径分类占比：每条账只出现一次。"""

    category_l1: str
    category_l2: str | None
    category_l3: str | None
    total: float
    percentage: float | None
    # 官方概念：l2/l3 可为 null 表示账只记到一级/二级；当前实现：禁止 ROLLUP 汇总行，否则前端 buildBreakdownTree 会重复累加


class PeriodItem(BaseModel):
    """分时段统计项。"""

    period: str
    total: float
    count: int
    breakdown: list[BreakdownItem]
    # 官方概念：嵌套模型列表；当前实现：每个时间段自带分类明细，前端图表直接用


class ExpenseStatsOut(BaseModel):
    """统计响应：group_by=none 给汇总字段，否则给 items。"""

    group_by: str
    total_amount: float | None = None
    record_count: int | None = None
    avg_daily: float | None = None
    category_breakdown: list[BreakdownItem] | None = None
    items: list[PeriodItem] | None = None
    # 官方概念：可选字段让两种响应形态共用同一模型；当前实现：与前端 ExpenseStatsResponse 逐字段对应
