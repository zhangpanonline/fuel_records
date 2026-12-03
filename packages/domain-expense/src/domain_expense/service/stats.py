"""记账统计业务逻辑：六卡汇总、纯叶子分类占比与分组统计。"""

import calendar  # 官方概念：标准库日历模块，monthrange 给出某年某月天数；当前实现：滚动周期的同日要做月末 clamp
from collections import defaultdict  # 官方概念：带默认工厂的字典；当前实现：按时间段与分类路径累加
from datetime import date, datetime, time, timedelta  # 官方概念：标准库日期时间；当前实现：构造六个周期的起止边界
from decimal import Decimal  # 官方概念：精确十进制；当前实现：金额聚合值用它

from sqlalchemy import and_, case, func, select  # 官方概念：case/and_ 构造条件表达式，func 聚合；当前实现：一次查询算六个周期
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由依赖注入

from domain_expense.constants import PLACEHOLDER_USER_ID  # 当前实现：认证前固定用户 1
from domain_expense.model import Expense  # 官方概念：ORM 模型是列名唯一来源；当前实现：不拼接 SQL 标识符（知识点 8）
from domain_expense.schema import BreakdownItem, ExpenseStatsOut, MultiSummaryOut, PeriodItem  # 当前实现：统计出参模型
from domain_expense.service.errors import ExpenseConflict  # 当前实现：非法 group_by 抛领域异常
from domain_expense.service.expense import _parse_date  # 当前实现：复用日期解析，口径一致


def _same_day_clamped(year: int, month: int, day: int) -> date:
    """目标年月的同日；不存在则 clamp 到月末。"""
    # 官方概念：calendar.monthrange 返回 (星期首日, 天数)；当前实现：1 月 31 日的"上月同日"要落到 2 月最后一天
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(day, last_day))


def _period_ranges(today: date) -> dict[str, tuple[date, date]]:
    """六张卡的区间；与前端 summaryPeriodRange 同源。"""
    # 官方概念：函数返回多个命名区间，调用处不重复计算；当前实现：recent_* 从上一周期同日的次日开始，共含今天
    year, month, day = today.year, today.month, today.day
    monday = today - timedelta(days=today.weekday())
    previous_month_year = year - 1 if month == 1 else year
    previous_month = 12 if month == 1 else month - 1
    return {
        "current_year": (date(year, 1, 1), today),
        "current_month": (date(year, month, 1), today),
        "current_week": (monday, today),
        "recent_year": (_same_day_clamped(year - 1, month, day) + timedelta(days=1), today),
        "recent_month": (_same_day_clamped(previous_month_year, previous_month, day) + timedelta(days=1), today),
        "recent_week": (today - timedelta(days=6), today),
    }
    # 官方概念：字典键与前端 SummaryPeriodKey 一致；当前实现：recent_week 固定 7 个自然日（含今天）


async def get_multi_summary(
    session: AsyncSession,
    user_id: int = PLACEHOLDER_USER_ID,
    today: date | None = None,
) -> MultiSummaryOut:
    """一次聚合查询返回六张卡金额。"""
    today = today or date.today()
    ranges = _period_ranges(today)

    def amount_in(start: date, end: date):
        """某区间内的金额，区间外记 0。"""
        # 官方概念：闭包捕获区间边界；当前实现：case-when 把六个区间合并进一条 SELECT，避免六次网络往返
        return case(
            (
                and_(
                    Expense.expense_date >= datetime.combine(start, time.min),
                    Expense.expense_date <= datetime.combine(end, time.max),
                ),
                Expense.amount,
            ),
            else_=0,
        )

    result = (
        await session.execute(
            select(
                func.sum(amount_in(*ranges["current_year"])),
                func.sum(amount_in(*ranges["current_month"])),
                func.sum(amount_in(*ranges["current_week"])),
                func.sum(amount_in(*ranges["recent_year"])),
                func.sum(amount_in(*ranges["recent_month"])),
                func.sum(amount_in(*ranges["recent_week"])),
            ).where(Expense.user_id == user_id)
        )
    ).one()
    # 官方概念：Row 按位置取值；当前实现：无匹配行时 sum 为 None，统一按 0 处理

    def as_number(value: Decimal | float | int | None) -> float:
        """聚合值转 float，None 视为 0。"""
        return round(float(value or 0), 2)

    return MultiSummaryOut(
        current_year=as_number(result[0]),
        current_month=as_number(result[1]),
        current_week=as_number(result[2]),
        recent_year=as_number(result[3]),
        recent_month=as_number(result[4]),
        recent_week=as_number(result[5]),
    )


def _breakdown_from_rows(rows: list[tuple], total: float) -> list[BreakdownItem]:
    """把纯叶子路径聚合行转成占比项。"""
    # 官方概念：纯叶子口径——每条账按最细分类出现一次，不生成 ROLLUP 汇总行
    # 当前实现：前端 buildBreakdownTree 会按叶子累加；若混入汇总行，父级金额会双算
    items: list[BreakdownItem] = []
    for l1, l2, l3, amount in rows:
        items.append(
            BreakdownItem(
                category_l1=l1,
                category_l2=l2,
                category_l3=l3,
                total=round(float(amount or 0), 2),
                percentage=round(float(amount or 0) / total * 100, 1) if total > 0 else None,
            )
        )
    return sorted(items, key=lambda item: (-item.total, item.category_l1))
    # 官方概念：sorted 用负号实现降序；当前实现：前端排行条按金额从大到小展示


async def _leaf_breakdown(
    session: AsyncSession,
    conditions: list[object],
) -> tuple[list[tuple], float, int]:
    """按 (l1,l2,l3) 纯叶子分组聚合，返回行、总额、记录数。"""
    result = await session.execute(
        select(
            Expense.category_l1,
            Expense.category_l2,
            Expense.category_l3,
            func.sum(Expense.amount),
            func.count(Expense.id),
        )
        .where(*conditions)
        .group_by(Expense.category_l1, Expense.category_l2, Expense.category_l3)
    )
    all_rows = result.all()
    rows = [(row[0], row[1], row[2], row[3]) for row in all_rows]
    # 官方概念：列表推导投影字段；当前实现：统一成 4 元组，供 _breakdown_from_rows 复用
    total = sum(float(row[3] or 0) for row in rows)
    count = sum(int(row[4]) for row in all_rows)
    # 官方概念：count 来自包含第五列的结果行；当前实现：rows 是投影后的 4 元组，不能在这里取第 5 项
    # 官方概念：group_by 普通三元分组，不使用 ROLLUP；当前实现：知识点 8——列名来自 ORM 属性，不接受用户输入拼 SQL
    return list(rows), round(total, 2), count


async def get_stats(
    session: AsyncSession,
    start_date: date,
    end_date: date,
    group_by: str = "none",
    category_l1: str | None = None,
    category_l2: str | None = None,
    category_l3: str | None = None,
    user_id: int = PLACEHOLDER_USER_ID,
) -> ExpenseStatsOut:
    """统计接口：group_by=none 给汇总+占比，其余分时段。"""
    if group_by not in ("none", "day", "week", "month"):
        raise ExpenseConflict(f"group_by 仅支持 none/day/week/month，收到 {group_by!r}")
    # 官方概念：白名单校验；当前实现：group_by 只用于 Python 分桶，不进 SQL

    conditions: list[object] = [
        Expense.user_id == user_id,
        Expense.expense_date >= datetime.combine(start_date, time.min),
        Expense.expense_date <= datetime.combine(end_date, time.max),
    ]
    if category_l1:
        conditions.append(Expense.category_l1 == category_l1)
    if category_l2:
        conditions.append(Expense.category_l2 == category_l2)
    if category_l3:
        conditions.append(Expense.category_l3 == category_l3)
    # 官方概念：条件值走绑定；当前实现：分类名是用户输入也不会被拼进 SQL

    if group_by == "none":
        rows, total, count = await _leaf_breakdown(session, conditions)
        days = (end_date - start_date).days + 1
        return ExpenseStatsOut(
            group_by="none",
            total_amount=total,
            record_count=count,
            avg_daily=round(total / days, 2) if days > 0 else 0.0,
            category_breakdown=_breakdown_from_rows(rows, total),
        )
        # 官方概念：天数含首尾；当前实现：avg_daily = 区间总额 / 自然日数

    result = await session.execute(
        select(
            Expense.expense_date,
            Expense.category_l1,
            Expense.category_l2,
            Expense.category_l3,
            Expense.amount,
        )
        .where(*conditions)
        .order_by(Expense.expense_date)
    )
    detail_rows = result.all()
    # 官方概念：单条明细查询后在 Python 分桶；当前实现：避免按 group_by 拼 SQL 片段

    buckets: dict[str, list[tuple]] = defaultdict(list)
    for row in detail_rows:
        value: datetime = row[0]
        if group_by == "day":
            key = value.strftime("%Y-%m-%d")
        elif group_by == "month":
            key = value.strftime("%Y-%m")
        else:
            monday = value.date() - timedelta(days=value.weekday())
            key = f"{monday.isoformat()}~{(monday + timedelta(days=6)).isoformat()}"
        buckets[key].append((row[1], row[2], row[3], row[4]))
    # 官方概念：week 以周一为起点；当前实现：与 fuel 域 group_by=week 的口径一致

    items: list[PeriodItem] = []
    for period in sorted(buckets):
        rows = buckets[period]
        period_total = round(sum(float(row[3] or 0) for row in rows), 2)
        items.append(
            PeriodItem(
                period=period,
                total=period_total,
                count=len(rows),
                breakdown=_breakdown_from_rows(rows, period_total),
            )
        )
        # 官方概念：每个时间段独立计算纯叶子占比；当前实现：前端图表直接读 breakdown

    return ExpenseStatsOut(group_by=group_by, items=items)
