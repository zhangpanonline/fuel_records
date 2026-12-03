"""响应时间中间件：给每个响应加 X-Process-Time 头（毫秒）。"""

import time
from typing import Any

from fastapi import Request


async def process_time(request: Request, call_next: Any) -> Any:
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Process-Time"] = str(elapsed_ms)
    return response


MIDDLEWARE: tuple[Any, dict[str, Any]] = (process_time, {})
