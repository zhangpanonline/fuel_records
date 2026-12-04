"""数据库层：按 X-Database 请求头选库的异步引擎、session 工厂与请求级依赖。"""

import asyncio
# 官方概念：asyncio 是 Python 标准库的异步并发框架；get_running_loop() 返回当前线程正在运行的事件循环
# 当前实现：用它区分不同事件循环，避免异步引擎的连接池被跨 loop 复用（TestClient 每次请求都新建 loop）

from collections.abc import AsyncGenerator
# 官方概念：collections.abc.AsyncGenerator 是异步生成器类型（async def + yield）
# 当前实现：get_db 用它标注返回类型，FastAPI 靠它识别这是生成器依赖

from typing import Literal
# 官方概念：typing.Literal 是限定字面量的类型注解，变量只能取列出的值
# 当前实现：DatabaseEnv 只能是 "prod" 或 "test"，防止拼错地名打到未知库

from fastapi import Request
# 官方概念：FastAPI 的 Request 对象封装 method/path/headers/state 等请求信息
# 当前实现：get_db 通过它读取 X-Database 请求头

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
# 官方概念：sqlalchemy.ext.asyncio 是 SQLAlchemy 的异步扩展子模块
# 当前实现：引擎类型/会话类型/工厂/建引擎函数四件套

from fuel_core.config import db_settings
# 官方概念：fuel_core 是共享内核包，config 暴露四组 Settings 单例
# 当前实现：读批 2 定义的 pg_url / pg_url_test 两条完整连接串

DatabaseEnv = Literal["prod", "test"]
# 官方概念：类型别名给联合字面量起名字，复用且语义清晰
# 当前实现：全文件统一用它标注环境参数

# 官方概念：元组可作字典 key（可哈希类型）；这里用 (环境, 事件循环 id) 复合 key
# 当前实现：同一环境在不同 loop 下各用一个引擎——异步引擎的连接池绑定创建时的 loop，跨 loop 复用会报
#          "Future attached to a different loop"；TestClient 每次请求新建 loop，必须按 loop 分桶
EngineKey = tuple[DatabaseEnv, int | None]
# 官方概念：类型别名给复合 key 类型起名；int | None 表示 loop id 可能是 None（同步上下文）
# 当前实现：生产环境 uvicorn 单 loop 只用一个桶；测试多 loop 各自隔离

_engines: dict[EngineKey, AsyncEngine] = {}
# 官方概念：字典缓存；key 含 loop id 保证同环境不同 loop 拿到不同引擎
# 当前实现：修掉两个 bug——① 第一个请求选的库污染后续；② 连接池跨 loop 复用崩溃

_session_factories: dict[EngineKey, async_sessionmaker[AsyncSession]] = {}
# 官方概念：同上，工厂也按 (环境, loop) 分桶
# 当前实现：工厂绑定对应桶的引擎，保证 session 打到正确的库和正确的 loop


def _current_loop_id() -> int | None:
    """取当前事件循环 id；无运行中的 loop（同步上下文）时返回 None。"""
    # 官方概念：asyncio.get_running_loop() 只在 async 上下文可用，否则抛 RuntimeError
    # 当前实现：try/except 兜底——让自检脚本顶层调用 get_engine() 也能工作
    try:
        return id(asyncio.get_running_loop())
    except RuntimeError:
        return None


def _url_for(env: DatabaseEnv) -> str:
    """按环境选连接串；只有明确的 prod 才用生产库。"""
    # 官方概念：函数封装"选择逻辑"，调用处不重复 if 判断
    # 当前实现：默认分支是 test（安全优先），prod 需显式传入
    return db_settings.pg_url if env == "prod" else db_settings.pg_url_test


def get_engine(env: DatabaseEnv = "test") -> AsyncEngine:
    """按 (环境, 事件循环) 懒加载异步引擎；同桶复用，跨桶各建各的。"""
    # 官方概念：默认参数 "test" 让无上下文调用（如脚本）默认走测试库
    # 当前实现：key 含当前 loop id——同一 loop 内复用引擎，不同 loop 各自新建（连接池不跨 loop）
    key: EngineKey = (env, _current_loop_id())
    if key not in _engines:
        # 官方概念：create_async_engine 只建引擎对象不立即连库（懒连接）
        # 当前实现：connect_args 禁 prepared statement 缓存——6543 transaction pooling 必需
        _engines[key] = create_async_engine(
            _url_for(env),
            connect_args={"statement_cache_size": 0},
            echo=False,
        )
    return _engines[key]


def get_session_factory(env: DatabaseEnv = "test") -> async_sessionmaker[AsyncSession]:
    """按 (环境, 事件循环) 懒加载 session 工厂；每次调用工厂产出独立 AsyncSession。"""
    # 官方概念：sessionmaker 是"会话的工厂"，不是会话本身
    # 当前实现：key 与 get_engine 一致，保证工厂和引擎落在同一个桶
    key: EngineKey = (env, _current_loop_id())
    if key not in _session_factories:
        _session_factories[key] = async_sessionmaker(
            get_engine(env),
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=True,
        )
    return _session_factories[key]


async def get_db(request: Request) -> AsyncGenerator[AsyncSession, None]:
    """请求级数据库依赖：按 X-Database 选库，yield 前后管理事务生命周期。"""
    # 官方概念：FastAPI 会自动把当前 Request 注入声明了 Request 参数的依赖函数
    # 当前实现：header 缺失/非法一律回退 test；只有精确等于 "prod" 才切生产库
    raw = request.headers.get("X-Database", "test").strip().lower()
    env: DatabaseEnv = "prod" if raw == "prod" else "test"

    # 官方概念：调用工厂产出新会话，对应"一个请求一个 session"
    # 当前实现：工厂已按环境选好引擎，session 自然连到对应的库
    session = get_session_factory(env)()
    session.begin()

    try:
        # 官方概念：yield 把 session 注入路由；函数在此暂停，响应处理完才继续
        # 当前实现：这里对应批 3 get_timing_probe 验证过的"yield 收尾"时机
        yield session
    except Exception:
        # 官方概念：路由抛异常时 yield 处重新抛出，被 except 捕获
        # 当前实现：异常回滚事务，保护数据一致性，再抛给上层 handler
        await session.rollback()
        raise
    else:
        # 官方概念：路由正常返回走 else 分支
        # 当前实现：提交事务，让本请求的写操作落库
        await session.commit()
    finally:
        # 官方概念：finally 无论正常/异常都执行，是资源清理的可靠位置
        # 当前实现：关闭会话，归还连接到连接池
        await session.close()


async def get_release_db(request: Request) -> AsyncGenerator[AsyncSession, None]:
    """公开发布依赖：默认 prod，只有显式 X-Database: test 才切测试库。

    官方概念：依赖函数可声明任意参数，FastAPI 自动注入 Request；生成器依赖用 yield 提供资源。
    当前实现：v1 客户端的版本检查用原生 fetch，不带 X-Database 头；通用 get_db 默认 test
              会让它读不到新版本记录（返回"暂无可用版本"）并回退旧 Supabase。发布信息属于
              生产数据，所以这里把默认值反过来——无头/非法头走 prod，仅测试显式声明 test。
    """
    raw = request.headers.get("X-Database", "prod").strip().lower()
    # 官方概念：str.strip().lower() 做请求头归一化；当前实现：只有精确 test 才切测试库
    env: DatabaseEnv = "test" if raw == "test" else "prod"

    session = get_session_factory(env)()
    # 官方概念：会话工厂按环境产出 AsyncSession；当前实现：复用按 loop 分桶的引擎缓存
    session.begin()

    try:
        yield session
    except Exception:
        await session.rollback()
        raise
    else:
        await session.commit()
    finally:
        await session.close()
