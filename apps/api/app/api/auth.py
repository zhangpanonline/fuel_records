"""认证路由：登录、注册与当前用户。"""

from fastapi import APIRouter, Depends  # 官方概念：APIRouter 分组路由、Depends 注入依赖；当前实现：三个认证接口
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入

from app.core.deps import get_current_user, get_db  # 当前实现：数据库依赖与 JWT 鉴权依赖
from app.model import User  # 当前实现：当前用户 ORM 类型
from app.schema import RefreshTokenIn, TokenOut, UserLogin, UserOut, UserRegister  # 当前实现：认证契约
from app.service import login_user, refresh_session, register_user  # 当前实现：认证业务逻辑

router = APIRouter(prefix="/api/v1/auth", tags=["认证"])
# 官方概念：前缀统一；当前实现：前端 authClient 调 /auth/login 等路径


@router.post("/login", response_model=TokenOut)
async def api_login(
    payload: UserLogin,
    session: AsyncSession = Depends(get_db),
) -> TokenOut:
    """登录：校验密码后签发 token。"""
    return await login_user(session, payload)


@router.post("/register", response_model=TokenOut, status_code=201)
async def api_register(
    payload: UserRegister,
    session: AsyncSession = Depends(get_db),
) -> TokenOut:
    """注册：bcrypt 哈希入库，注册即登录。"""
    return await register_user(session, payload)
    # 官方概念：201 表示新资源创建；当前实现：前端不读返回值，但契约保留接口


@router.post("/refresh", response_model=TokenOut)
async def api_refresh(
    payload: RefreshTokenIn,
    session: AsyncSession = Depends(get_db),
) -> TokenOut:
    """续期：用 refresh token 换一对新 token，前端无感续期。"""
    return await refresh_session(session, payload)


@router.get("/me", response_model=UserOut)
async def api_me(current_user: User = Depends(get_current_user)) -> User:
    """当前用户：补 created_at，隐藏哈希密码。"""
    return current_user
    # 官方概念：依赖注入的对象直接作为响应，response_model 负责裁剪字段；当前实现：满足前端 UserInfo.created_at? 期望
