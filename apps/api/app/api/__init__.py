"""路由装配层：各领域路由在此集中暴露给 main.py。"""

from app.api.app import router as app_router
from app.api.auth import router as auth_router
from app.api.expense import router as expense_router
from app.api.fuel import router as fuel_router
from app.api.okx_grid import router as okx_grid_router
# 官方概念：从子模块重导出路由对象，装配层只依赖稳定名字；当前实现：fuel / expense / okx_grid / auth / app 五组路由

__all__ = ["app_router", "auth_router", "expense_router", "fuel_router", "okx_grid_router"]
# 官方概念：__all__ 限定公开 API；当前实现：main.py 只 include 这里列出的路由
