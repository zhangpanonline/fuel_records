"""记账域数据契约包：入参校验与出参形状（Pydantic）。"""

from domain_expense.schema.category import (
    CategoryCreate,
    CategoryUpdate,
    ExpenseCategoryListOut,
    ExpenseCategoryOut,
)
from domain_expense.schema.expense import ExpenseCreate, ExpenseListOut, ExpenseOut, ExpenseUpdate
from domain_expense.schema.stats import BreakdownItem, ExpenseStatsOut, MultiSummaryOut, PeriodItem
# 官方概念：包级导入集中暴露所有契约模型；当前实现：api 层只依赖本包，不感知内部文件划分

__all__ = [
    "BreakdownItem",
    "CategoryCreate",
    "CategoryUpdate",
    "ExpenseCategoryListOut",
    "ExpenseCategoryOut",
    "ExpenseCreate",
    "ExpenseListOut",
    "ExpenseOut",
    "ExpenseStatsOut",
    "ExpenseUpdate",
    "MultiSummaryOut",
    "PeriodItem",
]
# 官方概念：__all__ 限定通配符导入范围；当前实现：共 12 个契约模型
