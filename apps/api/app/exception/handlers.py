"""全局异常处理：把异常转成统一的 {detail} 响应，并按级别记录日志。"""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from loguru import logger
from starlette.exceptions import HTTPException

from app.exception.base import BusinessException
from app.exception.errors import ERROR_MAP, PROTOCOL_ERROR_MAP


def _lookup(exc: Exception) -> tuple[str, int, str]:
    """按 MRO 查错误码表；子类未登记时用父类规则，最后 Exception 兜底。"""
    # 官方概念：type(exc).__mro__ 是异常类及其所有父类组成的查找顺序元组
    # 当前实现：从最具体的子类开始找，第一个在 ERROR_MAP 里的就是它的规则
    for exc_type in type(exc).__mro__:
        if exc_type in ERROR_MAP:
            return ERROR_MAP[exc_type]
    return ERROR_MAP[Exception]


def _format_validation_error(err: dict) -> str:
    """把一条 Pydantic 校验错误格式化成可读文本。"""
    # 官方概念：RequestValidationError.errors() 返回错误列表，每项含 loc(出错位置) 和 msg(原因)
    # 当前实现：把 loc 的路径用点号连起来，拼上 msg，例如 "body.amount: 输入应为数字"
    loc = ".".join(str(p) for p in err["loc"])
    return f"{loc}: {err['msg']}"


async def exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """所有已注册异常的统一入口：决定 HTTP 码、对外消息，并记日志。"""
    # 官方概念：request.state 是请求级属性袋，中间件之间靠它传递标记
    # 当前实现：打上 exception_handled 标记，批 5 的信封中间件据此放行错误响应（保持裸 {detail} 不套信封）
    request.state.exception_handled = True

    # 官方概念：HTTPException 是 Starlette 协议级异常（404/405 等），不在业务异常表里
    # 当前实现：协议异常用状态码本身查 PROTOCOL_ERROR_MAP，取不到就用异常自带 detail
    if isinstance(exc, HTTPException):
        http_status = exc.status_code
        body_msg = PROTOCOL_ERROR_MAP.get(http_status, str(exc.detail))
    else:
        # 官方概念：业务/校验异常走 ERROR_MAP，拿到 (业务码, HTTP码, 默认消息)
        # 当前实现：业务码 code 暂不进响应体（契约要求 {detail}），只用于控制内部日志分级
        code, http_status, default_msg = _lookup(exc)

        if isinstance(exc, RequestValidationError):
            # 当前实现：校验错误把每一条拼进 detail，让前端知道具体哪个字段错了
            messages = [_format_validation_error(e) for e in exc.errors()]
            body_msg = "\n".join(messages)
        elif isinstance(exc, BusinessException):
            # 官方概念：业务异常的 message 是对外安全的，detail 是内部敏感的
            # 当前实现：响应只给 message；detail 和原始异常只写日志，绝不进响应
            body_msg = exc.message
        else:
            # 当前实现：未预期的异常一律回固定消息"服务器内部错误"，不泄露堆栈或数据库细节
            body_msg = default_msg

    # 官方概念：logger.opt(exception=exc) 让 loguru 在日志里附上完整堆栈
    # 当前实现：500 记 error 带堆栈（供排查），4xx 记 warning 不带堆栈（避免噪音）
    # 官方概念：log.py 的 format 引用了 {extra[request_id]}，任何日志都必须绑定该字段，否则 loguru 格式化失败
    # 当前实现：从 request.state 取中间件写入的 request_id（取不到用 "-"），两个分支都先 bind 再打日志
    bound = logger.bind(request_id=getattr(request.state, "request_id", "-"))
    if http_status >= 500:
        # 官方概念：logger.opt(exception=exc) 让 loguru 附上完整堆栈
        # 当前实现：500 记 error 带堆栈供排查
        bound.opt(exception=exc).error("请求异常: {}", body_msg)
    else:
        # 官方概念：warning 级别不带堆栈，避免 4xx 的预期错误产生噪音
        # 当前实现：同样用绑定版 logger，保证 format 的 request_id 字段有值
        bound.warning("请求异常 [{}]: {}", http_status, body_msg)

    # 官方概念：JSONResponse 把 dict 序列化成 JSON 并设置 Content-Type
    # 当前实现：响应体严格按契约只放 detail 一个字段，不套信封、不带业务码
    return JSONResponse(status_code=http_status, content={"detail": body_msg})
