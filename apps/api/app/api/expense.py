"""记账域路由：10 个接口，业务逻辑全部委托 domain_expense。"""

from datetime import date  # 官方概念：标准库日期类型；当前实现：把 query 字符串解析成 date 再交给统计服务

from fastapi import APIRouter, Depends, Query, Response  # 官方概念：路由、依赖、查询参数与空响应工具；当前实现：契约路径全在 /api/v1 下
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由 get_db 注入

from app.core.deps import get_current_user, get_db  # 当前实现：数据库依赖 + JWT 鉴权依赖
from app.model import User  # 当前实现：当前用户 ORM 模型
from app.exception import BusinessException, ConflictException, NotFoundException  # 当前实现：批 4 异常树
from domain_expense.schema import (  # 当前实现：Pydantic 契约
    CategoryCreate,
    CategoryUpdate,
    ExpenseCategoryListOut,
    ExpenseCategoryOut,
    ExpenseCreate,
    ExpenseListOut,
    ExpenseOut,
    ExpenseStatsOut,
    ExpenseUpdate,
    MultiSummaryOut,
)
from domain_expense.service import (  # 当前实现：领域服务
    ExpenseDomainError,
    ExpenseNotFound,
    create_category,
    create_expense,
    delete_category,
    delete_expense,
    get_multi_summary,
    get_stats,
    list_categories,
    list_expenses,
    update_category,
    update_expense,
)

router = APIRouter(prefix="/api/v1", tags=["记账"])
# 官方概念：前缀统一；当前实现：前端 baseURL 已含 /api/v1，此处路径写 /expenses/*


def _translate_error(exc: ExpenseDomainError) -> BusinessException:
    """领域异常 → api 业务异常。"""
    # 官方概念：边界适配函数；当前实现：NotFound→404，冲突→400，与批 4 ERROR_MAP 对齐
    if isinstance(exc, ExpenseNotFound):
        return NotFoundException(str(exc))
    return ConflictException(str(exc))


@router.get("/expenses/", response_model=ExpenseListOut)
async def api_list_expenses(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    start_date: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    category_l1: str | None = None,
    category_l2: str | None = None,
    category_l3: str | None = None,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseListOut:
    """支出分页列表。"""
    # 官方概念：pattern 正则白名单校验日期格式；当前实现：前端筛选参数名逐字对应
    items, total = await list_expenses(
        session,
        user_id=current_user.id,
        page=page,
        page_size=page_size,
        start_date=start_date,
        end_date=end_date,
        category_l1=category_l1,
        category_l2=category_l2,
        category_l3=category_l3,
    )
    return ExpenseListOut(
        items=[ExpenseOut.from_orm_model(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/expenses/", response_model=ExpenseOut, status_code=201)
async def api_create_expense(
    payload: ExpenseCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseOut:
    """创建支出：201。"""
    try:
        expense = await create_expense(session, payload, user_id=current_user.id)

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return ExpenseOut.from_orm_model(expense)


@router.put("/expenses/{expense_id}", response_model=ExpenseOut)
async def api_update_expense(
    expense_id: int,
    payload: ExpenseUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseOut:
    """修改支出。"""
    try:
        expense = await update_expense(session, expense_id, payload, user_id=current_user.id)

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return ExpenseOut.from_orm_model(expense)


@router.delete("/expenses/{expense_id}", status_code=204)
async def api_delete_expense(
    expense_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """删除支出：204 空响应。"""
    try:
        await delete_expense(session, expense_id, user_id=current_user.id)

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return Response(status_code=204)


@router.get("/expenses/multi_summary", response_model=MultiSummaryOut)
async def api_multi_summary(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MultiSummaryOut:
    """六卡汇总：一次查询返回六个周期金额。"""
    return await get_multi_summary(session, user_id=current_user.id)



@router.get("/expenses/categories", response_model=ExpenseCategoryListOut)
async def api_list_categories(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseCategoryListOut:
    """分类树：包一层 categories。"""
    return ExpenseCategoryListOut(
        categories=await list_categories(session, user_id=current_user.id)
    )



@router.post("/expenses/categories", response_model=ExpenseCategoryOut, status_code=201)
async def api_create_category(
    payload: CategoryCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseCategoryOut:
    """创建分类：三级上限由服务端校验。"""
    try:
        category = await create_category(session, payload, user_id=current_user.id)

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return ExpenseCategoryOut(
        id=category.id,
        name=category.name,
        level=category.level,
        sort_order=category.sort_order,
        children=[],
    )


@router.put("/expenses/categories/{category_id}", response_model=ExpenseCategoryOut)
async def api_update_category(
    category_id: int,
    payload: CategoryUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseCategoryOut:
    """修改分类名称或排序。"""
    try:
        category = await update_category(
            session, category_id, payload, user_id=current_user.id
        )

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return ExpenseCategoryOut(
        id=category.id,
        name=category.name,
        level=category.level,
        sort_order=category.sort_order,
        children=[],
    )


@router.delete("/expenses/categories/{category_id}", status_code=204)
async def api_delete_category(
    category_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """删除分类：有子节点返回 400。"""
    try:
        await delete_category(session, category_id, user_id=current_user.id)

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
    return Response(status_code=204)


@router.get("/expenses/stats", response_model=ExpenseStatsOut)
async def api_expense_stats(
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    group_by: str = Query("none", pattern="^(none|day|week|month)$"),
    category_l1: str | None = None,
    category_l2: str | None = None,
    category_l3: str | None = None,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseStatsOut:
    """统计：group_by 正则白名单，日期必填。"""
    # 官方概念：必填参数用 ...；当前实现：前端统计页一定传 start_date/end_date
    try:
        return await get_stats(
            session,
            date.fromisoformat(start_date),
            date.fromisoformat(end_date),
            group_by,
            category_l1,
            category_l2,
            category_l3,
            user_id=current_user.id,
        )

    except ExpenseDomainError as exc:
        raise _translate_error(exc) from exc
