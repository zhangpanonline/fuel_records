"""日志配置：loguru 走 stdout，生产 JSON、开发彩色；request_id 用 ContextVar 跨调用传递。"""
import contextvars
import sys

from loguru import logger

from fuel_core.config import common_settings, log_settings

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar(
    "request_id", default=""
)

def setup_logging() -> None:
    """初始化日志 sink：先清空默认 sink，再按环境挂载 stdout。"""
    logger.remove()
    if common_settings.environment == "production":
        # serialize=True 把每条日志输出为单行 JSON
        logger.add(sys.stdout, level=log_settings.level, serialize=True)
    else:
        logger.add(
            sys.stdout,
            level=log_settings.level,
            format=(
                "<green>{time:YYYY-MM-DD HH:mm:ss.SSS}</green> | "
                "<level>{level: <8}</level> | "
                # 官方概念：{extra[xxx]} 是 loguru format 语法，取 logger.bind(xxx=...) 绑定的值
                # 当前实现：批 3 中间件每次打日志前 bind(request_id=...)，这里才有值可读
                "<cyan>{extra[request_id]}</cyan> | "
                "<cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> | "
                "<level>{message}</level>"
            ),
            colorize=True,
        )