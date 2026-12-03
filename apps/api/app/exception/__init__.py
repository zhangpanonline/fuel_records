"""异常处理：包级导出业务异常类，隐藏内部模块结构。"""

# 官方概念：包级 import 让异常类在 app.exception 命名空间直接可用
# 当前实现：业务代码写 from app.exception import NotFoundException 即可，不必知道它定义在 errors.py
from app.exception.base import BusinessException
from app.exception.errors import AuthException, ConflictException, NotFoundException

# 官方概念：__all__ 声明公开 API 列表，控制 from ... import * 的导出范围
# 当前实现：只导出异常类，不导出 ERROR_MAP/handler 等内部实现细节
__all__ = [
    "AuthException",
    "BusinessException",
    "ConflictException",
    "NotFoundException",
]
