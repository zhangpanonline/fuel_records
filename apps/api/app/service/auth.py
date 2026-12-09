"""认证业务逻辑：注册（bcrypt 哈希）、登录（签发 JWT）与续期（refresh token 换新 token）。"""

from jwt import InvalidTokenError  # 官方概念：PyJWT 异常基类；当前实现：refresh token 解码失败统一转 401

from sqlalchemy import select  # 官方概念：SQLAlchemy 2.0 查询构造器；当前实现：按用户名查用户
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入

from app.exception import AuthException, ConflictException  # 当前实现：批 4 的业务异常树
from app.model import User  # 当前实现：用户表
from app.schema import RefreshTokenIn, TokenOut, UserLogin, UserRegister  # 当前实现：认证契约
from fuel_core.security import (
    decode_access_token,
    generate_access_token,
    generate_refresh_token,
    hash_password,
    verify_password,
)  # 当前实现：共享内核的安全工具


async def register_user(session: AsyncSession, payload: UserRegister) -> TokenOut:
    """注册新用户：查重 → 哈希 → 写库 → 签发 token（注册即登录）。"""
    existing = (
        await session.execute(select(User).where(User.username == payload.username))
    ).scalars().first()
    if existing is not None:
        raise ConflictException(f"用户名 '{payload.username}' 已被注册")
    # 官方概念：唯一性校验在应用层先做一次，数据库 unique 约束是最后防线；当前实现：冲突回 400

    user = User(
        username=payload.username,
        hashed_password=hash_password(payload.password),
    )
    # 官方概念：bcrypt 每次生成不同随机盐，相同密码两次注册哈希串不同；当前实现：知识点 19——防彩虹表/撞库
    session.add(user)
    await session.flush()
    await session.refresh(user)
    return _issue_tokens(user.id)
    # 官方概念：flush 拿自增 id 才能签 token；当前实现：事务由 get_db 统一提交


async def login_user(session: AsyncSession, payload: UserLogin) -> TokenOut:
    """登录：校验用户名与密码，成功签发 token 对。"""
    user = (
        await session.execute(select(User).where(User.username == payload.username))
    ).scalars().first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise AuthException("用户名或密码错误")
    # 官方概念：失败信息对用户名不存在与密码错误保持一致，避免账号枚举；当前实现：统一 401
    return _issue_tokens(user.id)


async def refresh_session(session: AsyncSession, payload: RefreshTokenIn) -> TokenOut:
    """续期：校验 refresh token，签发新的 token 对（轮换）。"""
    try:
        claims = decode_access_token(payload.refresh_token)
    except InvalidTokenError as exc:
        raise AuthException("refresh token 无效或已过期") from exc
    # 官方概念：refresh token 用同一套 HS256 校验签名与过期时间；当前实现：失败统一 401 裸 detail

    raw_id = claims.get("sub")
    if claims.get("type") != "refresh" or not str(raw_id).isdigit():
        raise AuthException("refresh token 内容不合法")
    # 官方概念：type 必须是 refresh，防止把 access token 当 refresh token 用；当前实现：sub 数字格式双校验

    user = await get_user_by_id(session, int(raw_id))
    # 官方概念：确认用户仍存在（可能被删/禁用）；当前实现：not found 抛 401
    return _issue_tokens(user.id)


def _issue_tokens(user_id: int) -> TokenOut:
    """签发一对 token：短效 access + 长效 refresh。"""
    return TokenOut(
        access_token=generate_access_token(user_id),
        token_type="bearer",
        refresh_token=generate_refresh_token(user_id),
    )


async def get_user_by_id(session: AsyncSession, user_id: int) -> User:
    """按主键取用户；not found 抛 401。"""
    user = await session.get(User, user_id)
    if user is None:
        raise AuthException("用户不存在或 token 已失效")
    return user
