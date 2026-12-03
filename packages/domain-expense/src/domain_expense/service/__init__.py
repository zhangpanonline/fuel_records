"""记账域业务服务包：分类树、支出 CRUD 与统计口径放这里。"""

from domain_expense.service.category import (
    create_category,
    delete_category,
    list_categories,
    update_category,
)
from domain_expense.service.errors import ExpenseConflict, ExpenseDomainError, ExpenseNotFound
from domain_expense.service.expense import (
    create_expense,
    delete_expense,
    list_expenses,
    update_expense,
)
from domain_expense.service.stats import get_multi_summary, get_stats
# 官方概念：包级导入集中暴露服务函数；当前实现：api 层只从本包导入，域内重构不影响上层

__all__ = [
    "ExpenseConflict",
    "ExpenseDomainError",
    "ExpenseNotFound",
    "create_category",
    "create_expense",
    "delete_category",
    "delete_expense",
    "get_multi_summary",
    "get_stats",
    "list_categories",
    "list_expenses",
    "update_category",
    "update_expense",
]
# 官方概念：__all__ 限定公开 API；当前实现：12 个服务函数 + 3 类领域异常
