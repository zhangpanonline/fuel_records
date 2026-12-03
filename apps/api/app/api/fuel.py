"""油耗域路由：只做参数解析、领域异常翻译与响应裁剪，业务逻辑在 domain_fuel。"""

from fastapi import APIRouter, Depends, Query, Response  # 官方概念：APIRouter 分组注册路由、Depends 声明依赖、Query 定义查询参数、Response 构造特殊响应；当前实现：九个前端契约接口都在这里暴露
from sqlalchemy.ext.asyncio import AsyncSession  # 官方概念：异步会话类型；当前实现：由 get_db 注入

from app.core.deps import get_current_user, get_db  # 当前实现：数据库依赖 + JWT 鉴权依赖
from app.model import User  # 当前实现：当前用户 ORM 模型，数据隔离用 current_user.id
from app.exception import BusinessException, ConflictException, NotFoundException  # 当前实现：批 4 的业务异常树，handler 会转成裸 {detail}
from domain_fuel.schema import (  # 当前实现：Pydantic 入参/出参统一从域包导入
    FuelRecordCreate,
    FuelRecordListOut,
    FuelRecordOut,
    FuelRecordUpdate,
    MonthlyOut,
    SummaryOut,
    TimelineOut,
    VehicleCreate,
    VehicleOut,
)
from domain_fuel.service import (  # 当前实现：业务函数统一从域包导入，路由层不写业务
    FuelConflict,
    FuelDomainError,
    FuelNotFound,
    create_record,
    create_vehicle,
    delete_record,
    get_monthly,
    get_summary,
    get_timeline,
    list_records,
    list_vehicles,
    update_record,
)

router = APIRouter(prefix="/api/v1", tags=["油耗"])
# 官方概念：APIRouter 的 prefix 会拼到每个路由路径前；当前实现：前端 baseURL 已含 /api/v1，这里路径写 /vehicles/ 等


def _translate_error(exc: FuelDomainError) -> BusinessException:
    """把领域异常翻译成 api 层业务异常；保持领域层不依赖 FastAPI。"""
    # 官方概念：异常翻译是分层架构的常见边界适配；当前实现：NotFound→404，其余冲突→400，与批 4 的 ERROR_MAP 对齐
    if isinstance(exc, FuelNotFound):
        return NotFoundException(str(exc))
    return ConflictException(str(exc))
    # 官方概念：isinstance 按继承树匹配；当前实现：FuelConflict 与未知领域异常都按 400 处理，避免 500 暴露内部细节


@router.get("/vehicles/", response_model=list[VehicleOut])
async def api_list_vehicles(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[VehicleOut]:
    """车辆列表：裸数组。"""
    # 官方概念：response_model 会让 FastAPI 裁剪/校验响应并生成 OpenAPI schema；当前实现：契约要求裸数组，不能包 {vehicles: []}
    vehicles = await list_vehicles(session, user_id=current_user.id)

    return [VehicleOut.from_orm_model(vehicle) for vehicle in vehicles]


@router.post("/vehicles/", response_model=VehicleOut, status_code=201)
async def api_create_vehicle(
    payload: VehicleCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VehicleOut:
    """创建车辆：201。"""
    # 官方概念：status_code 指定成功响应码；当前实现：前端 mock 返回 201，契约建议统一 201
    try:
        vehicle = await create_vehicle(session, payload, user_id=current_user.id)

    except FuelDomainError as exc:
        raise _translate_error(exc) from exc
    # 官方概念：raise ... from ... 保留原始异常链，便于日志追溯；当前实现：领域异常不会以 500 漏出
    return VehicleOut.from_orm_model(vehicle)


@router.get("/records/", response_model=FuelRecordListOut)
async def api_list_records(
    page: int = Query(1, ge=1, description="页码，从 1 起"),
    page_size: int = Query(20, ge=1, le=100, description="每页条数"),
    vehicle_id: int | None = Query(None, description="按车辆筛选"),
    start_date: str | None = Query(None, description="起始日期 YYYY-MM-DD"),
    end_date: str | None = Query(None, description="结束日期 YYYY-MM-DD（含当天）"),
    is_full_tank: bool | None = Query(None, description="是否加满"),
    note: str | None = Query(None, description="备注关键字"),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FuelRecordListOut:
    """加油记录分页列表：按记录时间倒序并支持多条件筛选。"""
    # 官方概念：Query(ge/le) 做数值范围校验，失败由批 4 的 RequestValidationError handler 统一响应
    # 当前实现：筛选条件逐个转给领域服务，参数名与契约逐字一致
    records, total = await list_records(
        session,
        user_id=current_user.id,
        page=page,
        page_size=page_size,
        vehicle_id=vehicle_id,
        start_date=start_date,
        end_date=end_date,
        is_full_tank=is_full_tank,
        note=note,
    )
    return FuelRecordListOut(
        total=total,
        page=page,
        page_size=page_size,
        records=[FuelRecordOut.from_orm_model(record) for record in records],
    )


@router.post("/records/", response_model=FuelRecordOut, status_code=201)
async def api_create_record(
    payload: FuelRecordCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FuelRecordOut:
    """创建加油记录：201。"""
    try:
        record = await create_record(session, payload, user_id=current_user.id)

    except FuelDomainError as exc:
        raise _translate_error(exc) from exc
    return FuelRecordOut.from_orm_model(record)


@router.put("/records/{record_id}", response_model=FuelRecordOut)
async def api_update_record(
    record_id: int,
    payload: FuelRecordUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FuelRecordOut:
    """修改加油记录：重算油价与后继油耗。"""
    try:
        record = await update_record(session, record_id, payload, user_id=current_user.id)

    except FuelDomainError as exc:
        raise _translate_error(exc) from exc
    return FuelRecordOut.from_orm_model(record)


@router.delete("/records/{record_id}", status_code=204)
async def api_delete_record(
    record_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """删除加油记录：204 空响应。"""
    # 官方概念：204 表示成功但无响应体；当前实现：批 5 的信封中间件也显式放行 204，不会包 body
    try:
        await delete_record(session, record_id, user_id=current_user.id)

    except FuelDomainError as exc:
        raise _translate_error(exc) from exc
    return Response(status_code=204)


@router.get("/stats/summary", response_model=SummaryOut)
async def api_stats_summary(
    vehicle_id: int = Query(..., gt=0, description="车辆 id（必填）"),
    start_date: str | None = Query(None, description="起始日期 YYYY-MM-DD"),
    end_date: str | None = Query(None, description="结束日期 YYYY-MM-DD"),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SummaryOut:
    """汇总统计：契约要求 vehicle_id 必填，日期过滤必须真实生效。"""
    # 官方概念：Query(...) 省略号表示必填；当前实现：前端切时段会改 queryKey，后端必须按日期过滤
    return await get_summary(session, vehicle_id, start_date, end_date, user_id=current_user.id)



@router.get("/stats/timeline", response_model=TimelineOut)
async def api_stats_timeline(
    vehicle_id: int = Query(..., gt=0, description="车辆 id（必填）"),
    group_by: str = Query("month", pattern="^(day|week|month)$", description="分组粒度"),
    start_date: str | None = Query(None, description="起始日期 YYYY-MM-DD"),
    end_date: str | None = Query(None, description="结束日期 YYYY-MM-DD"),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TimelineOut:
    """时间线统计：group_by 用正则白名单，杜绝任意字符串进 SQL。"""
    # 官方概念：pattern 是 Pydantic 字符串正则约束；当前实现：知识点 8——分组标识符走白名单而非拼接
    try:
        return await get_timeline(
            session, vehicle_id, group_by, start_date, end_date, user_id=current_user.id
        )  # type: ignore[arg-type]

    except FuelDomainError as exc:
        raise _translate_error(exc) from exc


@router.get("/stats/monthly", response_model=MonthlyOut)
async def api_stats_monthly(
    vehicle_id: int = Query(..., gt=0, description="车辆 id（必填）"),
    start_date: str | None = Query(None, description="起始日期 YYYY-MM-DD"),
    end_date: str | None = Query(None, description="结束日期 YYYY-MM-DD"),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MonthlyOut:
    """月度统计：与 timeline 的 month 口径完全一致。"""
    return await get_monthly(session, vehicle_id, start_date, end_date, user_id=current_user.id)

