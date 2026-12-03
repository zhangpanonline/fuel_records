"""支出记录业务逻辑：分类链校验、CRUD 与多条件筛选。"""

from datetime import date, datetime, time, timedelta  # 官方概念：标准库日期时间；当前实现：解析筛选字符串并取当天首尾边界
from decimal import Decimal  # 官方概念：精确十进制；当前实现：金额入参是 float，入库前转 Decimal 避免精度问题

from sqlalchemy import desc, func, select  # 官方概念：select 构造查询、desc 倒序、func 聚合；当前实现：SQLAlchemy 2.0 异步查询
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 FastAPI 依赖注入

from domain_expense.constants import PLACEHOLDER_USER_ID  # 当前实现：认证前固定用户 1
from domain_expense.model import Expense, ExpenseCategory  # 当前实现：支出表与分类表
from domain_expense.schema import ExpenseCreate, ExpenseUpdate  # 当前实现：已校验的入参模型
from domain_expense.service.errors import ExpenseConflict, ExpenseNotFound  # 当前实现：领域异常


def _parse_date(value: str | None) -> date | None:
    """把 'YYYY-MM-DD' 或 ISO 前缀解析为 date。"""
    if not value or len(value) < 10:
        return None
    try:
        return datetime.strptime(value[:10], "%Y-%m-%d").date()
    except ValueError:
        return None
    # 官方概念：边界校验函数返回 None 表示无效；当前实现：避免非法日期变成 500


async def _validate_category_chain(
    session: AsyncSession,
    l1: str,
    l2: str,
    l3: str,
    user_id: int,
) -> None:
    """校验 L1→L2→L3 是合法父子链且属于当前用户。"""
    # 官方概念：异步校验函数；当前实现：沿用 v1 规则，防止账目挂到不存在的分类路径
    conditions = [ExpenseCategory.user_id == user_id]
    cat_l1 = (
        await session.execute(
            select(ExpenseCategory).where(
                *conditions,
                ExpenseCategory.name == l1,
                ExpenseCategory.level == 1,
                ExpenseCategory.parent_id.is_(None),
            )
        )
    ).scalars().first()
    if cat_l1 is None:
        raise ExpenseNotFound(f"一级分类 '{l1}' 不存在")

    cat_l2 = (
        await session.execute(
            select(ExpenseCategory).where(
                *conditions,
                ExpenseCategory.name == l2,
                ExpenseCategory.level == 2,
                ExpenseCategory.parent_id == cat_l1.id,
            )
        )
    ).scalars().first()
    if cat_l2 is None:
        raise ExpenseConflict(f"二级分类 '{l2}' 不属于一级分类 '{l1}'")

    cat_l3 = (
        await session.execute(
            select(ExpenseCategory).where(
                *conditions,
                ExpenseCategory.name == l3,
                ExpenseCategory.level == 3,
                ExpenseCategory.parent_id == cat_l2.id,
            )
        )
    ).scalars().first()
    if cat_l3 is None:
        raise ExpenseConflict(f"三级分类 '{l3}' 不属于二级分类 '{l2}'")
    # 官方概念：逐级校验而不是只查名字；当前实现：同名分类挂在不同父节点时不会串链


async def create_expense(
    session: AsyncSession,
    payload: ExpenseCreate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> Expense:
    """创建支出：先校验分类链，再插入。"""
    await _validate_category_chain(
        session, payload.category_l1, payload.category_l2, payload.category_l3, user_id
    )
    expense = Expense(
        user_id=user_id,
        amount=Decimal(str(payload.amount)),
        category_l1=payload.category_l1,
        category_l2=payload.category_l2,
        category_l3=payload.category_l3,
        note=payload.note,
        expense_date=payload.expense_date,
    )
    # 官方概念：ORM 对象即待插入行；当前实现：金额用 Decimal(str(...)) 而不是 Decimal(float) 避免二进制误差
    session.add(expense)
    await session.flush()
    await session.refresh(expense)
    return expense
    # 官方概念：flush 拿主键、refresh 拿服务端默认时间戳；当前实现：transaction 由 get_db 统一提交


async def list_expenses(
    session: AsyncSession,
    page: int = 1,
    page_size: int = 20,
    user_id: int = PLACEHOLDER_USER_ID,
    start_date: str | None = None,
    end_date: str | None = None,
    category_l1: str | None = None,
    category_l2: str | None = None,
    category_l3: str | None = None,
) -> tuple[list[Expense], int]:
    """分页查询支出：日期区间与三级分类路径筛选。"""
    conditions = [Expense.user_id == user_id]
    # 官方概念：条件列表供 count 与 select 共用，避免两处口径不一致
    start = _parse_date(start_date)
    end = _parse_date(end_date)
    if start is not None:
        conditions.append(Expense.expense_date >= datetime.combine(start, time.min))
    if end is not None:
        conditions.append(Expense.expense_date <= datetime.combine(end, time.max))
    # 官方概念：time.max 是当天 23:59:59.999999；当前实现：expense_date 含时分，不能用次日起点的 < 与 fuel 混用
    if category_l1:
        conditions.append(Expense.category_l1 == category_l1)
    if category_l2:
        conditions.append(Expense.category_l2 == category_l2)
    if category_l3:
        conditions.append(Expense.category_l3 == category_l3)
    # 官方概念：值走参数绑定而非字符串拼接；当前实现：知识点 8——分类名来自用户输入也不会注入 SQL

    total = int(
        (
            await session.execute(
                select(func.count()).select_from(Expense).where(*conditions)
            )
        ).scalar_one()
    )
    rows = (
        await session.execute(
            select(Expense)
            .where(*conditions)
            .order_by(desc(Expense.expense_date), desc(Expense.id))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return list(rows), total
    # 官方概念：desc(id) 作为同时间的稳定排序；当前实现：前端按日分组展示，顺序稳定很重要


async def update_expense(
    session: AsyncSession,
    expense_id: int,
    payload: ExpenseUpdate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> Expense:
    """修改支出：改分类时重新校验路径。"""
    expense = await session.get(Expense, expense_id)
    if expense is None or expense.user_id != user_id:
        raise ExpenseNotFound(f"支出记录不存在 (id={expense_id})")
    # 官方概念：主键查询 + 归属校验；当前实现：防止跨用户修改

    data = payload.model_dump(exclude_unset=True)
    if not data:
        return expense
    # 官方概念：exclude_unset 区分"未传"与"显式传 None"；当前实现：空更新直接返回

    if any(key.startswith("category_") for key in data):
        await _validate_category_chain(
            session,
            data.get("category_l1", expense.category_l1),
            data.get("category_l2", expense.category_l2),
            data.get("category_l3", expense.category_l3),
            user_id,
        )
    # 官方概念：any() 检查是否有任一分类字段被更新；当前实现：只要改了分类路径就整链重校验

    for field, value in data.items():
        if field == "amount" and value is not None:
            value = Decimal(str(value))
        setattr(expense, field, value)
    # 官方概念：setattr 动态赋值；当前实现：amount 需要 float→Decimal 转换，其余字段直接用

    await session.flush()
    await session.refresh(expense)
    return expense


async def delete_expense(
    session: AsyncSession,
    expense_id: int,
    user_id: int = PLACEHOLDER_USER_ID,
) -> None:
    """删除支出记录。"""
    expense = await session.get(Expense, expense_id)
    if expense is None or expense.user_id != user_id:
        raise ExpenseNotFound(f"支出记录不存在 (id={expense_id})")
    await session.delete(expense)
    # 官方概念：delete 标记删除，flush/commit 时真正发出 DELETE；当前实现：无级联副作用
