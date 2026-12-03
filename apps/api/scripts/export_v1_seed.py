"""从 v1 生产库只读导出历史数据，生成 v2 可版本控制的幂等 SQL 种子。

运行：uv run python apps/api/scripts/export_v1_seed.py
输出：apps/api/migrations/data/v1_seed.sql
安全：脚本只发 SELECT；v1 连接串从 v1 仓库 backend/.env 读取，密码不落代码、不打印。
"""

import asyncio  # 官方概念：标准库异步框架；当前实现：用 asyncio.run 驱动异步查询
from datetime import date, datetime  # 官方概念：标准库日期时间；当前实现：序列化时间列
from decimal import Decimal  # 官方概念：精确十进制；当前实现：金额/里程列读出来是 Decimal
from pathlib import Path  # 官方概念：标准库路径对象；当前实现：定位 v1 .env 与输出文件

from sqlalchemy import text  # 官方概念：构造原生 SQL；当前实现：只执行 SELECT
from sqlalchemy.engine import make_url  # 官方概念：解析数据库连接串；当前实现：把 v1 的 postgresql:// 改成 +asyncpg
from sqlalchemy.ext.asyncio import create_async_engine  # 官方概念：异步引擎；当前实现：适配 Supabase pooler 6543

V1_ENV = Path("/Users/zp/Code/fuel_records/backend/.env")
# 官方概念：模块级常量集中配置；当前实现：v1 仓库只读，作为历史数据来源

OUTPUT = Path(__file__).resolve().parents[1] / "migrations" / "data" / "v1_seed.sql"
# 官方概念：Path.resolve() 得到绝对路径，parents[1] 上溯两级；当前实现：输出固定落在 apps/api/migrations/data/

TABLES = [
    # 官方概念：列表元素为 (表名, 列清单)；当前实现：按外键依赖顺序导出，保证导入时父表先于子表
    ("users", ["id", "username", "email", "hashed_password", "is_active", "created_at", "updated_at"]),
    ("app_versions", ["id", "version_code", "version_name", "apk_url", "release_notes", "created_at"]),
    ("vehicles", ["id", "user_id", "name", "plate", "initial_mileage", "is_active", "created_at"]),
    (
        "expense_categories",
        ["id", "user_id", "parent_id", "name", "level", "sort_order", "created_at", "updated_at"],
    ),
    (
        "fuel_records",
        [
            "id", "user_id", "vehicle_id", "mileage", "fuel_volume", "fuel_cost",
            "unit_price", "is_full_tank", "is_baseline", "fuel_consumption",
            "note", "record_date", "created_at",
        ],
    ),
    (
        "expenses",
        [
            "id", "user_id", "amount", "category_l1", "category_l2", "category_l3",
            "note", "expense_date", "created_at", "updated_at",
        ],
    ),
]


def _v1_url():
    """从 v1 .env 读取 DB_PG_URL 并换成 asyncpg 驱动。"""
    # 官方概念：函数封装配置读取，调用处不重复解析；当前实现：v1 用同步 psycopg2，本脚本必须用异步驱动
    for line in V1_ENV.read_text(errors="ignore").splitlines():
        if line.startswith("DB_PG_URL="):
            raw = line.partition("=")[2].strip().strip('"').strip("'")
            return make_url(raw).set(drivername="postgresql+asyncpg")
    raise RuntimeError("v1 backend/.env 中找不到 DB_PG_URL")
    # 官方概念：raise 让配置缺失立刻失败；当前实现：避免静默连错库


def _literal(value: object) -> str:
    """把 Python 值序列化成 SQL 字面量。"""
    # 官方概念：手写 seed 必须自己做转义；当前实现：字符串里的单引号翻倍，避免破坏 SQL 语法或造成注入
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, Decimal)):
        return str(value)
    if isinstance(value, (datetime, date)):
        return f"'{value.isoformat(sep=' ')}'"
    if isinstance(value, str):
        return "'" + value.replace("'", "''") + "'"
    raise TypeError(f"不支持的 SQL 字面量类型: {type(value)!r}")
    # 官方概念：显式类型分派比隐式 str() 安全；当前实现：未知类型直接报错，防止生成坏 SQL


async def main() -> None:
    """导出全部表并写文件。"""
    engine = create_async_engine(
        _v1_url(),
        connect_args={"statement_cache_size": 0},  # Supabase 6543 transaction pooling 必需
        pool_pre_ping=True,
    )
    lines = [
        "-- v1 历史数据种子：由 apps/api/scripts/export_v1_seed.py 生成，请勿手改。",
        "-- 幂等：OVERRIDING SYSTEM VALUE + ON CONFLICT (id) DO NOTHING，可重复执行。",
        "-- 导入顺序：users → app_versions → vehicles → expense_categories → fuel_records → expenses。",
        "",
        "BEGIN;",
        "",
    ]
    try:
        async with engine.connect() as connection:
            for table, columns in TABLES:
                rows = (await connection.execute(text(f"SELECT {', '.join(columns)} FROM {table} ORDER BY id"))).all()
                lines.append(f"-- {table}: {len(rows)} rows")
                if rows:
                    column_list = ", ".join(columns)
                    values = ",\n".join(
                        "    (" + ", ".join(_literal(value) for value in row) + ")" for row in rows
                    )
                    # 官方概念：批量 VALUES 一张表一条 INSERT；当前实现：保留原主键，便于批 10 对账
                    lines.append(
                        f"INSERT INTO {table} ({column_list}) OVERRIDING SYSTEM VALUE VALUES\n{values}\n"
                        "ON CONFLICT (id) DO NOTHING;\n"
                    )
                else:
                    lines.append(f"-- {table} 无数据，跳过 INSERT。\n")
                print(f"{table}: {len(rows)} rows")
            # 官方概念：按外键顺序遍历；当前实现：先父后子，ON CONFLICT 保证重跑不重复
    finally:
        await engine.dispose()

    lines.extend(
        [
            "-- 重置 Identity sequence 到各表 max(id)，保证后续新增不撞主键。",
            "SELECT setval(pg_get_serial_sequence('users','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM users),1), (SELECT COUNT(*)>0 FROM users));",
            "SELECT setval(pg_get_serial_sequence('app_versions','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM app_versions),1), (SELECT COUNT(*)>0 FROM app_versions));",
            "SELECT setval(pg_get_serial_sequence('vehicles','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM vehicles),1), (SELECT COUNT(*)>0 FROM vehicles));",
            "SELECT setval(pg_get_serial_sequence('expense_categories','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM expense_categories),1), (SELECT COUNT(*)>0 FROM expense_categories));",
            "SELECT setval(pg_get_serial_sequence('fuel_records','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM fuel_records),1), (SELECT COUNT(*)>0 FROM fuel_records));",
            "SELECT setval(pg_get_serial_sequence('expenses','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM expenses),1), (SELECT COUNT(*)>0 FROM expenses));",
            "",
            "COMMIT;",
            "",
        ]
    )
    # 官方概念：setval 的第三个参数 is_called 决定下一个 nextval 是否返回当前值；当前实现：有数据时为 true，空表为 false

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"written: {OUTPUT}")
    # 官方概念：write_text 一次性写文件；当前实现：输出是纯文本 SQL，可直接进版本控制


if __name__ == "__main__":
    asyncio.run(main())
