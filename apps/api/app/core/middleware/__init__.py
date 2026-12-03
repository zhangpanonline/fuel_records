"""中间件注册框架：集中管理注册顺序。"""

import inspect
from typing import Any

from fastapi import FastAPI

from app.core.middleware import process_time, logging, response
# 官方概念：import 让模块对象可用，才能引用它定义的 MIDDLEWARE 常量
# 当前实现：新增 response，加入注册列表

MIDDLEWARES: list[tuple[Any, dict[str, Any]]] = [
    process_time.MIDDLEWARE,
    logging.MIDDLEWARE,
    response.MIDDLEWARE,  # 放最后 → 注册后最外层 → 最后处理响应，包的是最终形态
]


def register_middleware(app: FastAPI) -> None:
    """按 MIDDLEWARES 顺序注册；后注册的执行时更靠外。"""
    for callable_obj, kwargs in MIDDLEWARES:
        if inspect.isclass(callable_obj):
            app.add_middleware(callable_obj, **kwargs)
        else:
            app.middleware("http")(callable_obj, **kwargs)
