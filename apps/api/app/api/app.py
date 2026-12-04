"""App 更新检查路由：免登录读取 prod 最新版本，并从 v2 数据库流式提供 APK。"""

from fastapi import APIRouter, Depends, HTTPException  # 官方概念：APIRouter 分组路由、Depends 注入依赖、HTTPException 抛标准错误；当前实现：版本查询 + APK 下载
from fastapi.responses import StreamingResponse  # 官方概念：流式响应，按块输出二进制；当前实现：避免一次性把 APK 复制到响应缓冲区
from sqlalchemy import select  # 官方概念：SQLAlchemy 2.x 的查询构造入口；当前实现：按 name 查 app_artifacts
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由发布依赖注入

from app.core.database import get_release_db  # 当前实现：公开接口默认 prod，避免 v1 客户端无 header 时读到 test 空库
from app.model import AppArtifact, AppVersion  # 当前实现：发布产物表 + 版本表 ORM 模型
from app.schema import AppVersionOut  # 当前实现：版本出参契约
from app.service import get_latest_version  # 当前实现：版本查询服务

router = APIRouter(prefix="/api/v1/app", tags=["应用"])
# 官方概念：前缀与契约一致；当前实现：契约明确 /app/version 免登录可访问

CHUNK_SIZE = 64 * 1024
# 官方概念：模块级常量；当前实现：分块大小与 v1 客户端下载体验保持一致

APK_MEDIA_TYPE = "application/vnd.android.package-archive"
# 官方概念：MIME 类型常量；当前实现：Android 安装器识别的标准 APK 类型


@router.get("/version", response_model=AppVersionOut)
async def api_app_version(
    session: AsyncSession = Depends(get_release_db),
) -> AppVersion:
    """返回最新版本：无需 token，也无需客户端传 X-Database。"""
    # 官方概念：不声明 get_current_user 依赖即免登录；当前实现：更新检查发生在登录之前
    # 当前实现：get_release_db 默认 prod，只有显式 X-Database: test 才切测试库（供集成测试用）
    return await get_latest_version(session)


@router.get("/apk")
async def api_download_apk(
    session: AsyncSession = Depends(get_release_db),
) -> StreamingResponse:
    """从 v2 库读取 APK 并流式返回；不再依赖旧 Supabase Storage。"""
    # 官方概念：select().where() 生成参数化 SQL；scalar_one_or_none 返回 0/1 行
    # 当前实现：按固定主键 'apk' 取最新发布产物，避免任何外部存储回源
    row = (
        await session.execute(select(AppArtifact).where(AppArtifact.name == "apk"))
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="APK 尚未发布")
    # 官方概念：HTTPException 会走统一异常处理；当前实现：404 以裸 {detail} 返回

    content = row.content
    # 官方概念：bytes 切片生成 chunk；当前实现：3~4MB APK 分块输出，内存占用可控

    async def chunks():
        # 官方概念：async generator 可被 StreamingResponse 边产边发
        # 当前实现：按 CHUNK_SIZE 切分 bytea，保持响应体与上传文件逐字节一致
        for offset in range(0, len(content), CHUNK_SIZE):
            yield content[offset : offset + CHUNK_SIZE]

    return StreamingResponse(
        chunks(),
        media_type=APK_MEDIA_TYPE,
        headers={
            "Content-Disposition": 'attachment; filename="fuel_records.apk"',
            "Content-Length": str(row.size),
            "Cache-Control": "no-cache",
        },
    )
    # 官方概念：响应头告诉浏览器/安装器文件名与长度；当前实现：保持 v1 下载行为不变
