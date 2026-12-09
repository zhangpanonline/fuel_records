"""装配层业务服务包：认证与 App 版本查询。"""

from app.service.app_version import get_latest_version
from app.service.auth import get_user_by_id, login_user, refresh_session, register_user
# 官方概念：包级导入集中暴露服务函数；当前实现：router 从本包统一取

__all__ = ["get_latest_version", "get_user_by_id", "login_user", "refresh_session", "register_user"]
# 官方概念：__all__ 限定公开 API；当前实现：4 个服务函数
