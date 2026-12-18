import type {
  Cycle,
  CyclePayload,
  CycleUpdatePayload,
  GridResponse,
  SellPayload,
  Stats,
} from './types'

const BASE = import.meta.env.VITE_API_BASE_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (!res.ok) {
    let message = `请求失败（${res.status}）`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') {
        message = data.detail
      } else if (Array.isArray(data?.detail)) {
        message = data.detail
          .map((item: { msg?: string }) => item.msg ?? JSON.stringify(item))
          .join('；')
      }
    } catch {
      // 响应体不是 JSON 时保留默认错误文案
    }
    throw new Error(message)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  grid: () => request<GridResponse>('/grid'),
  stats: () => request<Stats>('/stats'),
  cycles: () => request<Cycle[]>('/cycles'),
  createCycle: (payload: CyclePayload) =>
    request<Cycle>('/cycles', { method: 'POST', body: JSON.stringify(payload) }),
  sellCycle: (id: number, payload: SellPayload) =>
    request<Cycle>(`/cycles/${id}/sell`, { method: 'POST', body: JSON.stringify(payload) }),
  updateCycle: (id: number, payload: CycleUpdatePayload) =>
    request<Cycle>(`/cycles/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCycle: (id: number) => request<void>(`/cycles/${id}`, { method: 'DELETE' }),
}
