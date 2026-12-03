"""日志中间件：为每个请求生成 request_id，注入 ContextVar 并写日志。"""

import uuid
from typing import Any  # 官方概念：typing 模块提供类型注解工具；Any 表示"任意类型"，用于无法精确标注的动态值

from fastapi import Request  # 官方概念：FastAPI 的请求对象，封装了 HTTP 请求的全部信息（头、方法、路径等）
from loguru import logger  # 官方概念：loguru 是第三方日志库，logger 是它的全局单例入口

from fuel_core.log import request_id_var  # 当前实现：导入批 2 定义的 ContextVar，用于存本次请求的 id


# 官方概念：async def 定义协程函数；中间件必须是异步的，才能用 await 等待下游处理
# 参数 request 是 incoming 请求；call_next 是 FastAPI 传入的"调用下游"回调
# 参数注解 Request / 返回注解 Any：Any 这里因为 call_next 是框架动态注入的复杂可调用对象，精确类型标注意义不大
async def logging_middleware(request: Request, call_next: Any) -> Any:
    # 官方概念：uuid.uuid4() 生成 128 位随机唯一标识符；str() 转成字符串存入 ContextVar
    # 当前实现：每个请求进来先生成 id 并 set 到当前任务的上下文，后续同请求内 get() 都能读到它
    request_id = str(uuid.uuid4())
    request_id_var.set(request_id)

    # 官方概念：request.state 是 FastAPI 提供的"请求级属性袋"，同一请求内任何组件都能读写它
    # 当前实现：把 id 也挂到 state，供全局异常 handler 取用（handler 不在中间件上下文里，读不到 ContextVar）
    request.state.request_id = request_id

    # 官方概念：logger.bind(**kwargs) 返回一个"绑定了 extra 字段的 logger 副本"，后续 .info() 打出的日志 record 里就带这些 extra 字段；format 里的 {extra[request_id]} 才能取到值
    # 当前实现：中间件里每次打日志前先 bind；log.py 的 format 恢复 {extra[request_id]} 占位符。
    bound = logger.bind(request_id=request_id)

    # 官方概念：HTTP 方法（GET/POST 等）和 URL 路径是 Request 的属性，用于标识这次请求
    # 当前实现：绑定后打两条日志，它们会带同一个 request_id
    bound.info(f"请求开始 {request.method} {request.url.path}")

    # 官方概念：await 让出事件循环，执行下游中间件 + 路由处理函数，拿到 Response
    # 当前实现：call_next 是框架给的回调，调用它才能把请求交给下一个环节
    response = await call_next(request)

    bound.info(f"请求完成 {request.method} {request.url.path}")
    return response  # 官方概念：中间件必须返回 Response 对象，它是 HTTP 响应的封装


# 官方概念：常量 MIDDLEWARE 用大写命名（Python 约定：模块级常量全大写）
# 当前实现：注册函数按 (可调用对象, 关键字参数) 二元组读取；函数式中间件参数为空字典 {}
MIDDLEWARE: tuple[Any, dict[str, Any]] = (logging_middleware, {})
