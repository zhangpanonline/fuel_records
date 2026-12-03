"""依赖注入集中地：所有路由共用的依赖放这里。"""

from fastapi import Depends, Request  # 官方概念：Depends 声明依赖、Request 封装当前请求；当前实现：数据库与鉴权依赖都在此集中
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer  # 官方概念：HTTPBearer 从 Authorization 头解析 Bearer token；当前实现：契约要求 Bearer <token>
from jwt import InvalidTokenError  # 官方概念：PyJWT 的异常基类，覆盖篡改/过期/alg=none 等失败；当前实现：统一转 401
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：数据库依赖产物

from app.core.database import get_db  # 当前实现：请求级数据库依赖（按 X-Database 选库）
from app.exception import AuthException  # 当前实现：批 4 的 401 业务异常
from app.model import User  # 当前实现：用户 ORM 模型
from app.service import get_user_by_id  # 当前实现：按 id 查用户
from fuel_core.security import decode_access_token  # 当前实现：共享内核的 JWT 校验

bearer_scheme = HTTPBearer(auto_error=False)
# 官方概念：auto_error=False 让缺失头时不由 FastAPI 直接抛 403；当前实现：统一交给 AuthException → 裸 {detail} 401


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    session: AsyncSession = Depends(get_db),
) -> User:
    """从 Bearer token 解析当前用户；失败一律 401。"""
    # 官方概念：依赖函数可继续声明依赖，FastAPI 会解析依赖树；当前实现：token 与 DB session 都自动注入
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AuthException("缺少或无效的 Authorization 头")
    # 官方概念：scheme 是 Bearer 的大小写不敏感比较；当前实现：防止 Basic 等其他方案混入

    try:
        payload = decode_access_token(credentials.credentials)
    except InvalidTokenError as exc:
        raise AuthException("token 无效或已过期") from exc
    # 官方概念：解码时只接受 HS256 白名单，alg=none 会被 PyJWT 拒绝；当前实现：知识点 20——payload 不是加密，签名必须锁死算法

    raw_id = payload.get("sub")
    if payload.get("type") != "access" or not str(raw_id).isdigit():
        raise AuthException("token 内容不合法")
    # 官方概念：payload 可被任何人读到，必须校验业务字段；当前实现：type 标记与 sub 数字格式双校验

    return await get_user_by_id(session, int(raw_id))
    # 官方概念：返回对象作为 Depends(get_current_user) 的结果注入路由；当前实现：路由用 current_user.id 做数据隔离


__all__ = ["bearer_scheme", "get_current_user", "get_db"]
# 官方概念：__all__ 限定公开 API；当前实现：保留 get_db 重导出兼容旧 import
