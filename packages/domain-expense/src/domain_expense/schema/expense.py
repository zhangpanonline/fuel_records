"""支出记录 Pydantic 契约：入参、出参与分页列表。"""

from datetime import datetime  # 官方概念：标准库日期时间类型；当前实现：expense_date / created_at / updated_at

from pydantic import BaseModel, ConfigDict, Field  # 官方概念：pydantic 数据校验库；当前实现：BaseModel 定义模型、Field 写约束

from domain_expense.schema._base import as_float, as_required_float  # 当前实现：统一 Decimal→float，保证前端拿到数字


class ExpenseCreate(BaseModel):
    """创建支出请求体：字段与前端 CreateExpensePayload 对齐。"""

    amount: float = Field(..., gt=0, description="金额（元）")
    # 官方概念：gt=0 要求严格正数；当前实现：前端传 number，Pydantic 校验后由 service 转 Decimal 入库
    category_l1: str = Field(..., min_length=1, max_length=50)
    category_l2: str = Field(..., min_length=1, max_length=50)
    category_l3: str = Field(..., min_length=1, max_length=50)
    # 官方概念：三个字段都必填；当前实现：v2 记账固定记到三级路径（前端分类树最细三级）
    note: str | None = Field(None, description="备注")
    expense_date: datetime = Field(..., description="支出时间（含时分）")
    # 官方概念：datetime 由 Pydantic 从 ISO 字符串解析；当前实现：前端传 'YYYY-MM-DDTHH:mm' 也能解析


class ExpenseUpdate(BaseModel):
    """修改支出请求体：所有字段可选。"""

    amount: float | None = Field(None, gt=0)
    category_l1: str | None = Field(None, min_length=1, max_length=50)
    category_l2: str | None = Field(None, min_length=1, max_length=50)
    category_l3: str | None = Field(None, min_length=1, max_length=50)
    note: str | None = None
    expense_date: datetime | None = None
    # 官方概念：默认值 None + router 的 exclude_unset 区分"未传"与"传 null"；当前实现：只更新显式字段


class ExpenseOut(BaseModel):
    """支出出参：9 个字段与前端 Expense 接口一致。"""

    model_config = ConfigDict(from_attributes=True)
    # 官方概念：from_attributes 允许从 ORM 对象构造；当前实现：router 传 ORM 实例即可

    id: int
    amount: float
    category_l1: str
    category_l2: str
    category_l3: str
    note: str | None
    expense_date: datetime
    created_at: datetime
    updated_at: datetime | None
    # 官方概念：字段白名单裁剪响应；当前实现：user_id 不出现在前端契约里，因此不外泄

    @staticmethod
    def from_orm_model(expense: object) -> "ExpenseOut":
        """把 ORM 支出对象转成出参模型。"""
        return ExpenseOut(
            id=expense.id,  # type: ignore[attr-defined]
            amount=as_required_float(expense.amount),  # type: ignore[attr-defined]
            category_l1=expense.category_l1,  # type: ignore[attr-defined]
            category_l2=expense.category_l2,  # type: ignore[attr-defined]
            category_l3=expense.category_l3,  # type: ignore[attr-defined]
            note=expense.note,  # type: ignore[attr-defined]
            expense_date=expense.expense_date,  # type: ignore[attr-defined]
            created_at=expense.created_at,  # type: ignore[attr-defined]
            updated_at=expense.updated_at,  # type: ignore[attr-defined]
        )
        # 官方概念：静态方法集中做 ORM→DTO 转换；当前实现：只有 amount 需要 Decimal→float


class ExpenseListOut(BaseModel):
    """分页列表出参：前端 ExpenseListResponse 用 items 而非 records。"""

    items: list[ExpenseOut]
    total: int
    page: int
    page_size: int
    # 官方概念：与 fuel 域 records 字段不同；当前实现：严格按各自契约，避免前端改解包
