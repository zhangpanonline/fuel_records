"""装配层 Pydantic 契约包：认证与 App 版本。"""

from app.schema.app_version import AppVersionOut, LatestVersionOut
from app.schema.auth import RefreshTokenIn, TokenOut, UserLogin, UserOut, UserRegister
# 官方概念：包级导入集中暴露契约模型；当前实现：router 从本包统一取模型

__all__ = ["AppVersionOut", "LatestVersionOut", "RefreshTokenIn", "TokenOut", "UserLogin", "UserOut", "UserRegister"]
# 官方概念：__all__ 限定公开 API；当前实现：6 个模型
