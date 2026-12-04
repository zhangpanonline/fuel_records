"""响应信封中间件：成功响应统一包成 {code, data, message}，错误响应与特殊场景放行。"""

import json
from typing import Any # 官方概念：typing 提供类型注解工具；Any 表示任意类型，用于动态的请求/响应对象

from fastapi import Request  # 官方概念：FastAPI 请求对象，封装 method/path/state 等请求信息
from fastapi.responses import JSONResponse  # 官方概念：FastAPI 的 JSON 响应类，自动序列化 dict 并设置 Content-Type
from starlette.responses import StreamingResponse  # 官方概念：Starlette 流式响应基类；FastAPI 的 StreamingResponse 继承它


# 官方概念：frozenset 是不可变集合，适合做成员判断且不会误改；range(100,200) 覆盖所有 1xx 无 body 状态码
# 当前实现：1xx + 204(No Content) + 304(Not Modified) 都没有响应体，不能包信封
_NO_BODY_STATUS = frozenset(range(100, 200)) | {204, 304}

# 官方概念：模块级常量把"路径白名单"集中声明，中间件只做集合成员判断而非散落的 if 比较
# 当前实现：这些接口要同时满足两代客户端——
#   新 v2 前端用 axios 拦截器，检测 code/data/message 三字段后拆出 data 使用；
#   旧 v1.1.9/1.1.10 客户端用原生 fetch，直接读顶层 data.version_code（无信封概念）。
#   信封里再加一份平铺的裸字段，两边都能解析，且旧客户端已发布、无法再改代码。
_LEGACY_FLAT_PATHS = frozenset({"/api/v1/app/version"})

async def unified_response(request: Request, call_next: Any) -> Any:
    """把成功响应包进信封；错误/流式/HEAD/无 body/非 api 路径原样放行。"""
    # 官方概念：await call_next 执行下游中间件与路由，拿到它产生的响应
    # 当前实现：先拿响应，再决定包不包
    response = await call_next(request)

    # 官方概念：request.state 是请求级属性袋，中间件之间靠它传递标记
    # 当前实现：五条放行规则——
    #   非 /api/ 路径（前端静态资源等）；异常已被 handler 处理（错误响应是裸 {detail}，契约要求不套信封）；
    #   流式响应（body_iterator 不能整体读入内存，APK 下载就是二进制流）；HEAD（按 HTTP 规范无 body）；无 body 状态码
    # 官方概念：BaseHTTPMiddleware 会把下游响应包成内部类型，isinstance(StreamingResponse) 不一定成立；
    #           Content-Type 是更稳的判别依据——只有 application/json 才值得拆包重封。
    # 当前实现：APK 下载是 application/vnd.android.package-archive，直接放行。
    content_type = response.headers.get("content-type", "")
    if (
        not request.url.path.startswith("/api/")
        or getattr(request.state, "exception_handled", False)
        or getattr(request.state, "is_stream", False)
        or isinstance(response, StreamingResponse)
        or not content_type.startswith("application/json")
        or request.method == "HEAD"
        or response.status_code in _NO_BODY_STATUS
    ):
        return response

    # 官方概念：body_iterator 是响应体的异步字节流，逐块 read 兼容流式底层
    # 当前实现：把下游响应体完整读入内存（本项目响应都是小 JSON，可接受）
    body = b""
    async for chunk in response.body_iterator:
        body += chunk

    # 官方概念：重建响应时 content-length 必须删除，否则新长度算不进去（JSONResponse 会自动重算）
    # 当前实现：保留原 headers 其他字段（如 X-Process-Time），只删长度字段
    headers = dict(response.headers)
    headers.pop("content-length", None)

    # 官方概念：json.loads 把 JSON 字节串还原成 Python 对象；空 body 用 None
    # 当前实现：把还原出的数据塞进 data 字段，包成统一信封结构
    data = json.loads(body) if body else None
    envelope: dict[str, Any] = {"code": "0", "data": data, "message": "success"}

    # 官方概念：dict.update 把另一个映射的键值对并入当前字典；isinstance 做运行时类型守卫
    # 当前实现：白名单路径（版本接口）把 data 里的裸字段再平铺一份到顶层——
    #   旧客户端读 envelope["version_code"] 命中原生 fetch 期望；
    #   新客户端读 envelope["data"]["version_code"] 命中 axios 拆信封后的期望；
    #   平铺用 setdefault 而非直接赋值，保证 code/data/message 三个信封字段不被业务数据覆盖。
    if request.url.path in _LEGACY_FLAT_PATHS and isinstance(data, dict):
        for key, value in data.items():
            envelope.setdefault(key, value)
    # 官方概念：JSONResponse 自动序列化 dict 并设置 application/json；status_code/headers 原样透传
    # 当前实现：返回带裸字段的信封，兼容两代客户端
    return JSONResponse(
        content=envelope,
        status_code=response.status_code,
        headers=headers,
    )

# 官方概念：常量 MIDDLEWARE 是 (可调用对象, 关键字参数) 二元组，供注册函数统一读取
# 当前实现：函数式中间件的参数字典为空
MIDDLEWARE: tuple[Any, dict[str, Any]] = (unified_response, {})