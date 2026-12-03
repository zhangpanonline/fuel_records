"""把 v1_seed.sql 幂等导入 v2 prod，并做行数与金额对账。

运行：uv run python apps/api/scripts/import_v1_seed.py
安全检查：v2 prod 已有数据时仍可重跑（ON CONFLICT DO NOTHING），但会对账并报告差异。
"""

import asyncio  # 官方概念：标准库异步框架；当前实现：驱动异步数据库操作
from pathlib import Path  # 官方概念：标准库路径；当前实现：定位种子脚本

import asyncpg  # 官方概念：PostgreSQL 原生异步驱动；当前实现：一次执行多语句 SQL 文件
from sqlalchemy import text  # 官方概念：构造 SQL；当前实现：对账查询
from sqlalchemy.engine import make_url  # 官方概念：解析连接串；当前实现：把 v1 同步 URL 转成 asyncpg
from sqlalchemy.ext.asyncio import create_async_engine  # 官方概念：SQLAlchemy 异步引擎；当前实现：对账查询用

from fuel_core.config import db_settings  # 当前实现：v2 prod 连接串（目标库）

SEED_FILE = Path(__file__).resolve().parents[1] / "migrations" / "data" / "v1_seed.sql"
# 官方概念：Path.resolve 取绝对路径；当前实现：固定读版本控制里的种子文件

V1_ENV = Path("/Users/zp/Code/fuel_records/backend/.env")
# 官方概念：源文件只读；当前实现：对账时从 v1 生产库读真实数字

TABLES = [
    "users", "app_versions", "vehicles", "expense_categories", "fuel_records", "expenses",
]
# 官方概念：列表常量定义对账范围；当前实现：六张业务表全覆盖


def _v1_url() -> str:
    """从 v1 .env 取 DB_PG_URL（只读源）。"""
    for line in V1_ENV.read_text(errors="ignore").splitlines():
        if line.startswith("DB_PG_URL="):
            return make_url(line.partition("=")[2].strip().strip('"').strip("'")).set(
                drivername="postgresql+asyncpg"
            ).render_as_string(hide_password=False)
    raise RuntimeError("v1 backend/.env 中找不到 DB_PG_URL")
    # 官方概念：函数返回值不含日志；当前实现：密码只在进程内传递，不打印


async def _stats(url: str, prefix: str) -> dict[str, object]:
    """统计各表行数与两个金额合计。"""
    # 官方概念：async 函数返回 dict；当前实现：同一套查询分别作用于 v1 源与 v2 目标
    engine = create_async_engine(url, connect_args={"statement_cache_size": 0})
    result: dict[str, object] = {}
    try:
        async with engine.connect() as connection:
            for table in TABLES:
                result[f"{prefix}.{table}"] = (
                    await connection.execute(text(f"SELECT COUNT(*) FROM {table}"))
                ).scalar()
            result[f"{prefix}.fuel_cost"] = (
                await connection.execute(text("SELECT COALESCE(SUM(fuel_cost),0) FROM fuel_records"))
            ).scalar()
            result[f"{prefix}.amount"] = (
                await connection.execute(text("SELECT COALESCE(SUM(amount),0) FROM expenses"))
            ).scalar()
    finally:
        await engine.dispose()
    return result


async def main() -> None:
    """导入并执行对账。"""
    before = await _stats(db_settings.pg_url, "v2_before")
    # 官方概念：先读后写；当前实现：保留导入前状态便于追溯

    sql = SEED_FILE.read_text(encoding="utf-8")
    target_url = make_url(db_settings.pg_url)
    # 官方概念：make_url 把连接串拆成 host/user/password 等字段；当前实现：asyncpg.connect 需要逐项传入
    connection = await asyncpg.connect(
        host=target_url.host,
        port=target_url.port or 5432,
        user=target_url.username,
        password=target_url.password,
        database=target_url.database,
        statement_cache_size=0,
    )
    # 官方概念：原生驱动连接；当前实现：SQL 文件含多语句与 BEGIN/COMMIT，必须走简单查询协议
    try:
        await connection.execute(sql)
    finally:
        await connection.close()
    # 官方概念：finally 保证连接释放；当前实现：SQL 文件自身带 COMMIT

    after = await _stats(db_settings.pg_url, "v2_after")
    source = await _stats(_v1_url(), "v1")
    # 官方概念：对账三方数据；当前实现：源库只读，目标库导入后再查

    ok = True
    for key in before:
        print(f"{key}: {before[key]}")
    for key in after:
        print(f"{key}: {after[key]}")
    for key in source:
        print(f"{key}: {source[key]}")

    for table in TABLES:
        if source[f"v1.{table}"] != after[f"v2_after.{table}"]:
            ok = False
            print(f"MISMATCH rows: {table}")
    for metric in ("fuel_cost", "amount"):
        if source[f"v1.{metric}"] != after[f"v2_after.{metric}"]:
            ok = False
            print(f"MISMATCH sum: {metric}")
    # 官方概念：逐项比较；当前实现：行数 + 金额双维度对账，任何一项不一致都明确报出

    if not ok:
        raise SystemExit(1)
    print("RECONCILED: 行数与金额合计均与 v1 一致")
    # 官方概念：SystemExit(1) 让 CI/调用方感知失败；当前实现：成功才打印对账结论


if __name__ == "__main__":
    asyncio.run(main())
