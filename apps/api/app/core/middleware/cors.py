"""CORS 中间件 — 让 Capacitor WebView / 浏览器跨域访问后端 API。

官方概念：CORS（Cross-Origin Resource Sharing，跨源资源共享）是浏览器的一道安全Gate——
          当页面所在的"源"(协议+域名+端口) 与请求的源不同，浏览器会先拦截，
          只有服务端在响应里带回 Access-Control-Allow-Origin 等头，才放行给 JS 读取。
          简单 GET/POST 会在响应阶段校验；带自定义头或非简单方法会先发 OPTIONS "预检"，
          预检拿到 2xx + 允许头后，真正的请求才会发出。
当前实现：Capacitor 打包的页面源是 http://localhost（Android）或 capacitor://localhost（iOS），
          而 API 在 https://fuel-records.fly.dev，属于跨域。v1 后端配有 CORSMiddleware，
          v2 重构时漏掉，导致 WebView 里所有请求被浏览器拦截，axios 报 "Network Error"
          （检查更新、登录都中招）。这里补回中间件，配置与 v1 一致（全放通），
          并放在注册列表最外层，确保预检 OPTIONS 与异常响应也能拿到 CORS 头。
"""

from typing import Any
# 官方概念：typing.Any 是"任意类型"的占位类型，用于此处中间件的可调用对象与参数字典
#           它关闭静态类型检查，因为注册框架接受"类式"或"函数式"两种中间件，签名不统一
# 当前实现：MIDDLEWARE 常量的类型标注沿用其他中间件模块的写法，保持注册框架读取接口一致

from fastapi.middleware.cors import CORSMiddleware
# 官方概念：fastapi.middleware.cors 是 FastAPI 官方封装的 Starlette CORSMiddleware
#          它是 ASGI 中间件"类"，在 add_middleware 时传入配置参数，
#          内部自动处理 OPTIONS 预检并给响应注入 Access-Control-* 系列头
# 当前实现：用官方类，而不是自己手写响应头，避免漏掉预检分支或凭证场景

# 官方概念：常量 MIDDLEWARE 是 (可调用对象, 关键字参数) 二元组
#          注册框架用 inspect.isclass 判断：是类 → app.add_middleware(类, **参数)
# 当前实现：第一项是 CORSMiddleware 类；第二项是它的配置字典，等价于 v1 的 add_middleware 调用
MIDDLEWARE: tuple[Any, dict[str, Any]] = (
    CORSMiddleware,
    {
        # 官方概念：allow_origins 是允许访问的源白名单；"*" 表示任意源
        #           注意与 allow_credentials=True 同用时，Starlette 会回显具体 Origin 而非字面 "*"，
        #           以满足浏览器"带凭证的请求不能用通配符"的规则
        # 当前实现：与 v1 一致全放通——移动端 WebView 的源不固定（localhost/capacitor://），
        #           且 API 无 cookie 凭证（认证走 Bearer Token），全放通风险可控
        "allow_origins": ["*"],
        # 官方概念：allow_credentials 决定响应是否带 Access-Control-Allow-Credentials: true，
        #           允许浏览器携带 cookie / 认证头跨域
        # 当前实现：沿用 v1 配置；虽然本项目用 Bearer Token 不依赖 cookie，保持一致避免行为差异
        "allow_credentials": True,
        # 官方概念：allow_methods 是允许的 HTTP 方法白名单，"*" 覆盖 GET/POST/PUT/DELETE/OPTIONS 等
        # 当前实现：全放通，避免新增接口时忘记补方法导致预检失败
        "allow_methods": ["*"],
        # 官方概念：allow_headers 是允许请求携带的头白名单，"*" 表示任意头
        # 当前实现：前端业务请求会带 Authorization / X-Database / Content-Type，全放通确保预检通过
        "allow_headers": ["*"],
    },
)
