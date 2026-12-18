"""应用装配层：把各领域能力组装成一个 ASGI 应用。"""

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

import domain_expense
import domain_fuel
import domain_okxgrid
import fuel_core
from app.api import app_router, auth_router, expense_router, fuel_router, okx_grid_router  # 当前实现：fuel / expense / okx_grid / auth / app 五组路由统一装配
from app.core.middleware import register_middleware # 导入中间件注册函数
from fastapi.exceptions import RequestValidationError  # 官方概念：FastAPI 参数校验异常类，请求体/参数不符合 Pydantic 模型时抛出
from starlette.exceptions import HTTPException  # 官方概念：Starlette 协议级异常类（404 路径不存在、405 方法不允许等）
from app.exception.handlers import exception_handler  # 官方概念：全局异常处理函数，签名 (request, exc) → JSONResponse；当前实现：导入本仓第3步写的 handler

from fuel_core.log import setup_logging # 导入日志初始化函数

# 官方概念：setup_logging 必须在模块加载时立刻执行，确保后续所有日志（包括启动日志）都走统一 sink
# 当前实现：放在 import 之后、应用创建之前，与 framework main.py 的位置一致
setup_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """应用生命周期：yield 前启动、yield 后关闭；当前无启动期资源，留空壳待域迁移填充。"""
    # 官方概念：yield 之前放"启动时需要且只需一次"的初始化（如建表、种子数据）
    # 当前实现：本仓域迁移未开始（批 7+），暂无初始化动作，直接 yield
    yield
    # 官方概念：yield 之后放对应的清理（如关闭连接池）；无初始化则无需清理



def create_app() -> FastAPI:
    """创建并配置 ASGI 应用实例。"""
    application = FastAPI(
        title="Fuel Records API",
        version=fuel_core.__version__,
        lifespan=lifespan,
    )

    # 官方概念：中间件必须在 app 启动前注册；register_middleware 内部按 MIDDLEWARES 列表顺序
    # 逐一调用 app.add_middleware（类式）或 app.middleware("http")（函数式）
    # 当前实现：调用你在 middleware/__init__.py 写的注册函数，一次挂上 process_time + logging 两个中间件
    register_middleware(application)
    # 官方概念：add_exception_handler 把异常类型和处理函数绑定；捕获到该异常时改用此函数生成响应
    # 当前实现：三类全覆盖——校验错误、协议错误、其他所有异常（含业务异常与 500 兜底）
    application.add_exception_handler(RequestValidationError, exception_handler)
    application.add_exception_handler(HTTPException, exception_handler)
    application.add_exception_handler(Exception, exception_handler)

    # 官方概念：include_router 把 APIRouter 上定义的路由批量挂到应用；当前实现：油耗域接口进入 /api/v1/*
    application.include_router(fuel_router)
    application.include_router(expense_router)
    application.include_router(okx_grid_router)
    application.include_router(auth_router)
    application.include_router(app_router)
    # 官方概念：include_router 可多次调用，各域路由独立自治；当前实现：认证进入 /api/v1/auth/*，版本进入 /api/v1/app/*


    @application.get("/health", tags=["meta"])
    async def health() -> dict[str, object]:
        return {
            "status": "ok",
            "version": fuel_core.__version__,
            "pid": os.getpid(),
            "domains": [domain_fuel.name, domain_expense.name, domain_okxgrid.name],
        }

    return application


app = create_app()
