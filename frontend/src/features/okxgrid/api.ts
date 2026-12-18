/** 网格套利领域 API — 走主应用共享 client（自动带 token / X-Database / 401 续期）。 */
import axios from 'axios'
import { createApiClient, getBaseUrl, getDbEnv, getToken } from '@/shared/api/client'
import type {
  Cycle,
  CyclePayload,
  CycleUpdatePayload,
  GridResponse,
  SellPayload,
  Stats,
  Ticker,
} from './types'

function client() {
  const token = getToken()
  return createApiClient({
    baseURL: `${getBaseUrl()}/api/v1`,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-Database': getDbEnv(),
    },
  })
}

/** 把 axios 错误里的后端 detail / 校验详情提取成可读文案。 */
export function getErrorMessage(err: unknown, fallback = '操作失败'): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail
    if (typeof detail === 'string' && detail) return detail
    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string }) => item?.msg ?? JSON.stringify(item))
        .join('；')
    }
    if (err.message) return err.message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export const api = {
  ticker: async () => (await client().get<Ticker>('/okx-grid/ticker')).data,
  grid: async () => (await client().get<GridResponse>('/okx-grid/grid')).data,
  stats: async () => (await client().get<Stats>('/okx-grid/stats')).data,
  cycles: async () => (await client().get<Cycle[]>('/okx-grid/cycles')).data,
  createCycle: async (payload: CyclePayload) =>
    (await client().post<Cycle>('/okx-grid/cycles', payload)).data,
  sellCycle: async (id: number, payload: SellPayload) =>
    (await client().post<Cycle>(`/okx-grid/cycles/${id}/sell`, payload)).data,
  updateCycle: async (id: number, payload: CycleUpdatePayload) =>
    (await client().patch<Cycle>(`/okx-grid/cycles/${id}`, payload)).data,
  deleteCycle: async (id: number) => {
    await client().delete(`/okx-grid/cycles/${id}`)
  },
  setPointActive: async (gridPrice: number, isActive: boolean) =>
    (
      await client().patch<{ grid_price: number; is_active: boolean }>(
        `/okx-grid/points/${gridPrice}/active`,
        { is_active: isActive },
      )
    ).data,
}
