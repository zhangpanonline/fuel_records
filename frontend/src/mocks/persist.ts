/**
 * MSW mock 的 localStorage 持久化工具（仅开发期 mock 使用）。
 *
 * 背景：MSW handler 的状态原本是模块级内存变量，刷新页面即回到 fixture，
 * 导致"记的账刷新就没了"。这里把状态落到 localStorage，模拟真实后端的持久性。
 *
 * 设计：
 * - key 统一加 `mock_v2_` 前缀，避免与业务 localStorage（token/主题/频率记忆）冲突；
 * - 读写都吞异常（隐私模式 / 配额满时静默降级为内存态，不影响功能）；
 * - Node 环境（无 localStorage）同样降级，保证 handler 可被 vitest 直接 import。
 */
const PREFIX = 'mock_v2_'

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

/** 读取持久化状态；没有或解析失败时调用 fallback 生成初始值 */
export function loadMock<T>(key: string, fallback: () => T): T {
  if (!hasStorage()) return fallback()
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return fallback()
    return JSON.parse(raw) as T
  } catch {
    return fallback()
  }
}

/** 写入持久化状态 */
export function saveMock<T>(key: string, value: T): void {
  if (!hasStorage()) return
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // 存储不可用：退化为纯内存态
  }
}

/** 清除某个 key（用于重置 mock 数据） */
export function clearMock(key: string): void {
  if (!hasStorage()) return
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // 存储不可用：忽略
  }
}
