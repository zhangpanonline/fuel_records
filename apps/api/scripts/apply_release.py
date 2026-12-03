"""把 v2_release.sql 幂等写入 prod 的 app_versions。"""

import asyncio  # 官方概念：标准库异步框架；当前实现：驱动 asyncpg
from pathlib import Path  # 官方概念：标准库路径；当前实现：定位发版 SQL

import asyncpg  # 官方概念：PostgreSQL 原生异步驱动；当前实现：执行多语句 SQL
from sqlalchemy.engine import make_url  # 官方概念：连接串解析；当前实现：拆分 host/user/password

from fuel_core.config import db_settings  # 当前实现：v2 prod 连接串

RELEASE_FILE = Path(__file__).resolve().parents[1] / "migrations" / "data" / "v2_release.sql"
# 官方概念：基于脚本自身定位文件；当前实现：不依赖 cwd


async def main() -> None:
    """连接 prod 并执行发版 SQL。"""
    url = make_url(db_settings.pg_url)
    connection = await asyncpg.connect(
        host=url.host,
        port=url.port or 5432,
        user=url.username,
        password=url.password,
        database=url.database,
        statement_cache_size=0,
    )
    try:
        await connection.execute(RELEASE_FILE.read_text(encoding="utf-8"))
    finally:
        await connection.close()
    print("release applied (idempotent)")
    # 官方概念：finally 保证释放连接；当前实现：SQL 用 WHERE NOT EXISTS，重复执行无副作用


if __name__ == "__main__":
    asyncio.run(main())
