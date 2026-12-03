"""错误码表：异常类型到 (业务码, HTTP状态码, 默认消息) 的映射。"""

from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException

from app.exception.base import BusinessException


class NotFoundException(BusinessException):
    """资源不存在：查不到指定 id 的记录。"""
    pass


class AuthException(BusinessException):
    """认证失败：token 无效、过期或缺失。"""
    pass


class ConflictException(BusinessException):
    """资源冲突：如删除有子节点的分类、超出三级上限。"""
    pass


# 官方概念：dict 的键是"类型对象"（类本身可作键，因为类是可哈希的）；值是三元组
# 当前实现：_lookup 会按异常的 MRO 链查这张表，子类匹配不到就查父类，最后是 Exception 兜底
ERROR_MAP: dict[type, tuple[str, int, str]] = {
    RequestValidationError: ("422001", 422, "请求参数校验失败"),
    ConflictException: ("400001", 400, "操作与当前状态冲突"),
    NotFoundException: ("404001", 404, "资源不存在"),
    AuthException: ("401001", 401, "认证失败"),
    Exception: ("500001", 500, "服务器内部错误"),  # 兜底：未匹配到的异常一律 500，消息对外固定
}

# 官方概念：HTTPException 是 Starlette 的协议级异常（如路径不存在 404、方法不允许 405）
# 当前实现：这些没有业务码，直接用 HTTP 状态码作 code；消息走这张表或异常自带 detail
PROTOCOL_ERROR_MAP: dict[int, str] = {
    404: "路径不存在",
    405: "请求方法不允许",
    415: "不支持的媒体类型",
}
