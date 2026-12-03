"""油耗统计业务逻辑：汇总、时间线与月度聚合。"""

from collections import defaultdict  # 官方概念：defaultdict 是带默认工厂的字典，访问不存在的 key 时自动创建；当前实现：按时间桶累加时省去 if key not in dict
from datetime import date, datetime, timedelta  # 官方概念：标准库日期时间类型；当前实现：解析筛选日期、按周边界计算
from typing import Literal  # 官方概念：Literal 限制取值只能是列出的字面量；当前实现：group_by 只接受 day/week/month，杜绝任意字符串进 SQL

from sqlalchemy import func, select  # 官方概念：func 生成 SQL 聚合函数，select 构造查询；当前实现：统计口径与 v1 一致
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：所有查询都 await

from domain_fuel.constants import PLACEHOLDER_USER_ID  # 当前实现：认证前统一用户 1
from domain_fuel.model import FuelRecord  # 官方概念：ORM 模型是查询字段唯一来源；当前实现：不从字符串拼列名（知识点 8）
from domain_fuel.schema.stats import MonthlyOut, StatsItem, SummaryOut, TimelineOut  # 当前实现：Pydantic 出参模型
from domain_fuel.service.errors import FuelConflict  # 当前实现：非法 group_by 抛领域异常，由路由层映射 400
from domain_fuel.service.record import _parse_date  # 当前实现：复用记录服务的日期解析，口径一致


GROUP_BY = Literal["day", "week", "month"]
# 官方概念：类型别名复用字面量联合；当前实现：router 与 service 共用同一约束


def _conditions(
    vehicle_id: int,
    user_id: int,
    start_date: str | None,
    end_date: str | None,
) -> list[object]:
    """构造统计查询的公共过滤条件。"""
    # 官方概念：返回条件列表供多个查询复用；当前实现：日期区间两端都按自然日处理，与记录列表一致
    conditions: list[object] = [
        FuelRecord.user_id == user_id,
        FuelRecord.vehicle_id == vehicle_id,
    ]
    start = _parse_date(start_date)
    end = _parse_date(end_date)
    if start is not None:
        conditions.append(FuelRecord.record_date >= datetime.combine(start, datetime.min.time()))
    if end is not None:
        conditions.append(FuelRecord.record_date < datetime.combine(end + timedelta(days=1), datetime.min.time()))
    return conditions


async def get_summary(
    session: AsyncSession,
    vehicle_id: int,
    start_date: str | None = None,
    end_date: str | None = None,
    user_id: int = PLACEHOLDER_USER_ID,
) -> SummaryOut:
    """汇总统计：单次聚合查 count/sum/avg/min/max，里程差作为总里程。"""
    # 官方概念：一次 SELECT 做多个聚合比多次查询更快；当前实现：min/max 里程差代替逐条累加，与 v1 口径一致
    conditions = _conditions(vehicle_id, user_id, start_date, end_date)
    result = (
        await session.execute(
            select(
                func.count(FuelRecord.id),
                func.sum(FuelRecord.fuel_volume),
                func.sum(FuelRecord.fuel_cost),
                func.avg(FuelRecord.fuel_consumption),
                func.avg(FuelRecord.unit_price),
                func.min(FuelRecord.mileage),
                func.max(FuelRecord.mileage),
            ).where(*conditions)
        )
    ).one()
    # 官方概念：Row 对象按位置取值；当前实现：七个聚合值一次取回

    count = int(result[0])
    if count == 0:
        return SummaryOut(
            record_count=0,
            total_mileage=0.0,
            total_fuel_volume=0.0,
            total_fuel_cost=0.0,
            avg_consumption=None,
            avg_unit_price=None,
        )
    # 官方概念：提前返回避免 None 参与算术；当前实现：无记录时前端 6 卡显示 0 / 空，与 mock 一致

    return SummaryOut(
        record_count=count,
        total_mileage=round(float(result[6] - result[5]), 1),
        total_fuel_volume=round(float(result[1] or 0), 2),
        total_fuel_cost=round(float(result[2] or 0), 2),
        avg_consumption=round(float(result[3]), 2) if result[3] is not None else None,
        avg_unit_price=round(float(result[4]), 2) if result[4] is not None else None,
    )


def _aggregate(rows: list[tuple], key_func) -> list[StatsItem]:
    """按 key_func 分组，统计每组 count / volume / cost / 平均油耗。"""
    # 官方概念：高阶函数把"分组键的生成规则"参数化，同一套聚合逻辑服务 day/week/month 三种口径
    # 当前实现：SQL 只取明细，聚合在 Python 做——避免动态拼 SQL 标识符（知识点 8）
    buckets: dict[object, dict[str, object]] = defaultdict(
        lambda: {"count": 0, "volume": 0.0, "cost": 0.0, "consumptions": []}
    )
    for row in rows:
        key = key_func(row)
        bucket = buckets[key]
        bucket["count"] = int(bucket["count"]) + 1
        bucket["volume"] = float(bucket["volume"]) + float(row[1] or 0)
        bucket["cost"] = float(bucket["cost"]) + float(row[2] or 0)
        if row[3] is not None:
            bucket["consumptions"].append(float(row[3]))
    # 官方概念：可变对象作为默认值要在 factory 里新建；当前实现：每组独立累加，不串数据

    items: list[StatsItem] = []
    for key in sorted(buckets):
        bucket = buckets[key]
        consumptions: list[float] = bucket["consumptions"]  # type: ignore[assignment]
        label = key[1] if isinstance(key, tuple) else str(key)
        # 官方概念：week 的 key 是 (周序号, 展示文案) 元组，排序用序号、展示用文案
        # 当前实现：day/month 的 key 本身就是字符串
        items.append(
            StatsItem(
                period=label,
                count=int(bucket["count"]),
                total_volume=round(float(bucket["volume"]), 2),
                total_cost=round(float(bucket["cost"]), 2),
                avg_consumption=round(sum(consumptions) / len(consumptions), 2) if consumptions else None,
            )
        )
    return items


async def get_timeline(
    session: AsyncSession,
    vehicle_id: int,
    group_by: GROUP_BY,
    start_date: str | None = None,
    end_date: str | None = None,
    user_id: int = PLACEHOLDER_USER_ID,
) -> TimelineOut:
    """时间线统计：day / week / month 三种粒度。"""
    if group_by not in ("day", "week", "month"):
        raise FuelConflict(f"group_by 仅支持 day/week/month，收到 {group_by!r}")
    # 官方概念：入口白名单校验；当前实现：即便 router 用 Literal 校验，service 仍自检一层

    conditions = _conditions(vehicle_id, user_id, start_date, end_date)
    result = await session.execute(
        select(
            FuelRecord.record_date,
            FuelRecord.fuel_volume,
            FuelRecord.fuel_cost,
            FuelRecord.fuel_consumption,
        )
        .where(*conditions)
        .order_by(FuelRecord.record_date)
    )
    rows = list(result.all())
    if not rows:
        return TimelineOut(items=[])
    # 官方概念：Row.tuple 形式取列；当前实现：无数据直接返回空列表，与 v1 一致

    start = _parse_date(start_date)
    base: date = start or rows[0][0].date()
    # 官方概念：week 分桶需要一个固定起点；当前实现：优先用查询起始日，否则用第一条记录日期

    def key_of(row: tuple) -> object:
        value: datetime = row[0]
        if group_by == "day":
            return value.strftime("%Y-%m-%d")
        if group_by == "month":
            return value.strftime("%Y-%m")
        week_no = (value.date() - base).days // 7
        week_start = base + timedelta(days=week_no * 7)
        week_end = week_start + timedelta(days=6)
        return (
            week_no,
            f"{week_start.strftime('%m-%d')}~{week_end.strftime('%m-%d')}",
        )
    # 官方概念：闭包函数捕获 base 与 group_by；当前实现：三种分组键集中在一处，避免重复遍历

    return TimelineOut(items=_aggregate(rows, key_of))


async def get_monthly(
    session: AsyncSession,
    vehicle_id: int,
    start_date: str | None = None,
    end_date: str | None = None,
    user_id: int = PLACEHOLDER_USER_ID,
) -> MonthlyOut:
    """月度统计：复用 timeline 的 month 分桶，只换出参外层字段名。"""
    # 官方概念：复用已有实现能保证两个接口口径完全一致；当前实现：前端 MonthlyStats 用 months 而非 items
    result = await get_timeline(
        session, vehicle_id, "month", start_date, end_date, user_id=user_id
    )
    return MonthlyOut(months=result.items)
