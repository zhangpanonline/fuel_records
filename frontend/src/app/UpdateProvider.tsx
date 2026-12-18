/**
 * 全局更新检查 Provider — 冷启动查一次、每次回到前台且距上次超过 5 分钟再查；有新版则弹窗。
 *
 * 官方概念：Context 是 React 的跨组件数据共享机制，避免 props 层层透传；
 * 当前实现：设置页的"检查更新"按钮与自动检查共用同一个 triggerCheck，弹窗在 Provider 里统一渲染。
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
// 官方概念：React Hooks——useState 存状态、useEffect 管副作用、useRef 存可变引用不触发重渲染、
//          useCallback/useMemo 缓存函数与值避免无意义重渲染；type ReactNode 描述 children 类型
// 当前实现：lastCheckAtRef 记录上次检查时间（节流用，改它不需要重渲染），updateInfo 驱动弹窗显隐

import {
  CURRENT_VERSION,
  checkUpdate,
  type CheckUpdateResult,
  type UpdateInfo,
} from '@/shared/api/upgrade'
// 官方概念：type 导入只引入类型；其余是运行时函数与常量
// 当前实现：checkUpdate 查版本，CURRENT_VERSION 展示本地版本，结果类型约束返回值

import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { UpdateContext } from './updateContext'
// 官方概念：Context 对象在独立文件定义，Provider 只负责提供值
// 当前实现：从 updateContext 导入，本文件保持"只导出组件"以满足 Fast Refresh
import UpgradeModal from '@/shared/ui/UpgradeModal'
// 官方概念：组件组合——Provider 渲染业务 children 之外再叠加一个全局弹窗
// 当前实现：新版本弹窗只渲染一份，任何入口触发检查都复用它

// 官方概念：常量表达不可变配置；5 分钟是"回前台复查"的最小间隔，避免频繁请求
// 当前实现：与 v1 行为一致，防止用户反复切前台造成接口轰炸
const RECHECK_INTERVAL_MS = 5 * 60 * 1000

/**
 * 官方概念：组件函数接收 props 返回 JSX；children 是被包裹的子树
 * 当前实现：Provider 负责检查调度、持有弹窗状态，并把 triggerCheck 暴露给子树
 */
export function UpdateProvider({ children }: { children: ReactNode }) {
  // 官方概念：useState<UpdateInfo | null> 保存"待展示的新版本"，null 表示无弹窗
  // 当前实现：有新版时设置它，弹窗出现；关闭时清空
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
  // 官方概念：useRef 保存跨渲染可变值，修改它不会触发重渲染
  // 当前实现：记录上次检查时间戳，初值 0 保证首次一定会查
  const lastCheckAtRef = useRef(0)
  // 并发去重：冷启动自动检查与首页挂载检查可能同时触发，共用同一个请求避免重复弹窗/重复请求
  const inFlightRef = useRef<Promise<CheckUpdateResult> | null>(null)

  /**
   * 官方概念：useCallback 缓存函数引用，依赖为空数组表示只创建一次
   * 当前实现：triggerCheck 记录时间、调用 checkUpdate、有新版则设置弹窗状态，并把结果返回给调用方
   */
  const triggerCheck = useCallback(async (): Promise<CheckUpdateResult> => {
    if (inFlightRef.current) return inFlightRef.current
    // 官方概念：Date.now() 返回毫秒时间戳
    // 当前实现：先记录检查时间（无论成败），用于回前台节流
    lastCheckAtRef.current = Date.now()
    // 官方概念：await 等待异步查询完成
    // 当前实现：调用共享服务的版本检查
    const request = checkUpdate()
      .then((result) => {
        // 官方概念：判别联合收窄——status==='available' 时 TS 知道 result 带 info 字段
        // 当前实现：只有真有新版才弹窗；latest/error 不打扰用户
        if (result.status === 'available') {
          setUpdateInfo(result.info)
        }
        // 官方概念：return 把结果交回调用方
        // 当前实现：设置页据此显示反馈文案
        return result
      })
      .finally(() => {
        inFlightRef.current = null
      })
    inFlightRef.current = request
    return request
  }, [])

  /**
   * 官方概念：useEffect 在组件挂载后执行副作用，返回的函数在卸载时清理
   * 当前实现：冷启动检查 + 监听 visibilitychange 回前台复查；清理时移除监听防止泄漏
   */
  useEffect(() => {
    // 官方概念：cancelled 标志防止组件卸载后异步回调仍 setState（React 会警告）
    // 当前实现：卸载后忽略检查结果
    let cancelled = false

    /**
     * 官方概念：函数声明提升，可在定义前调用
     * 当前实现：执行一次"受节流保护"的检查
     */
    function run() {
      // 官方概念：条件判断距上次检查是否已达最小间隔
      // 当前实现：冷启动时 lastCheckAtRef=0 → 差值极大 → 必然执行
      if (Date.now() - lastCheckAtRef.current < RECHECK_INTERVAL_MS) {
        return
      }
      // 官方概念：void 运算符丢弃 Promise，表示"触发但不等待"
      // 当前实现：异步检查不阻塞 UI
      void triggerCheck().then((result) => {
        // 官方概念：闭包捕获 cancelled，卸载后直接 return
        // 当前实现：避免卸载后弹窗
        if (cancelled) return
        // 官方概念：void 表达式忽略 result——自动检查的反馈无需展示，结果已由 triggerCheck 处理弹窗
        // 当前实现：保留 result 语义，明确"自动检查不额外提示"
        void result
      })
    }

    // 官方概念：首次执行
    // 当前实现：App 启动即检查一次
    run()

    /**
     * 官方概念：事件监听器回调接收 Event 对象；这里只用 document.visibilityState 判断可见性
     * 当前实现：从后台切回前台时再检查（常驻后台也能收到新版本提示）
     */
    function onVisible() {
      // 官方概念：document.visibilityState === 'visible' 表示页面处于前台
      // 当前实现：仅前台触发，后台不检查
      if (document.visibilityState === 'visible') {
        run()
      }
    }

    // 官方概念：addEventListener 注册事件；'visibilitychange' 在页面可见性变化时触发
    // 当前实现：注册回前台监听
    document.addEventListener('visibilitychange', onVisible)

    // 官方概念：Capacitor 原生 appStateChange 在 App 回前台时稳定触发，弥补 WebView visibilitychange 不触发的机型
    // 当前实现：原生环境额外监听，回到前台且距上次检查超过 5 分钟则复查
    let appStateHandle: { remove: () => Promise<void> } | null = null
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) run()
      }).then((handle) => {
        if (cancelled) {
          void handle.remove()
        } else {
          appStateHandle = handle
        }
      })
    }

    // 官方概念：useEffect 返回清理函数
    // 当前实现：置 cancelled 并移除监听，避免 StrictMode 双挂载导致重复检查
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      if (appStateHandle) void appStateHandle.remove()
    }
  }, [triggerCheck])

  // 官方概念：useMemo 缓存 Context value，依赖不变则引用不变，避免子树无意义重渲染
  // 当前实现：只暴露 triggerCheck 一个方法
  const value = useMemo(() => ({ triggerCheck }), [triggerCheck])

  return (
    // 官方概念：Provider 把 value 传给子树
    // 当前实现：children 是业务页面，弹窗作为兄弟节点渲染在最外层
    <UpdateContext.Provider value={value}>
      {/* 官方概念：children 原样渲染，不改变业务结构；当前实现：整棵应用树 */}
      {children}
      {/* 官方概念：条件渲染——有 updateInfo 才挂载弹窗；当前实现：关闭时清空状态即卸载 */}
      {updateInfo && (
        <UpgradeModal
          // 官方概念：props 逐个传入；当前实现：版本信息来自检查结果
          updateInfo={updateInfo}
          // 官方概念：本地版本来自构建期注入的常量
          // 当前实现：展示"当前版本 v2.0.0"
          currentVersion={CURRENT_VERSION}
          // 官方概念：回调用箭头函数包一层，关闭时清空状态
          // 当前实现：setUpdateInfo(null) 让弹窗卸载
          onClose={() => setUpdateInfo(null)}
        />
      )}
    </UpdateContext.Provider>
  )
}
