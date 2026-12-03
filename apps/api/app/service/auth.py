"""认证业务逻辑：注册（bcrypt 哈希）与登录（签发 JWT）。"""

from sqlalchemy import select  # 官方概念：SQLAlchemy 2.0 查询构造器；当前实现：按用户名查用户
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入

from app.exception import AuthException, ConflictException  # 当前实现：批 4 的业务异常树
from app.model import User  # 当前实现：用户表
from app.schema import TokenOut, UserLogin, UserRegister  # 当前实现：认证契约
from fuel_core.security import generate_access_token, hash_password, verify_password  # 当前实现：共享内核的安全工具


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
    return TokenOut(access_token=generate_access_token(user.id), token_type="bearer")
    # 官方概念：flush 拿自增 id 才能签 token；当前实现：事务由 get_db 统一提交


async def login_user(session: AsyncSession, payload: UserLogin) -> TokenOut:
    """登录：校验用户名与密码，成功签发 token。"""
    user = (
        await session.execute(select(User).where(User.username == payload.username))
    ).scalars().first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise AuthException("用户名或密码错误")
    # 官方概念：失败信息对用户名不存在与密码错误保持一致，避免账号枚举；当前实现：统一 401
    return TokenOut(access_token=generate_access_token(user.id), token_type="bearer")


async def get_user_by_id(session: AsyncSession, user_id: int) -> User:
    """按主键取用户；not found 抛 401。"""
    user = await session.get(User, user_id)
    if user is None:
        raise AuthException("用户不存在或 token 已失效")
    return user
