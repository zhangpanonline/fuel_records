/**
 * 更新弹窗 — 四态交互：确认更新 / 下载中（进度条） / 准备安装 / 下载失败（重试）。
 *
 * 官方概念：React 组件是返回 JSX 的函数；useState 让组件持有可触发重渲染的局部状态。
 * 当前实现：沿用 v1 UpgradeModal 的交互，但样式换成 v2 的 CSS Modules 与设计 token。
 */
import { useState } from 'react'
// 官方概念：useState 是 React Hook，返回 [当前值, 更新函数]；调用更新函数会让组件重新渲染
// 当前实现：三个状态分别记录下载进度、下载错误、是否正在调起安装器
import { downloadApk, installApk, type UpdateInfo } from '@/shared/api/upgrade'
// 官方概念：type 导入只引入 TypeScript 类型，编译后无运行时 import
// 当前实现：下载与安装走更新服务，UpdateInfo 约束传入的版本信息形状
import styles from './UpgradeModal.module.css'
// 官方概念：CSS Modules 把类名编译成局部唯一字符串，避免全局样式冲突
// 当前实现：styles 对象把源码里的 className 映射到带哈希的真实类名

// 官方概念：interface 描述组件 props 的形状，父组件传入时必须满足
// 当前实现：updateInfo=版本信息；currentVersion=本地版本号；onClose=关闭回调
interface Props {
  // 官方概念：属性类型来自共享服务的 UpdateInfo 接口
  // 当前实现：后端查到的新版本信息
  updateInfo: UpdateInfo
  // 官方概念：string 属性
  // 当前实现：本地 package.json 版本，展示用
  currentVersion: string
  // 官方概念：函数属性，无参返回 void
  // 当前实现：关闭弹窗时通知父组件清理状态
  onClose: () => void
}

/**
 * 官方概念：默认导出组件，父组件可直接 import 使用
 * 当前实现：根据三个状态渲染四种界面，按钮走 handleStartDownload / handleRetryDownload
 */
export default function UpgradeModal({ updateInfo, currentVersion, onClose }: Props) {
  // 官方概念：useState<number | null> 用泛型声明状态类型；null 表示"当前不在下载中"
  // 当前实现：下载进度百分比，null=未在下载
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null)
  // 官方概念：string | null 联合类型，null 表示无错误
  // 当前实现：下载失败的错误文案
  const [downloadError, setDownloadError] = useState<string | null>(null)
  // 官方概念：boolean 状态适合表示"是/否"的开关
  // 当前实现：是否正在调起系统安装器
  const [installing, setInstalling] = useState(false)

  /**
   * 官方概念：async 函数返回 Promise；try/catch/finally 处理成功与失败路径
   * 当前实现：顺序执行"下载 → 安装"，任一步失败都回到错误态并展示原因
   */
  async function handleStartDownload() {
    // 官方概念：调用 setState 会排队一次重渲染
    // 当前实现：进入下载态，进度归零、清空上一次错误
    setDownloadProgress(0)
    setDownloadError(null)
    try {
      // 官方概念：await 等待 Promise 解析出结果；传入箭头函数作为进度回调
      // 当前实现：下载 APK，进度回调把百分比写入状态驱动进度条
      const localUri = await downloadApk(updateInfo.apk_url, (pct) => {
        setDownloadProgress(pct)
      })
      // 官方概念：赋值更新状态
      // 当前实现：下载完成，退出进度态、进入安装态
      setDownloadProgress(null)
      setInstalling(true)
      // 官方概念：await 等待原生插件 resolve
      // 当前实现：调起系统安装器；localUri 由插件按文件名读取，无需传入
      await installApk()
      // 官方概念：void 表达式忽略未使用的变量，避免 noUnusedLocals 报错
      // 当前实现：保留 localUri 语义——它证明 APK 已落盘
      void localUri
      // 官方概念：调用父组件回调
      // 当前实现：安装器已调起，关闭弹窗
      onClose()
    } catch (err) {
      // 官方概念：错误值类型未知，用 instanceof 收窄为 Error，否则转字符串
      // 当前实现：回到初始态并展示错误文案，用户可重试
      setDownloadProgress(null)
      setInstalling(false)
      setDownloadError(err instanceof Error ? err.message : '下载失败，请重试')
    }
  }

  /**
   * 官方概念：复用另一个 async 函数可避免逻辑重复
   * 当前实现：重试就是清掉错误后重新走完整下载安装流程
   */
  async function handleRetryDownload() {
    // 官方概念：赋值清空错误状态
    // 当前实现：让用户从错误态回到可重试状态
    setDownloadError(null)
    // 官方概念：await 保证重试流程完成后函数才返回
    // 当前实现：重新下载并安装
    await handleStartDownload()
  }

  return (
    // 官方概念：JSX 的 className 属性对应 HTML class；点击遮罩关闭，点击卡片内部不冒泡关闭
    // 当前实现：遮罩层 + 卡片结构，onStopPropagation 防止误关
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {downloadProgress !== null ? (
          // 官方概念：条件渲染，进度态显示进度条
          // 当前实现：下载中界面
          <>
            {/* 官方概念：Fragment <> 把多个元素组合成一个，不产生额外 DOM 节点；当前实现：标题+进度条+文字 */}
            <h2 className={styles.title}>正在下载更新</h2>
            <div className={styles.progressTrack}>
              {/* 官方概念：内联 style 动态设置宽度；模板字符串插入百分比；当前实现：进度条填充宽度随进度变化 */}
              <div
                className={styles.progressFill}
                style={{ width: `${downloadProgress}%` }}
              />
            </div>
            <p className={styles.text}>正在下载… {downloadProgress}%</p>
          </>
        ) : installing ? (
          // 官方概念：三元表达式继续判断安装态
          // 当前实现：安装中界面
          <>
            <h2 className={styles.title}>正在准备安装</h2>
            <p className={styles.text}>即将打开系统安装器…</p>
          </>
        ) : downloadError ? (
          // 官方概念：错误态分支
          // 当前实现：展示错误并提供重试按钮
          <>
            <h2 className={styles.title}>下载失败</h2>
            <p className={styles.text}>{downloadError}</p>
            <div className={styles.actions}>
              {/* 官方概念：button 的 onClick 绑定事件处理器；当前实现：重试下载 */}
              <button className={styles.primary} onClick={handleRetryDownload}>
                重试
              </button>
            </div>
          </>
        ) : (
          // 官方概念：默认分支——确认态
          // 当前实现：展示当前/最新版本，提供"暂不更新"与"立即更新"
          <>
            <h2 className={styles.title}>发现新版本</h2>
            <p className={styles.text}>
              {/* 官方概念：br 是 JSX 中的换行元素；当前实现：两行展示版本对比 */}
              当前版本：v{currentVersion}
              <br />
              最新版本：v{updateInfo.version_name}
            </p>
            {/* 官方概念：可选 release_notes 用 && 短路渲染，为空时不渲染；当前实现：有发版说明才显示 */}
            {updateInfo.release_notes && (
              <p className={styles.notes}>{updateInfo.release_notes}</p>
            )}
            <div className={styles.actions}>
              {/* 官方概念：次要按钮直接关闭；当前实现：用户暂不更新 */}
              <button className={styles.secondary} onClick={onClose}>
                暂不更新
              </button>
              {/* 官方概念：主要按钮触发下载安装；当前实现：立即更新 */}
              <button className={styles.primary} onClick={handleStartDownload}>
                立即更新
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
