/** fuel 领域 MSW handlers — 拦截 /api/v1 下 fuel 相关请求，内存态可增删改，统计从 records 实时算 */
import { http, HttpResponse, delay } from 'msw'
import type {
  FuelRecord,
  Vehicle,
  CreateRecordPayload,
  UpdateRecordPayload,
  CreateVehiclePayload,
  TimelineItem,
  MonthlyItem,
} from '@fuel/types'
import { mockVehicles, mockRecords } from '../fixtures/fuel'

// 可变副本（mock 环境下增删改生效）
let records = [...mockRecords]
let vehicles = [...mockVehicles]
let nextId = Math.max(...records.map((r) => r.id)) + 1

const base = '*/api/v1'

// ---- 统计计算：从内存 records 按车辆 + 日期过滤后聚合 ----
function filterRecords(url: URL): FuelRecord[] {
  const vehicleId = url.searchParams.get('vehicle_id')
  const start = url.searchParams.get('start_date')
  const end = url.searchParams.get('end_date')
  return records.filter((r) => {
    if (vehicleId && r.vehicle_id !== Number(vehicleId)) return false
    const day = r.record_date.slice(0, 10)
    if (start && day < start) return false
    if (end && day > end) return false
    return true
  })
}

function avgConsumption(list: FuelRecord[]): number | null {
  const values = list.map((r) => r.fuel_consumption).filter((v): v is number => v != null)
  if (values.length === 0) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

function periodOf(dateStr: string, groupBy: string): string {
  const day = dateStr.slice(0, 10)
  if (groupBy === 'day') return day
  if (groupBy === 'month') return day.slice(0, 7)
  // week：以周一为一周起点，用起始日期做 period（页面侧按同样规则补缺）
  const d = new Date(`${day}T00:00:00`)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fuelHandlers = [
  // ---- 车辆 ----
  http.get(`${base}/vehicles/`, async () => {
    await delay(200)
    return HttpResponse.json(vehicles)
  }),
  http.post(`${base}/vehicles/`, async ({ request }) => {
    const body = (await request.json()) as CreateVehiclePayload
    const vehicle: Vehicle = {
      id: Math.max(0, ...vehicles.map((v) => v.id)) + 1,
      user_id: 1,
      name: body.name,
      plate: body.plate ?? null,
      initial_mileage: body.initial_mileage,
      is_active: true,
      created_at: new Date().toISOString(),
    }
    vehicles = [...vehicles, vehicle]
    return HttpResponse.json(vehicle, { status: 201 })
  }),

  // ---- 记录 ----
  http.get(`${base}/records/`, async ({ request }) => {
    await delay(200)
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)
    const vehicleId = url.searchParams.get('vehicle_id')
    const startDate = url.searchParams.get('start_date')
    const endDate = url.searchParams.get('end_date')
    const note = url.searchParams.get('note')

    let list = [...records]
    if (vehicleId) list = list.filter((r) => r.vehicle_id === Number(vehicleId))
    if (startDate) list = list.filter((r) => r.record_date.slice(0, 10) >= startDate)
    if (endDate) list = list.filter((r) => r.record_date.slice(0, 10) <= endDate)
    if (note) list = list.filter((r) => r.note.includes(note))

    const start = (page - 1) * pageSize
    return HttpResponse.json({
      total: list.length,
      page,
      page_size: pageSize,
      records: list.slice(start, start + pageSize),
    })
  }),
  http.post(`${base}/records/`, async ({ request }) => {
    const body = (await request.json()) as CreateRecordPayload
    const record: FuelRecord = {
      id: nextId++,
      user_id: 1,
      vehicle_id: body.vehicle_id,
      mileage: body.mileage,
      fuel_volume: body.fuel_volume,
      fuel_cost: body.fuel_cost,
      unit_price: body.fuel_cost / body.fuel_volume,
      is_full_tank: body.is_full_tank ?? true,
      is_baseline: false,
      fuel_consumption: null,
      note: body.note ?? '',
      record_date: body.record_date ?? new Date().toISOString(),
      created_at: new Date().toISOString(),
    }
    records = [record, ...records]
    return HttpResponse.json(record, { status: 201 })
  }),
  http.put(`${base}/records/:id`, async ({ request, params }) => {
    const id = Number(params.id)
    const body = (await request.json()) as UpdateRecordPayload
    let updated: FuelRecord | undefined
    records = records.map((r) => {
      if (r.id !== id) return r
      // 金额/油量变动时重算派生单价，避免油价显示旧值（与 POST 口径一致）
      const cost = body.fuel_cost ?? r.fuel_cost
      const volume = body.fuel_volume ?? r.fuel_volume
      updated = {
        ...r, ...body,
        unit_price: volume > 0 ? cost / volume : null,
      }
      return updated
    })
    return updated ? HttpResponse.json(updated) : new HttpResponse(null, { status: 404 })
  }),
  http.delete(`${base}/records/:id`, ({ params }) => {
    const id = Number(params.id)
    records = records.filter((r) => r.id !== id)
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- 统计：从 records 实时聚合 ----
  http.get(`${base}/stats/summary`, async ({ request }) => {
    await delay(200)
    const list = filterRecords(new URL(request.url))
    const volume = list.reduce((s, r) => s + r.fuel_volume, 0)
    const cost = list.reduce((s, r) => s + r.fuel_cost, 0)
    const mileages = list.map((r) => r.mileage)
    return HttpResponse.json({
      record_count: list.length,
      total_mileage: mileages.length > 0 ? Math.max(...mileages) - Math.min(...mileages) : 0,
      total_fuel_volume: volume,
      total_fuel_cost: cost,
      avg_consumption: avgConsumption(list),
      avg_unit_price: volume > 0 ? cost / volume : null,
    })
  }),
  http.get(`${base}/stats/timeline`, async ({ request }) => {
    await delay(200)
    const url = new URL(request.url)
    const groupBy = url.searchParams.get('group_by') ?? 'month'
    const list = filterRecords(url)
    const buckets = new Map<string, FuelRecord[]>()
    for (const r of list) {
      const p = periodOf(r.record_date, groupBy)
      buckets.set(p, [...(buckets.get(p) ?? []), r])
    }
    const items: TimelineItem[] = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, group]) => ({
        period,
        count: group.length,
        total_volume: group.reduce((s, r) => s + r.fuel_volume, 0),
        total_cost: group.reduce((s, r) => s + r.fuel_cost, 0),
        avg_consumption: avgConsumption(group),
      }))
    return HttpResponse.json({ items })
  }),
  http.get(`${base}/stats/monthly`, async ({ request }) => {
    await delay(200)
    const list = filterRecords(new URL(request.url))
    const buckets = new Map<string, FuelRecord[]>()
    for (const r of list) {
      const p = r.record_date.slice(0, 7)
      buckets.set(p, [...(buckets.get(p) ?? []), r])
    }
    const months: MonthlyItem[] = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, group]) => ({
        period,
        count: group.length,
        total_volume: group.reduce((s, r) => s + r.fuel_volume, 0),
        total_cost: group.reduce((s, r) => s + r.fuel_cost, 0),
        avg_consumption: avgConsumption(group),
      }))
    return HttpResponse.json({ months })
  }),
]
