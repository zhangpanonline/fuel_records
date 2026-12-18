"""把已签名的 v2 APK 写入 v2 数据库的 app_artifacts 表（prod 发布产物）。

用法：
    DB_PG_URL='postgresql+asyncpg://...' \
        uv run python apps/api/scripts/upload_apk.py [apk路径]

默认路径为 frontend/android/app/build/outputs/apk/release/app-release.apk。
只写显式传入的 DB_PG_URL，绝不读取旧仓库 .env，避免误写回旧库。
"""

import asyncio  # 官方概念：Python 标准异步框架；当前实现：SQLAlchemy async 引擎需要事件循环
import os  # 官方概念：标准库环境变量接口；当前实现：只从环境读取目标库连接串
import sys  # 官方概念：标准库系统接口；当前实现：读取可选命令行参数
from pathlib import Path  # 官方概念：标准库路径对象；当前实现：基于脚本位置定位 APK

from sqlalchemy.dialects.postgresql import insert as pg_insert  # 官方概念：PostgreSQL 方言的 INSERT；当前实现：ON CONFLICT 幂等覆盖
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine  # 官方概念：异步引擎/会话/工厂三件套；当前实现：直接写 bytea

from app.model.app_artifact import AppArtifact  # 当前实现：复用 ORM 表定义，避免两处 schema 漂移

DEFAULT_APK = (
    Path(__file__).resolve().parents[3]
    / "frontend"
    / "android"
    / "app"
    / "build"
    / "outputs"
    / "apk"
    / "release"
    / "app-release.apk"
)
# 官方概念：基于 __file__ 定位，避免依赖当前工作目录；当前实现：指向 Gradle 默认产物路径

CONTENT_TYPE = "application/vnd.android.package-archive"
# 官方概念：MIME 常量；当前实现：与下载接口响应头保持一致


async def upload(url: str, apk_path: Path) -> None:
    """把 APK 字节 upsert 进 app_artifacts(name='apk')。"""
    # 官方概念：create_async_engine 接受 SQLAlchemy 异步 URL；当前实现：调用方显式传 v2 prod 连接串
    engine = create_async_engine(url, connect_args={"statement_cache_size": 0})
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    payload = apk_path.read_bytes()
    # 官方概念：Path.read_bytes() 一次读入 bytes；当前实现：3~4MB 可接受，写入 bytea

    try:
        async with factory() as session:
            statement = pg_insert(AppArtifact.__table__).values(
                name="apk",
                content=payload,
                content_type=CONTENT_TYPE,
                size=len(payload),
            )
            # 官方概念：on_conflict_do_update 是 PG 的 UPSERT；当前实现：重复发版覆盖同一行，保持幂等
            statement = statement.on_conflict_do_update(
                index_elements=["name"],
                set_={
                    "content": statement.excluded.content,
                    "content_type": statement.excluded.content_type,
                    "size": statement.excluded.size,
                },
            )
            await session.execute(statement)
            await session.commit()
    finally:
        await engine.dispose()
        # 官方概念：dispose() 释放连接池；当前实现：脚本一次性运行后干净退出


def main() -> int:
    """参数校验与同步入口；任一缺失直接非零退出。"""
    apk_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_APK
    url = os.environ.get("DB_PG_URL", "").strip()
    if not url:
        print("缺少 DB_PG_URL（必须显式指向 v2 prod 库）", file=sys.stderr)
        return 1
    if not apk_path.is_file():
        print(f"APK 不存在: {apk_path}", file=sys.stderr)
        return 1

    asyncio.run(upload(url, apk_path))
    print(f"APK 已写入 v2 库: {apk_path} ({apk_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
