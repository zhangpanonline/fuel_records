"""装配层 ORM 模型包：用户与 App 版本表（跨领域共享，不属于某个 domain-*）。"""

from app.model.app_version import AppVersion
from app.model.user import User
# 官方概念：import 子模块会执行顶层代码，把 ORM 类注册进 Base.metadata
# 当前实现：Alembic env.py 导入本包，才能 autogenerate users / app_versions 及外键

__all__ = ["AppVersion", "User"]
# 官方概念：__all__ 限定公开 API；当前实现：对外暴露两张表模型
