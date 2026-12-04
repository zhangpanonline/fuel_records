/** 全局 Provider — TanStack Query 客户端 + 全局更新检查在这里统一装配。 */
import { useState, type ReactNode } from 'react'
// 官方概念：useState 是 React 状态 Hook；type ReactNode 是 children 的类型
// 当前实现：useState 保证每个会话只有一个 QueryClient 实例
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
// 官方概念：TanStack Query 是服务端状态管理库，QueryClientProvider 让子树共享查询缓存
// 当前实现：包裹应用，领域 hooks 才能用 useQuery
import { UpdateProvider } from './UpdateProvider'
// 官方概念：自定义 Provider 组件，把跨组件状态通过 Context 注入子树
// 当前实现：全局更新检查（冷启动 + 回前台复查 + 弹窗）统一挂在这里

export function AppProviders({ children }: { children: ReactNode }) {
  // useState 保证每个浏览器会话只有一个 QueryClient（SSR 安全的惯用写法）
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  return (
    // 官方概念：多个 Provider 嵌套，越靠外作用范围越大
    // 当前实现：QueryClient 在最外层（更新检查也可能用到查询），UpdateProvider 包住业务子树
    <QueryClientProvider client={queryClient}>
      {/* 官方概念：children 是传入的子树；当前实现：RouterProvider 等应用内容 */}
      <UpdateProvider>{children}</UpdateProvider>
    </QueryClientProvider>
  )
}
