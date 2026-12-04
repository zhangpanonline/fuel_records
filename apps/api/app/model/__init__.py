"""装配层 ORM 模型包：用户、App 版本与发布产物表（跨领域共享，不属于某个 domain-*）。"""

from app.model.app_artifact import AppArtifact
from app.model.app_version import AppVersion
from app.model.user import User
# 官方概念：import 子模块会执行顶层代码，把 ORM 类注册进 Base.metadata
# 当前实现：Alembic env.py 导入本包，才能 autogenerate users / app_versions / app_artifacts 及外键

__all__ = ["AppArtifact", "AppVersion", "User"]
# 官方概念：__all__ 限定公开 API；当前实现：对外暴露三张表模型
