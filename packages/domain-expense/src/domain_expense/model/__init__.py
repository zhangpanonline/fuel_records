"""记账域 ORM 模型包：表结构集中在这里，供 Alembic 元数据与 service 共用。"""

from domain_expense.model.category import ExpenseCategory
from domain_expense.model.expense import Expense
# 官方概念：import 子模块会执行顶层代码，把 ORM 类注册进 Base.metadata
# 当前实现：Alembic env.py 导入本包后即可 autogenerate 两张表

__all__ = ["Expense", "ExpenseCategory"]
# 官方概念：__all__ 限定公开 API；当前实现：对外只暴露两张表的模型类
