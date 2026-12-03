"""加油记录业务逻辑：CRUD、派生字段与级联油耗重算。"""

from datetime import date, datetime, timedelta  # 官方概念：date/datetime/timedelta 是标准库日期时间类型；当前实现：解析前端 YYYY-MM-DD 并对结束日期加一天
from decimal import Decimal  # 官方概念：Decimal 是精确十进制数；当前实现：金额/油量/油耗计算都用它，避免浮点误差

from sqlalchemy import desc, func, select  # 官方概念：select 构造 SELECT、desc 倒序、func 聚合函数；当前实现：SQLAlchemy 2.0 风格查询
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话，IO 都要 await；当前实现：由 FastAPI 依赖注入

from domain_fuel.constants import PLACEHOLDER_USER_ID  # 当前实现：认证前统一归属用户 1
from domain_fuel.model import FuelRecord, Vehicle  # 当前实现：两张表的 ORM 模型
from domain_fuel.schema.record import FuelRecordCreate, FuelRecordUpdate  # 当前实现：已校验的入参模型
from domain_fuel.service.errors import FuelConflict, FuelNotFound  # 当前实现：领域异常，交给 api 层翻译


def _parse_date(value: str | None) -> date | None:
    """把 'YYYY-MM-DD'（或 ISO 日期时间前缀）解析成 date；无效值返回 None。"""
    # 官方概念：函数把外部字符串转换成内部强类型，是边界校验的常见手法
    # 当前实现：前端可能传 '2026-12-01' 或 '2026-12-01T10:00'，取前 10 位即可兼容；非法输入静默忽略，不让它变成 500
    if not value or len(value) < 10:
        return None
    try:
        return datetime.strptime(value[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _unit_price(cost: Decimal, volume: Decimal) -> Decimal | None:
    """单价 = 金额 / 油量，保留 2 位小数；油量为 0 时返回 None。"""
    # 官方概念：quantize 用 Decimal 上下文做四舍五入；当前实现：contract 要求 volume<=0 时 unit_price 为 null
    if volume <= 0:
        return None
    return (cost / volume).quantize(Decimal("0.01"))


def _consumption(volume: Decimal, mileage: Decimal, reference: Decimal) -> Decimal | None:
    """百公里油耗 = 油量 / 里程差 × 100；只有加满且里程增加才算。"""
    # 官方概念：纯函数无副作用，便于单测；当前实现：ADR-001——参考里程取上次"加满"记录，没有则回退初始里程
    if mileage <= reference:
        return None
    return (volume / (mileage - reference) * 100).quantize(Decimal("0.01"))


async def create_record(
    session: AsyncSession,
    payload: FuelRecordCreate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> FuelRecord:
    """创建加油记录：校验归属与里程，计算单价和油耗，首条标记为基线。"""
    # 官方概念：async 函数返回协程；当前实现：service 不 commit，由 get_db 在请求结束统一提交
    vehicle = await session.get(Vehicle, payload.vehicle_id)
    if vehicle is None or vehicle.user_id != user_id:
        raise FuelNotFound(f"车辆不存在 (id={payload.vehicle_id})")
    # 官方概念：session.get 按主键查；当前实现：顺带校验归属，防止给别人的车加油

    last = (
        await session.execute(
            select(FuelRecord)
            .where(FuelRecord.user_id == user_id, FuelRecord.vehicle_id == payload.vehicle_id)
            .order_by(desc(FuelRecord.record_date))
        )
    ).scalars().first()
    # 官方概念：scalars().first() 取首行或 None；当前实现：按记录时间倒序找上一条，用于基线与里程校验

    is_baseline = last is None
    if last is not None and payload.mileage <= last.mileage:
        raise FuelConflict(
            f"里程数 ({payload.mileage} km) 不能低于上一条记录 ({last.mileage} km)"
        )
    if last is None and payload.mileage < vehicle.initial_mileage:
        raise FuelConflict(
            f"里程数 ({payload.mileage} km) 不能低于车辆初始里程 ({vehicle.initial_mileage} km)"
        )
    # 官方概念：raises 让非法业务数据不落库；当前实现：沿用 v1 的里程单调递增规则

    last_full = (
        await session.execute(
            select(FuelRecord)
            .where(
                FuelRecord.user_id == user_id,
                FuelRecord.vehicle_id == payload.vehicle_id,
                FuelRecord.is_full_tank.is_(True),
            )
            .order_by(desc(FuelRecord.record_date))
        )
    ).scalars().first()
    # 官方概念：is_(True) 生成 SQL IS TRUE；当前实现：油耗参考里程只取加满记录（ADR-001）

    reference = last_full.mileage if last_full is not None else vehicle.initial_mileage
    record = FuelRecord(
        user_id=user_id,
        vehicle_id=payload.vehicle_id,
        mileage=payload.mileage,
        fuel_volume=payload.fuel_volume,
        fuel_cost=payload.fuel_cost,
        unit_price=_unit_price(payload.fuel_cost, payload.fuel_volume),
        is_full_tank=payload.is_full_tank,
        is_baseline=is_baseline,
        fuel_consumption=(
            _consumption(payload.fuel_volume, payload.mileage, reference)
            if payload.is_full_tank
            else None
        ),
        note=payload.note,
    )
    # 官方概念：ORM 对象就是待插入行的 Python 表示；当前实现：派生字段都由服务端算，前端不参与

    if payload.record_date is not None:
        record.record_date = payload.record_date
    # 官方概念：不赋值时由数据库 server_default=now() 填；当前实现：避免 Python 时钟与数据库时钟不一致

    session.add(record)
    await session.flush()
    await session.refresh(record)
    return record
    # 官方概念：flush 拿到自增 id，refresh 拿到服务端默认值；当前实现：出参字段才能完整


async def list_records(
    session: AsyncSession,
    page: int = 1,
    page_size: int = 20,
    user_id: int = PLACEHOLDER_USER_ID,
    vehicle_id: int | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    is_full_tank: bool | None = None,
    note: str | None = None,
) -> tuple[list[FuelRecord], int]:
    """分页查询加油记录：支持车辆/日期/加满/备注筛选，按记录时间倒序。"""
    # 官方概念：返回 tuple[列表, 总数]；当前实现：总数用于前端分页控件
    conditions = [FuelRecord.user_id == user_id]
    # 官方概念：列表收集 SQL 条件，后面 count 与 select 共用，避免筛选口径不一致
    # 当前实现：user_id 必带，防止跨用户读到别人数据

    if vehicle_id is not None:
        conditions.append(FuelRecord.vehicle_id == vehicle_id)
    start = _parse_date(start_date)
    end = _parse_date(end_date)
    if start is not None:
        conditions.append(FuelRecord.record_date >= datetime.combine(start, datetime.min.time()))
    if end is not None:
        conditions.append(FuelRecord.record_date < datetime.combine(end + timedelta(days=1), datetime.min.time()))
    # 官方概念：datetime.combine 把 date 与 00:00 时间拼成 datetime；当前实现：结束日期取次日起点，保证含当天全天
    if is_full_tank is not None:
        conditions.append(FuelRecord.is_full_tank == is_full_tank)
    if note and note.strip():
        conditions.append(FuelRecord.note.contains(note.strip()))
    # 官方概念：contains() 生成 LIKE '%x%'，参数由 SQLAlchemy 绑定而非拼接；当前实现：知识点 8——值永远走绑定，杜绝 SQL 注入

    total = int(
        (
            await session.execute(
                select(func.count()).select_from(FuelRecord).where(*conditions)
            )
        ).scalar_one()
    )
    # 官方概念：func.count() 生成 COUNT(*)，scalar_one 取单个标量；当前实现：先算总数再分页

    rows = (
        await session.execute(
            select(FuelRecord)
            .where(*conditions)
            .order_by(desc(FuelRecord.record_date))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return list(rows), total
    # 官方概念：offset/limit 对应 SQL 分页；当前实现：page 从 1 开始，与前端契约一致


async def recalculate_consumption(
    session: AsyncSession,
    from_record_date: datetime,
    user_id: int = PLACEHOLDER_USER_ID,
    vehicle_id: int | None = None,
) -> None:
    """从指定时间起级联重算该用户所有车辆的基线标记与油耗。"""
    # 官方概念：级联更新批量写同一张表；当前实现：删除/修改/改时间都会调用，保证派生字段与明细一致
    conditions_before = [
        FuelRecord.user_id == user_id,
        FuelRecord.record_date < from_record_date,
    ]
    conditions_after = [
        FuelRecord.user_id == user_id,
        FuelRecord.record_date >= from_record_date,
    ]
    if vehicle_id is not None:
        conditions_before.append(FuelRecord.vehicle_id == vehicle_id)
        conditions_after.append(FuelRecord.vehicle_id == vehicle_id)
    # 官方概念：同一组条件复用在"起点之前"与"起点之后"两个查询；当前实现：可缩小到单车，减少无谓扫描

    before_rows = (
        await session.execute(
            select(FuelRecord).where(*conditions_before).order_by(FuelRecord.record_date)
        )
    ).scalars().all()
    previous_by_vehicle: dict[int, FuelRecord] = {}
    last_full_by_vehicle: dict[int, FuelRecord] = {}
    for row in before_rows:
        previous_by_vehicle[row.vehicle_id] = row
        if row.is_full_tank:
            last_full_by_vehicle[row.vehicle_id] = row
    # 官方概念：按车辆分别维护"上一条记录"与"上一条加满记录"两个游标；当前实现：避免多车重算时前车游标污染后车结果

    vehicle_ids = set(
        (
            await session.execute(
                select(FuelRecord.vehicle_id)
                .where(*conditions_after)
                .distinct()
            )
        ).scalars().all()
    )
    # 官方概念：distinct() 去重；当前实现：拿到需要重算的车辆集合，逐辆取 initial_mileage 做回退参考
    vehicles = {
        v.id: v
        for v in (
            await session.execute(select(Vehicle).where(Vehicle.id.in_(vehicle_ids)))
        ).scalars().all()
    }
    # 官方概念：字典推导把查询结果按 id 索引；当前实现：避免循环里逐条查库（N+1）

    rows = (
        await session.execute(
            select(FuelRecord).where(*conditions_after).order_by(FuelRecord.record_date)
        )
    ).scalars().all()
    # 官方概念：按时间升序处理，保证 previous 链正确；当前实现：知识点 17 会对比这里逐条改与批量 UPDATE 的成本

    for row in rows:
        vehicle = vehicles.get(row.vehicle_id)
        if vehicle is None:
            raise FuelNotFound(f"车辆不存在 (id={row.vehicle_id})")
        previous = previous_by_vehicle.get(row.vehicle_id)
        last_full = last_full_by_vehicle.get(row.vehicle_id)
        if previous is None:
            row.is_baseline = True
            if row.mileage < vehicle.initial_mileage:
                raise FuelConflict(f"里程数 ({row.mileage} km) 不能低于车辆初始里程")
        else:
            row.is_baseline = False
            if row.mileage <= previous.mileage:
                raise FuelConflict(f"里程数 ({row.mileage} km) 不能低于上一条记录")
        # 官方概念：逐条改 ORM 属性，flush 时生成 UPDATE；当前实现：重算基线标记并校验里程单调

        reference = last_full.mileage if last_full is not None else vehicle.initial_mileage
        row.fuel_consumption = (
            _consumption(row.fuel_volume, row.mileage, reference) if row.is_full_tank else None
        )
        previous_by_vehicle[row.vehicle_id] = row
        if row.is_full_tank:
            last_full_by_vehicle[row.vehicle_id] = row
        # 官方概念：循环内更新游标字典；当前实现：加满记录刷新参考里程，未加满记录沿用旧参考


async def update_record(
    session: AsyncSession,
    record_id: int,
    payload: FuelRecordUpdate,
    user_id: int = PLACEHOLDER_USER_ID,
) -> FuelRecord:
    """修改加油记录：重算单价，并从更早时间点级联重算油耗。"""
    record = await session.get(FuelRecord, record_id)
    if record is None or record.user_id != user_id:
        raise FuelNotFound(f"记录不存在 (id={record_id})")
    # 官方概念：主键查询 + 归属校验；当前实现：防止跨用户改他人记录

    data = payload.model_dump(exclude_unset=True)
    if not data:
        return record
    # 官方概念：exclude_unset 只取调用方显式传的字段，区分"未传"与"传 None"；当前实现：空更新直接返回

    old_date = record.record_date
    for field, value in data.items():
        setattr(record, field, value)
    # 官方概念：setattr 动态设置属性；当前实现：Pydantic 字段名与 ORM 列名一一对应

    if "fuel_volume" in data or "fuel_cost" in data:
        record.unit_price = _unit_price(record.fuel_cost, record.fuel_volume)
    # 官方概念：派生字段必须跟随源字段更新；当前实现：契约明确要求 PUT 后油价显示新值

    await session.flush()
    await recalculate_consumption(
        session,
        min(old_date, record.record_date),
        user_id=user_id,
        vehicle_id=record.vehicle_id,
    )
    await session.refresh(record)
    return record
    # 官方概念：min 取更早时间作为重算起点；当前实现：改早了要把原来漏算的后继记录一起重算


async def delete_record(
    session: AsyncSession,
    record_id: int,
    user_id: int = PLACEHOLDER_USER_ID,
) -> None:
    """删除加油记录并级联重算后继记录。"""
    record = await session.get(FuelRecord, record_id)
    if record is None or record.user_id != user_id:
        raise FuelNotFound(f"记录不存在 (id={record_id})")
    # 官方概念：删除前先确认对象存在；当前实现：归属校验防越权删除

    record_date = record.record_date
    vehicle_id = record.vehicle_id
    await session.delete(record)
    await session.flush()
    # 官方概念：flush 让删除立即进入数据库会话，后续查询不再看到该行
    # 当前实现：先删再重算，避免把待删记录算进参考里程
    await recalculate_consumption(
        session, record_date, user_id=user_id, vehicle_id=vehicle_id
    )
