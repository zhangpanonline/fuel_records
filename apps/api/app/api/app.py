"""App 更新检查路由：免登录读取最新版本，并代理 APK 下载。"""

from fastapi import APIRouter, Depends, HTTPException  # 官方概念：APIRouter 分组路由、Depends 注入依赖、HTTPException 抛标准错误；当前实现：版本查询 + APK 代理
from fastapi.responses import StreamingResponse  # 官方概念：流式响应，边下载边转发，不在内存里堆完整 APK
from httpx import AsyncClient, Timeout  # 官方概念：异步 HTTP 客户端与超时配置；当前实现：回源拉取 APK
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入
from starlette.background import BackgroundTask  # 官方概念：响应发出后执行清理任务；当前实现：关闭上游连接

from app.core.deps import get_db  # 当前实现：数据库依赖（仍按 X-Database 选库）
from app.model import AppVersion  # 当前实现：版本表 ORM 模型
from app.schema import AppVersionOut  # 当前实现：版本出参契约
from app.service import get_latest_version  # 当前实现：版本查询服务
from fuel_core.config import web_settings  # 当前实现：APK 回源地址从 SUPABASE_URL 读取

router = APIRouter(prefix="/api/v1/app", tags=["应用"])
# 官方概念：前缀与契约一致；当前实现：契约明确 /app/version 免登录可访问

APK_DOWNLOAD_PATH = "/api/v1/app/apk"
CHUNK_SIZE = 64 * 1024
# 官方概念：模块级常量；当前实现：下载路径与分块大小沿用 v1，避免客户端改动


def _apk_upstream_url(version_code: int) -> str:
    """拼出 APK 回源地址，用 version_code 作为 CDN 缓存键。"""
    # 官方概念：URL 拼接用 rstrip('/') 避免重复斜杠；当前实现：沿用旧的 Supabase Storage 公共桶路径
    if not web_settings.supabase_url:
        raise HTTPException(status_code=500, detail="未配置 SUPABASE_URL")
    base = web_settings.supabase_url.rstrip("/")
    return f"{base}/storage/v1/object/public/apk/fuel_records.apk?v={version_code}"


@router.get("/version", response_model=AppVersionOut)
async def api_app_version(session: AsyncSession = Depends(get_db)) -> AppVersion:
    """返回最新版本：无 token 也可访问。"""
    # 官方概念：本路由不声明 get_current_user 依赖，因此无需 Bearer token；当前实现：前端更新检查先于登录执行
    return await get_latest_version(session)


@router.get("/apk")
async def api_download_apk(session: AsyncSession = Depends(get_db)) -> StreamingResponse:
    """流式代理下载 APK：先校验上游状态，再开始转发，避免 200 + 截断文件。"""
    # 官方概念：Depends(get_db) 让本路由也按 X-Database 选库；当前实现：版本号只用于缓存键，不写库
    latest = await get_latest_version(session)
    url = _apk_upstream_url(latest.version_code)
    client = AsyncClient(timeout=Timeout(30.0, read=120.0), follow_redirects=True)
    try:
        # 官方概念：send(..., stream=True) 延迟读取响应体；当前实现：先拿到状态码再决定是否流式转发
        upstream = await client.send(client.build_request("GET", url), stream=True)
        upstream.raise_for_status()
    except Exception as exc:
        await client.aclose()
        raise HTTPException(status_code=502, detail=f"APK 上游不可用：{exc}") from exc

    async def cleanup() -> None:
        # 官方概念：BackgroundTask 在响应发送完成后执行；当前实现：释放上游与客户端连接
        await upstream.aclose()
        await client.aclose()

    return StreamingResponse(
        upstream.aiter_bytes(chunk_size=CHUNK_SIZE),
        media_type="application/vnd.android.package-archive",
        headers={
            "Content-Disposition": 'attachment; filename="fuel_records.apk"',
            "Cache-Control": "no-cache",
        },
        background=BackgroundTask(cleanup),
    )
