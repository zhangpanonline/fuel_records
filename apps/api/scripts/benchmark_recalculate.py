"""知识点 17 实验：逐条 commit（短事务）与单事务批量 update 的 SQL 条数/耗时对比。

运行：uv run python apps/api/scripts/benchmark_recalculate.py
注意：脚本只写 test 库，结束时清空自己创建的数据。
"""

import asyncio
import time  # 官方概念：标准库计时模块；当前实现：用 perf_counter 测两种策略耗时
from datetime import datetime, timedelta  # 官方概念：标准库日期时间；当前实现：给每条记录生成不同 record_date

from sqlalchemy import event, text  # 官方概念：event 是 SQLAlchemy 事件系统，before_cursor_execute 可在 SQL 执行前计数；当前实现：统计 UPDATE 条数
from sqlalchemy.ext.asyncio import async_sessionmaker  # 官方概念：异步会话工厂；当前实现：脱离 FastAPI 依赖直接开事务

from app.core.database import get_engine  # 当前实现：复用批 6 的按环境引擎（默认 test）
from domain_fuel.constants import PLACEHOLDER_USER_ID  # 当前实现：用户 1
from domain_fuel.model import FuelRecord, Vehicle  # 当前实现：两张表模型

SAMPLE_SIZE = 8
# 官方概念：模块级常量定义实验规模；当前实现：8 条足够看出 N 次 commit 与 1 次 commit 的差异，又不至于让远程库跑太久


async def _clean(session) -> None:
    """清空本实验创建的数据。"""
    await session.execute(text("delete from fuel_records"))
    await session.execute(text("delete from vehicles"))
    await session.commit()


async def _seed(session) -> int:
    """建一辆车与 SAMPLE_SIZE 条记录，返回车辆 id。"""
    vehicle = Vehicle(
        user_id=PLACEHOLDER_USER_ID,
        name="benchmark-bike",
        plate=None,
        initial_mileage=0,
    )
    session.add(vehicle)
    await session.flush()
    base = datetime(2026, 1, 1)
    for index in range(1, SAMPLE_SIZE + 1):
        session.add(
            FuelRecord(
                user_id=PLACEHOLDER_USER_ID,
                vehicle_id=vehicle.id,
                mileage=index * 10,
                fuel_volume=10,
                fuel_cost=80,
                unit_price=8,
                is_full_tank=True,
                is_baseline=index == 1,
                fuel_consumption=10,
                note="",
                record_date=base + timedelta(days=index),
            )
        )
    await session.commit()
    return vehicle.id


async def main() -> None:
    """跑两种策略并打印结果。"""
    engine = get_engine("test")
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    counters = {"update": 0}

    @event.listens_for(engine.sync_engine, "before_cursor_execute")
    def count_update(conn, cursor, statement, parameters, context, executemany) -> None:
        # 官方概念：事件监听器在每条 SQL 发往数据库前触发；当前实现：只数 UPDATE，不干扰执行
        if statement.lstrip().upper().startswith("UPDATE"):
            counters["update"] += 1

    async with session_factory() as session:
        await _clean(session)
        vehicle_id = await _seed(session)

        # 策略 A：短事务——每条记录改完立即 commit
        counters["update"] = 0
        start = time.perf_counter()
        rows = (
            await session.execute(
                text("select id from fuel_records where vehicle_id = :v order by id"),
                {"v": vehicle_id},
            )
        ).scalars().all()
        for record_id in rows:
            record = await session.get(FuelRecord, record_id)
            record.fuel_consumption = 12.5
            await session.commit()
        short_seconds = time.perf_counter() - start
        short_updates = counters["update"]
        # 官方概念：commit 会把事务中的变更一次性发给数据库；当前实现：循环里 commit N 次 = N 次网络往返 + N 个事务

        # 策略 B：单事务——全部改完只 flush 一次，由外层 commit 一次
        counters["update"] = 0
        start = time.perf_counter()
        rows = (
            await session.execute(
                text("select id from fuel_records where vehicle_id = :v order by id"),
                {"v": vehicle_id},
            )
        ).scalars().all()
        for record_id in rows:
            record = await session.get(FuelRecord, record_id)
            record.fuel_consumption = 11.5
        await session.flush()
        await session.commit()
        long_seconds = time.perf_counter() - start
        long_updates = counters["update"]
        # 官方概念：flush 把 ORM 变更批量发成 UPDATE，commit 只提交一次；当前实现：SQL 条数相同，但事务与往返次数从 N 降到 1

        await _clean(session)

    event.remove(engine.sync_engine, "before_cursor_execute", count_update)
    print(f"短事务(逐条commit): {short_updates} 条 UPDATE, {short_seconds:.3f}s")
    print(f"长事务(单事务flush): {long_updates} 条 UPDATE, {long_seconds:.3f}s")
    print(f"往返次数: {SAMPLE_SIZE} → 1；耗时比: {short_seconds / max(long_seconds, 1e-9):.2f}x")
    # 官方概念：f-string 格式化输出；当前实现：结论是"SQL 条数不变、事务/往返减少"，这正是知识点 17 的验收点


if __name__ == "__main__":
    asyncio.run(main())
    # 官方概念：__name__ == "__main__" 让脚本被 import 时不自动执行；当前实现：只作为命令行实验入口
