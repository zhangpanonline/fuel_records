"""分类树业务逻辑：三级上限、递归树构建与安全删除。"""

from sqlalchemy import func, select  # 官方概念：select 构造查询、func.count 做聚合；当前实现：查分类与统计子节点数
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话；当前实现：由依赖注入

from domain_expense.constants import MAX_CATEGORY_LEVEL, PLACEHOLDER_USER_ID  # 当前实现：三级上限与临时用户 1
from domain_expense.model import ExpenseCategory  # 当前实现：自引用分类表
from domain_expense.schema import CategoryCreate, CategoryUpdate, ExpenseCategoryOut  # 当前实现：入参与递归树出参
from domain_expense.service.errors import ExpenseConflict, ExpenseNotFound  # 当前实现：领域异常


def _build_tree(categories: list[ExpenseCategory]) -> list[ExpenseCategoryOut]:
    """把扁平分类列表按 parent_id 组装成递归树。"""
    # 官方概念：递归算法把扁平结构转为树；当前实现：一次性查全表后在内存组装，避免每个节点查一次数据库（N+1）
    nodes: dict[int, ExpenseCategoryOut] = {
        category.id: ExpenseCategoryOut(
            id=category.id,
            name=category.name,
            level=category.level,
            sort_order=category.sort_order,
            children=[],
        )
        for category in categories
    }
    roots: list[ExpenseCategoryOut] = []
    for category in categories:
        node = nodes[category.id]
        if category.parent_id is None:
            roots.append(node)
        else:
            parent = nodes.get(category.parent_id)
            if parent is not None:
                parent.children.append(node)
            else:
                roots.append(node)
    # 官方概念：dict 按 id 建索引，O(n) 组树；当前实现：父节点缺失时降级为根，防止脏数据导致节点丢失
    return sorted(roots, key=lambda node: (node.sort_order, node.id))
    # 官方概念：sorted 的 key 返回元组，先按 sort_order 后按 id；当前实现：v1 快照 sort_order 全 0，等价于按 id 升序


async def list_categories(
    session: AsyncSession,
    user_id: int = PLACEHOLDER_USER_ID,
) -> list[ExpenseCategoryOut]:
    """获取当前用户的完整分类树。"""
    result = await session.execute(
        select(ExpenseCategory)
        .where(ExpenseCategory.user_id == user_id)
        .order_by(ExpenseCategory.sort_order, ExpenseCategory.id)
    )
    return _build_tree(list(result.scalars().all()))


async def create_category(
    session: AsyncSession,
    payload: CategoryCreate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> ExpenseCategory:
    """创建分类：level 由父节点推导，最多三级。"""
    # 官方概念：服务端推导层级而不信任客户端；当前实现：防止绕过前端 hide 三级「+」按钮直调接口
    parent = None
    if payload.parent_id is not None:
        parent = await session.get(ExpenseCategory, payload.parent_id)
        if parent is None or parent.user_id != user_id:
            raise ExpenseNotFound(f"父分类不存在 (id={payload.parent_id})")
        if parent.level >= MAX_CATEGORY_LEVEL:
            raise ExpenseConflict("分类最多 3 级，不能再添加子分类")
        # 官方概念：显式业务规则校验；当前实现：契约规定的 400 文案，前端会直接展示

    level = 1 if parent is None else parent.level + 1
    category = ExpenseCategory(
        user_id=user_id,
        parent_id=payload.parent_id,
        name=payload.name,
        level=level,
        sort_order=payload.sort_order,
    )
    session.add(category)
    await session.flush()
    await session.refresh(category)
    return category


async def update_category(
    session: AsyncSession,
    category_id: int,
    payload: CategoryUpdate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> ExpenseCategory:
    """修改分类：只允许改名称与排序。"""
    category = await session.get(ExpenseCategory, category_id)
    if category is None or category.user_id != user_id:
        raise ExpenseNotFound(f"分类不存在 (id={category_id})")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(category, field, value)
    await session.flush()
    await session.refresh(category)
    return category
    # 官方概念：局部更新；当前实现：不接收 level/parent_id，树结构只能靠创建/删除改变


async def delete_category(
    session: AsyncSession,
    category_id: int,
    user_id: int = PLACEHOLDER_USER_ID,
) -> None:
    """删除分类：有子节点时拒绝。"""
    category = await session.get(ExpenseCategory, category_id)
    if category is None or category.user_id != user_id:
        raise ExpenseNotFound(f"分类不存在 (id={category_id})")
    child_count = int(
        (
            await session.execute(
                select(func.count())
                .select_from(ExpenseCategory)
                .where(ExpenseCategory.parent_id == category_id)
            )
        ).scalar_one()
    )
    if child_count > 0:
        raise ExpenseConflict("请先删除子分类")
    # 官方概念：删除前检查依赖；当前实现：契约规定的 400 文案，避免孤儿节点
    await session.delete(category)
