"""车辆业务逻辑：创建与列表查询（异步会话）。"""

from sqlalchemy import desc, select  # 官方概念：sqlalchemy 的 select 构造 SELECT 语句、desc 生成倒序表达式；当前实现：用 2.0 风格查询替代 v1 的 Query API
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：AsyncSession 是 SQLAlchemy 异步会话，IO 操作都要 await；当前实现：由 FastAPI 依赖注入

from domain_fuel.constants import PLACEHOLDER_USER_ID  # 当前实现：认证域之前统一归属用户 1
from domain_fuel.model import Vehicle  # 当前实现：ORM 模型，字段与表结构唯一来源
from domain_fuel.schema.vehicle import VehicleCreate  # 当前实现：Pydantic 入参模型，已校验长度/精度


async def create_vehicle(
    session: AsyncSession,
    payload: VehicleCreate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> Vehicle:
    """创建车辆；user_id 默认 1，批 9 后由 current_user 覆盖。"""
    # 官方概念：async def 定义协程，调用处必须 await；默认参数让服务端调用不必每次传占位 id
    # 当前实现：字段来自已校验的 Pydantic 模型，is_active 由数据库 server_default 填 true
    vehicle = Vehicle(
        user_id=user_id,
        name=payload.name,
        plate=payload.plate,
        initial_mileage=payload.initial_mileage,
    )
    session.add(vehicle)
    # 官方概念：add 把对象纳入会话的持久化上下文，此时还没发 SQL
    # 当前实现：事务由 app.core.database.get_db 统一提交/回滚，service 不自行 commit
    await session.flush()
    # 官方概念：flush 把待写操作发给数据库但不提交事务，目的是立刻拿到自增主键
    # 当前实现：不 flush 的话 vehicle.id 仍是 None，router 出参就缺 id
    await session.refresh(vehicle)
    # 官方概念：refresh 重新读取数据库行，填充 server_default 生成的值（created_at / is_active）
    # 当前实现：保证出参里的 created_at 与数据库真实值一致
    return vehicle


async def list_vehicles(
    session: AsyncSession,
    user_id: int = PLACEHOLDER_USER_ID,
) -> list[Vehicle]:
    """列出当前用户的车辆：活跃在前，创建时间倒序。"""
    # 官方概念：select(Model) 生成查询；where 拼接条件；order_by 排序；await session.execute 真正发 SQL
    # 当前实现：过滤 user_id 防跨用户数据泄露；排序与 v1 一致
    result = await session.execute(
        select(Vehicle)
        .where(Vehicle.user_id == user_id)
        .order_by(desc(Vehicle.is_active), desc(Vehicle.created_at))
    )
    return list(result.scalars().all())
    # 官方概念：scalars() 把结果行压成模型对象而非 Row 元组；all() 取全部
    # 当前实现：返回裸列表，前端 GET /vehicles/ 契约要求裸数组而非包一层
