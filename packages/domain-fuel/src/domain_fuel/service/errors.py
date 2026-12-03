"""油耗域内部异常：领域层不依赖 api 层异常类，由路由层翻译成 HTTP 响应。"""

class FuelDomainError(Exception):
    """油耗域异常基类。"""
    # 官方概念：自定义异常继承 Exception 才能被 try/except 捕获；领域异常不带 HTTP 语义，保持层边界干净
    # 当前实现：api 层 router 捕获本类异常，再转成 NotFoundException / ConflictException


class FuelNotFound(FuelDomainError):
    """资源不存在（车辆或加油记录找不到）。"""
    # 官方概念：子类只表达语义，不重复实现；当前实现：router 收到后映射到 404


class FuelConflict(FuelDomainError):
    """业务规则冲突（里程倒退、分组参数非法、车辆有关联记录等）。"""
    # 官方概念：异常分类让上层能按类型分派；当前实现：router 收到后映射到 400
