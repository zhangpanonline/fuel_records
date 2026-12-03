"""记账域内部异常：由 api 层路由翻译成 HTTP 响应，保持领域层不依赖 FastAPI。"""

class ExpenseDomainError(Exception):
    """记账域异常基类。"""
    # 官方概念：自定义异常继承 Exception 才能被捕获；当前实现：统一被 router 捕获翻译


class ExpenseNotFound(ExpenseDomainError):
    """资源不存在（记录或分类找不到）。"""
    # 官方概念：子类表达语义；当前实现：router 映射为 404


class ExpenseConflict(ExpenseDomainError):
    """业务规则冲突（分类链非法、超过三级、有子节点等）。"""
    # 官方概念：按异常类型分派；当前实现：router 映射为 400，文案直接进裸 {detail}
