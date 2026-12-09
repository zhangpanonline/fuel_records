"""共享安全工具：bcrypt 密码哈希与 JWT 签发/校验。"""

from datetime import datetime, timedelta, timezone  # 官方概念：标准库时间类型，timezone.utc 是 UTC 时区；当前实现：JWT 的 exp/iat 必须用 UTC 时间戳

import bcrypt  # 官方概念：bcrypt 是自适应单向哈希算法，内置随机盐；当前实现：密码只存哈希，不存明文
import jwt  # 官方概念：PyJWT 实现 JSON Web Token 的编码与解码；当前实现：签发 access token 并在请求时验证

from fuel_core.config import web_settings  # 当前实现：从批 2 的 WebSettings 读 JWT_SECRET / 算法 / 有效期


def hash_password(password: str) -> str:
    """明文密码 → bcrypt 哈希串（每次盐不同）。"""
    # 官方概念：gensalt 生成随机盐，hashpw 把盐嵌进结果；相同密码两次哈希必然不同
    # 当前实现：rounds=12 与 v1 一致；返回 str 方便存 VARCHAR(255)
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """校验明文密码是否匹配哈希串。"""
    # 官方概念：checkpw 从哈希串中取出盐重新计算并做常数时间比较；当前实现：异常哈希串视为验证失败而非 500
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"), hashed_password.encode("utf-8")
        )
    except (ValueError, TypeError):
        return False


def generate_access_token(user_id: int) -> str:
    """按 user_id 签发 access token。"""
    # 官方概念：JWT payload 是 Base64URL 编码的 JSON，不是加密——任何人都能读，但改一位签名就校验失败
    # 当前实现：sub 用字符串存用户 id，exp/iat 用 UTC datetime，type 标记 token 类型
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "exp": now + timedelta(minutes=web_settings.jwt_expire_minutes),
        "iat": now,
        "type": "access",
    }
    return jwt.encode(payload, web_settings.jwt_secret, algorithm=web_settings.jwt_algorithm)
    # 官方概念：签名用密钥 + 固定算法；当前实现：算法从配置读取，解码时只允许这一个（防 alg=none 攻击）


def generate_refresh_token(user_id: int) -> str:
    """按 user_id 签发 refresh token（长有效期，仅用于换 access token）。"""
    # 官方概念：refresh token 与 access token 用 type 字段区分，避免把 refresh token 当 access token 用
    # 当前实现：sub 用字符串存用户 id，有效期由 jwt_refresh_expire_minutes 配置（默认 30 天）
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "exp": now + timedelta(minutes=web_settings.jwt_refresh_expire_minutes),
        "iat": now,
        "type": "refresh",
    }
    return jwt.encode(payload, web_settings.jwt_secret, algorithm=web_settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """校验签名与过期时间，返回 payload；失败抛 PyJWT 异常。"""
    # 官方概念：解码时必须显式传 algorithms 白名单，否则攻击者可改用 none 算法绕过校验
    # 当前实现：只接受配置里的 HS256，且 PyJWT 自动校验 exp/iat
    return jwt.decode(
        token,
        web_settings.jwt_secret,
        algorithms=[web_settings.jwt_algorithm],
    )
