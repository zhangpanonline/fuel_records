"""配置拆组：按职责把环境变量分成四组，每组独立读 .env。"""
from pydantic_settings import BaseSettings
from pydantic import Field

class BaseSettingsWithEnv(BaseSettings):
    """公共基类：统一指定 .env 文件，忽略未知环境变量。"""

    model_config = {
        "env_file": ".env",
        "extra": "ignore",
    }

class CommonSettings(BaseSettingsWithEnv):
    """通用配置：无 env_prefix，判定运行环境。"""

    environment: str = "development"

class WebSettings(BaseSettingsWithEnv):
    """Web 层配置：JWT 密钥、应用名等。"""

    app_name: str = "Fuel Records API"
    jwt_secret: str = Field(
        default="fuel-records-development-secret-key-2026",
        description="JWT 密钥",
        validation_alias="JWT_SECRET",
    )
    jwt_expire_minutes: int = Field(
        default=1440,
        description="access token 有效期（分钟）",
        validation_alias="JWT_EXPIRE_MINUTES",
    )
    jwt_refresh_expire_minutes: int = Field(
        default=43200,
        description="refresh token 有效期（分钟，默认 30 天）",
        validation_alias="JWT_REFRESH_EXPIRE_MINUTES",
    )
    jwt_algorithm: str = Field(
        default="HS256",
        description="JWT 签名算法，解码时作为白名单",
        validation_alias="JWT_ALGORITHM",
    )
    # 官方概念：validation_alias 让字段绕过 env_prefix 直接用无前缀的环境变量名；当前实现：兼容 v1 的 JWT_* 命名
    # 当前实现：APK 已改存 v2 库的 app_artifacts 表，旧的 SUPABASE_URL 回源配置已删除

    model_config = {"env_prefix": "WEB_"}

class DBSettings(BaseSettingsWithEnv):
    """数据库配置：prod/test 两套连接串。"""

    pg_url: str = ""
    pg_url_test: str = ""

    model_config = {"env_prefix": "DB_"}

class LogSettings(BaseSettingsWithEnv):
    """日志配置：级别与慢查询阈值。"""

    level: str = "INFO"
    slow_query_ms: float = 200.0

    model_config = {"env_prefix": "LOG_"}

common_settings = CommonSettings()
web_settings = WebSettings()
db_settings = DBSettings()
log_settings = LogSettings()