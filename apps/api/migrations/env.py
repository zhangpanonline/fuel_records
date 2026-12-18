"""Alembic 迁移环境：把 ORM 元数据交给 Alembic，异步连 test 库。"""

import asyncio
import os  # 官方概念：os 模块读写进程环境变量；当前实现：允许批 10 临时把迁移目标切到 prod
from logging.config import fileConfig

from alembic import context
from sqlalchemy.ext.asyncio import async_engine_from_config  # 官方概念：SQLAlchemy 的异步引擎工厂，配合 asyncio 使用
from sqlalchemy import pool  # 官方概念：pool 提供连接池策略；NullPool 表示不复用连接

from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parents[3] / ".env")  # 显式加载仓库根的 .env，消除 cwd 依赖

from fuel_core.config import db_settings  # 当前实现：从批 2 的四组 Settings 读数据库配置
from fuel_core.orm import Base  # 当前实现：共享内核里的声明式基类，与域模型引用同一个对象

from domain_fuel import model as fuel_model  # 官方概念：import 子模块会执行其顶层代码，把 ORM 类注册进 Base.metadata；当前实现：autogenerate 必须先导入域模型，否则看不到新表
from domain_expense import model as expense_model  # 当前实现：批 8 的支出与分类表同样要注册进同一份 metadata
from domain_okxgrid import model as okxgrid_model  # 当前实现：网格套利交易循环表注册进同一份 metadata
from app.model import user as user_model  # 当前实现：批 9 用户表与 app_versions 表注册进同一份 metadata
from app.model import app_version as app_version_model  # 当前实现：外键 users.id 与版本表一起 autogenerate


config = context.config
# 官方概念：context.config 是 alembic 的配置对象，读取 alembic.ini
# 当前实现：把 ini 里的占位 URL 覆盖成本仓 test 库连接串（异步驱动，密码不落 ini）
config.set_main_option(
    "sqlalchemy.url",
    os.environ.get("ALEMBIC_DATABASE_URL") or db_settings.pg_url_test,
)
# 官方概念：环境变量优先于配置文件，便于同一套迁移脚本指向不同库；当前实现：默认仍是 test，批 10 导入 prod 时显式传 ALEMBIC_DATABASE_URL

if config.config_file_name is not None:
    fileConfig(config.config_file_name)
    # 官方概念：fileConfig 用 ini 的 [loggers] 段配置日志；当前实现：让 alembic 日志按 ini 的格式输出

target_metadata = Base.metadata
# 官方概念：Alembic 用它对比模型与数据库现状，--autogenerate 据此生成迁移脚本
# 当前实现：指向 fuel_core.orm 的 Base；批 7 起域模型导入后，autogenerate 能看到 vehicles / fuel_records 两张表


def run_migrations_offline() -> None:
    """离线模式：只生成 SQL 脚本不连库。"""
    # 官方概念：literal_binds=True 把参数直接嵌进 SQL，便于阅读生成的脚本
    # 当前实现：dialect_opts 指定命名参数风格，适配 PostgreSQL
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection) -> None:
    """在线模式的实际迁移逻辑，在异步连接上同步执行 Alembic 操作。"""
    # 官方概念：Alembic 的 run_migrations 是同步 API，需在同步上下文中调用
    # 当前实现：把 async connection 传给 context.configure，Alembic 内部用 greenlet 桥接
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    """在线模式：异步引擎连 test 库执行迁移。"""
    # 官方概念：async_engine_from_config 从 ini 的 [alembic] 段建异步引擎；NullPool 不复用连接
    # 当前实现：connect_args 禁 prepared statement 缓存——6543 transaction pooling 必需（已实测）
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args={"statement_cache_size": 0},
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()
    # 官方概念：dispose 释放引擎持有的连接资源
    # 当前实现：迁移是一次性命令，用完即弃


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
