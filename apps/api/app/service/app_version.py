"""App 版本查询：后端只读最新发版记录。"""

from sqlalchemy import desc, select  # 官方概念：select 构造查询、desc 倒序；当前实现：版本号最大的即最新
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入

from app.exception import NotFoundException  # 当前实现：无版本记录时 404
from app.model import AppVersion  # 当前实现：版本表


async def get_latest_version(session: AsyncSession) -> AppVersion:
    """取 version_code 最大的发版记录。"""
    result = await session.execute(
        select(AppVersion).order_by(desc(AppVersion.version_code), desc(AppVersion.id)).limit(1)
    )
    version = result.scalars().first()
    if version is None:
        raise NotFoundException("暂无可用版本")
    return version
    # 官方概念：limit(1) + scalars().first() 取单行；当前实现：双字段排序保证 version_code 相同时取最新一条
