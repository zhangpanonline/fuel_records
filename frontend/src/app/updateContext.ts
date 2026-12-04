/**
 * 更新检查 Context 与 Hook — 单独成文件，避免与 Provider 组件同文件触发 React Fast Refresh 警告。
 *
 * 官方概念：React Fast Refresh 要求一个文件只导出组件，否则热更新会失效并给出警告；
 * 当前实现：Context 对象与 useUpdate Hook 放在本文件，UpdateProvider.tsx 只导出组件。
 */
import { createContext, useContext } from 'react'
// 官方概念：createContext 创建 Context；useContext 读取最近的 Provider 值
// 当前实现：Context 保存更新检查方法，供设置页等组件读取

// 官方概念：interface 描述 Context 暴露给子组件的 API
// 当前实现：只有一个方法——手动/自动都调用它触发检查
export interface UpdateContextValue {
  // 官方概念：方法签名返回 Promise，调用方可 await 结果
  // 当前实现：返回检查结果，设置页据此提示"已是最新"或"检查失败"
  triggerCheck: () => Promise<import('@/shared/api/upgrade').CheckUpdateResult>
}

// 官方概念：createContext 创建 Context 对象；null 初值配合自定义 Hook 做"必须在 Provider 内"的守卫
// 当前实现：默认值 null，useUpdate 在 Provider 外调用时抛错
export const UpdateContext = createContext<UpdateContextValue | null>(null)

/**
 * 官方概念：自定义 Hook 封装 Context 读取，调用方无需知道 Context 对象本身
 * 当前实现：导出 useUpdate 给设置页等组件使用
 */
export function useUpdate(): UpdateContextValue {
  // 官方概念：useContext 读取最近的 Provider 提供的值
  // 当前实现：拿到 triggerCheck
  const value = useContext(UpdateContext)
  // 官方概念：if 守卫 + throw 让误用尽早暴露
  // 当前实现：脱离 UpdateProvider 使用会抛明确错误
  if (value === null) {
    throw new Error('useUpdate 必须在 UpdateProvider 内使用')
  }
  // 官方概念：收窄后的 value 类型非 null
  // 当前实现：返回给调用方
  return value
}
