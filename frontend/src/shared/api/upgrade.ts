/**
 * App 更新服务 — 版本查询 / 版本号比较 / APK 下载 / 调起系统安装器。
 *
 * 官方概念：模块说明用块注释写在文件顶部，描述职责与设计取舍，方便后来者一眼看懂边界。
 * 当前实现：v2 只走自家后端一条通道（版本记录与 APK 字节都在 v2 prod 库），不再回退旧 Supabase；
 *           这样旧库删除后整条更新链路仍然可用，也避免"查失败被误当成已是最新版"。
 */

import { Filesystem, Directory } from '@capacitor/filesystem'
// 官方概念：Capacitor 是"Web 壳 + 原生插件"跨平台框架，Filesystem 提供应用沙盒内的文件读写能力
// 当前实现：Directory.Cache 是系统可清理的缓存目录，下载好的 APK 写这里再交给系统安装器

import { registerPlugin } from '@capacitor/core'
// 官方概念：registerPlugin 是 Capacitor 的插件注册函数，泛型参数描述插件暴露的方法签名
// 当前实现：注册 Java 侧 @CapacitorPlugin(name = "ApkInstaller") 的安装插件，实现"下载后调起系统安装器"

import { createApiClient, getBaseUrl } from '@/shared/api/client'
// 官方概念：createApiClient 是共享传输层工厂，返回的实例自带"信封拆包"响应拦截器
// 当前实现：getBaseUrl 读 VITE_API_BASE_URL（默认旧域名）；本服务不传 X-Database 头，后端默认走 prod

// 官方概念：常量用 const 声明，全大写是团队约定，表达"不可变配置"
// 当前实现：APK 下载到缓存的固定文件名，必须与原生插件 install 时读取的文件名一致
const APK_FILE_NAME = 'fuel_records_update.apk'

// 官方概念：查询超时用 AbortController 实现——它是浏览器原生 API，abort() 可中断进行中的 fetch/XHR
// 当前实现：10 秒超时，避免弱网下"检查中"永久转圈；返回 signal 给请求、done 清理定时器
function withTimeout(ms: number): { signal: AbortSignal; done: () => void } {
  // 官方概念：AbortController 构造出一个可发出中断信号的控制器，signal 属性传给请求的 signal 配置
  // 当前实现：控制器负责中断版本查询请求
  const controller = new AbortController()
  // 官方概念：setTimeout 在指定毫秒后执行回调，返回可取消的 timer id
  // 当前实现：到点调用 abort() 让 axios 请求抛出中断错误
  const timeoutId = setTimeout(() => controller.abort(), ms)
  // 官方概念：箭头函数作为返回值，闭包捕获 timeoutId；done() 在请求结束时清除定时器
  // 当前实现：无论成功失败都调用 done()，防止定时器泄漏
  return { signal: controller.signal, done: () => clearTimeout(timeoutId) }
}

/**
 * 官方概念：纯函数——输入决定输出、无副作用，是单元测试最容易覆盖的函数形态
 * 当前实现：把 semver 字符串折算成可比较的整数 code，公式 MAJOR×10000 + MINOR×100 + PATCH
 *           例："2.0.0"→20000（与后端 app_versions.version_code 同口径），"1.1.8"→10108
 */
export function versionToCode(version: string): number {
  // 官方概念：解构赋值把数组前三项依次绑定；map(Number) 把字符串数组转成数字数组
  // 当前实现："2.0.0".split('.') → ["2","0","0"] → [2,0,0] → major=2, minor=0, patch=0
  const [major, minor, patch] = version.split('.').map(Number)
  // 官方概念：算术表达式按位权展开，返回一个数字；NaN 参与运算仍是 NaN（非法版本由调用方保证格式）
  // 当前实现：2×10000 + 0×100 + 0 = 20000
  return major * 10000 + minor * 100 + patch
}

// 官方概念：模块级常量在首次 import 时求值一次，后续复用，避免每次检查重复计算
// 当前实现：VITE_APP_VERSION 由 vite.config.ts 在构建时从 package.json 注入（当前 2.0.0）
export const CURRENT_VERSION = import.meta.env.VITE_APP_VERSION
// 官方概念：export 让常量成为模块的公开 API，其他模块可直接读取而不重复读环境变量
// 当前实现：弹窗展示"当前版本 vX"时复用同一来源，避免与比较逻辑漂移
const CURRENT_VERSION_CODE = versionToCode(CURRENT_VERSION)
// 官方概念：const 常量保存折算后的整数版本码
// 当前实现：只在 checkUpdate 比较时使用，与展示用的字符串同源

// 官方概念：interface 描述对象形状，编译期检查、运行时无开销
// 当前实现：后端 /app/version 返回的裸数据字段（信封已被共享 client 拆掉）
export interface UpdateInfo {
  // 官方概念：number 类型，这里是折算后的版本号整数，用于大小比较
  // 当前实现：后端 app_versions.version_code，如 20000
  version_code: number
  // 官方概念：string 类型，面向人阅读的版本名
  // 当前实现：后端 app_versions.version_name，如 "2.0.0"
  version_name: string
  // 官方概念：string 类型，下载地址
  // 当前实现：可能是相对路径（/api/v1/app/apk），resolveApkUrl 会补全成绝对地址
  apk_url: string
  // 官方概念：可选属性用 ? 标记，允许 undefined；联合 null 表示后端可能显式返回空值
  // 当前实现：发版说明，仅用于弹窗展示
  release_notes?: string | null
}

// 官方概念：判别联合（discriminated union）——用 status 字面量区分三种互斥结果，TS 可据此收窄类型
// 当前实现：available=有新版本（带 info）；latest=查成功且已是最新；error=压根没查成功（带原因）
export type CheckUpdateResult =
  | { status: 'available'; info: UpdateInfo }
  | { status: 'latest' }
  | { status: 'error'; message: string }

/**
 * 官方概念：正则字面量 /^https?:\/\//i 用 test() 判断字符串是否以 http(s):// 开头，i 表示忽略大小写
 * 当前实现：后端 apk_url 多为相对路径，这里补全成绝对地址；已是绝对地址则原样返回
 */
function resolveApkUrl(apkUrl: string, base: string): string {
  // 官方概念：if 提前返回，减少嵌套，是常见的 guard clause 写法
  // 当前实现：绝对地址无需补全，直接返回
  if (/^https?:\/\//i.test(apkUrl)) return apkUrl
  // 官方概念：模板字符串用 ${} 插值；startsWith() 判断前缀，三元表达式决定要不要补斜杠
  // 当前实现："/api/v1/app/apk" → "https://fuel-records.fly.dev/api/v1/app/apk"
  return `${base}${apkUrl.startsWith('/') ? '' : '/'}${apkUrl}`
}

/**
 * 官方概念：async 函数返回 Promise，await 暂停执行直到异步操作完成，错误可用 try/catch 捕获
 * 当前实现：通过自家后端查询最新版本；后端默认 prod，无需 X-Database 头
 */
async function getLatestViaBackend(): Promise<UpdateInfo> {
  // 官方概念：工厂函数创建 axios 实例，传入配置对象；baseURL 会自动拼到相对路径前
  // 当前实现：timeout 让 axios 也有兜底超时，signal 支持 AbortController 中断
  const client = createApiClient({ baseURL: getBaseUrl(), timeout: 10_000 })
  // 官方概念：withTimeout 返回 signal 与 done，try/finally 保证 done 一定执行
  // 当前实现：与 axios timeout 双保险，覆盖"连接建立后卡住"的场景
  const { signal, done } = withTimeout(10_000)
  try {
    // 官方概念：泛型 get<T> 声明响应 data 的类型；拦截器已把信封拆成裸数据，这里直接用 UpdateInfo
    // 当前实现：GET /api/v1/app/version 走 prod，返回 {version_code, version_name, apk_url, ...}
    const { data } = await client.get<UpdateInfo>('/api/v1/app/version', { signal })
    // 官方概念：return 对象字面量，显式挑选字段可屏蔽后端多余字段、稳定前端契约
    // 当前实现：apk_url 补全绝对地址，release_notes 归一化为 null 或字符串
    return {
      version_code: data.version_code,
      version_name: data.version_name,
      apk_url: resolveApkUrl(data.apk_url, getBaseUrl()),
      release_notes: data.release_notes ?? null,
    }
  } finally {
    // 官方概念：finally 无论 try 成功或抛错都会执行，是清理资源的安全位置
    // 当前实现：清除 AbortController 的超时定时器
    done()
  }
}

/**
 * 官方概念：导出函数是对外 API；返回判别联合让调用方必须处理三种状态
 * 当前实现：只查自家后端；查成功比版本，查失败明确返回 error（不再误报"已是最新"）
 */
export async function checkUpdate(): Promise<CheckUpdateResult> {
  try {
    // 官方概念：await 等待 Promise 解析为 UpdateInfo
    // 当前实现：版本与 APK 都在 v2 prod 库，一条通道即可
    const latest = await getLatestViaBackend()
    // 官方概念：比较运算符判断远端 code 是否大于本地 code
    // 当前实现：严格大于才算有更新，相等或更低一律视为最新（防止回退版本误触发）
    if (latest.version_code > CURRENT_VERSION_CODE) {
      return { status: 'available', info: latest }
    }
    return { status: 'latest' }
  } catch (e) {
    // 官方概念：实例判断把 unknown 错误收窄为 Error，读取 message；否则退化为 String(e)
    // 当前实现：把失败原因带给 UI，用户能看到"检查失败"而不是被骗"已是最新"
    const message = e instanceof Error ? e.message : String(e)
    return { status: 'error', message }
  }
}

/**
 * 官方概念：Promise 构造器把回调式 API 包装成可 await 的 Promise；泛型 string 表示最终解析值类型
 * 当前实现：FileReader 读 Blob 得到 data URL，去掉逗号前的元信息前缀，留下纯 base64
 */
function blobToBase64(blob: Blob): Promise<string> {
  // 官方概念：new Promise 的 executor 接收 resolve/reject 两个函数参数
  // 当前实现：包装 FileReader 的 onloadend/onerror 事件
  return new Promise((resolve, reject) => {
    // 官方概念：FileReader 是浏览器原生 API，readAsDataURL 把 Blob 读成 "data:...;base64,xxx" 字符串
    // 当前实现：读取下载的 APK Blob
    const reader = new FileReader()
    // 官方概念：onloadend 在读取完成（成功或失败）时触发
    // 当前实现：result 是 data URL，split(',')[1] 取 base64 部分
    reader.onloadend = () => {
      resolve((reader.result as string).split(',')[1])
    }
    // 官方概念：onerror 在读取失败时触发，直接把错误交给 reject
    // 当前实现：读取失败让整个下载 Promise 失败
    reader.onerror = reject
    // 官方概念：readAsDataURL 发起异步读取
    // 当前实现：开始把 APK Blob 转成 base64
    reader.readAsDataURL(blob)
  })
}

/**
 * 官方概念：XMLHttpRequest 是浏览器原生 HTTP 对象，onprogress 事件可拿到下载进度（fetch 无此能力）
 * 当前实现：下载 APK → 转 base64 → 写入 Cache 目录 → 返回本地文件 uri 供安装
 */
export function downloadApk(
  apkUrl: string,
  onProgress: (percent: number) => void,
): Promise<string> {
  // 官方概念：函数返回 Promise<string>，成功时 resolve 本地文件 uri
  // 当前实现：包装 XHR 的事件式回调
  return new Promise((resolve, reject) => {
    // 官方概念：XMLHttpRequest 构造器创建请求对象
    // 当前实现：用 XHR 而非 axios，因为需要 onprogress 实时进度
    const xhr = new XMLHttpRequest()
    // 官方概念：open(method, url) 初始化请求，GET 表示读取数据
    // 当前实现：请求补全后的 APK 绝对地址
    xhr.open('GET', apkUrl)
    // 官方概念：responseType='blob' 让响应以二进制 Blob 返回，而非文本
    // 当前实现：APK 是二进制文件，必须按 Blob 接收
    xhr.responseType = 'blob'

    // 官方概念：onprogress 事件对象含 loaded（已下载字节）与 total（总字节）
    // 当前实现：lengthComputable 表示服务端给了 Content-Length，才能算百分比
    xhr.onprogress = (e) => {
      // 官方概念：条件判断 + Math.round 四舍五入成整数百分比
      // 当前实现：把进度回调给 UI 显示进度条
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    // 官方概念：onload 在响应完整接收后触发（不等于成功，需检查 status）
    // 当前实现：async 回调里依次做 base64 转换与文件写入
    xhr.onload = async () => {
      // 官方概念：先判断 HTTP 状态码，非 2xx 视为失败
      // 当前实现：后端返回 500 时明确报错，而不是把错误页当 APK 写入
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`下载失败（HTTP ${xhr.status}）`))
        return
      }
      try {
        // 官方概念：类型断言 as Blob 告诉 TS response 的实际类型（由 responseType 决定）
        // 当前实现：把二进制响应转成 base64 字符串
        const base64 = await blobToBase64(xhr.response as Blob)
        // 官方概念：Filesystem.writeFile 是 Capacitor 插件的异步写入方法，返回含 uri 的结果对象
        // 当前实现：写入 Cache 目录固定文件名；recursive=true 允许自动创建父目录
        const result = await Filesystem.writeFile({
          path: APK_FILE_NAME,
          data: base64,
          directory: Directory.Cache,
          recursive: true,
        })
        // 官方概念：resolve 兑现 Promise，把本地 uri 交给调用方
        // 当前实现：uri 由 Capacitor 生成，安装阶段按文件名读取即可
        resolve(result.uri)
      } catch (err) {
        // 官方概念：catch 捕获 async 回调内的异常，转成 Error 后 reject
        // 当前实现：base64 转换或文件写入失败都让下载 Promise 失败
        reject(err instanceof Error ? err : new Error('写入文件失败'))
      }
    }

    // 官方概念：onerror 在网络层失败（DNS/连接断开）时触发
    // 当前实现：明确报"网络错误"，与 HTTP 错误区分
    xhr.onerror = () => reject(new Error('网络错误，下载失败'))
    // 官方概念：send() 真正发出请求
    // 当前实现：开始下载 APK
    xhr.send()
  })
}

// 官方概念：插件接口用 interface 描述方法签名，作为 registerPlugin 的泛型参数
// 当前实现：ApkInstaller 插件只有一个 install 方法，接收文件名，返回 success 标志
interface ApkInstallerPlugin {
  // 官方概念：方法签名为 (options) => Promise<result>
  // 当前实现：fileName 必须是刚才写入 Cache 的固定文件名
  install(options: { fileName: string }): Promise<{ success: boolean }>
}

// 官方概念：registerPlugin<T> 返回强类型插件代理，JS 调用会桥接到原生实现
// 当前实现：拿到 ApkInstaller 代理对象
const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller')

/**
 * 官方概念：async 函数返回 Promise<void>，调用方 await 等待原生安装器被调起
 * 当前实现：告诉原生插件从 Cache 读取 APK 并调起系统安装器（Android 需"未知来源安装"权限）
 */
export async function installApk(): Promise<void> {
  // 官方概念：await 暂停直到原生插件 resolve
  // 当前实现：按固定文件名安装，与 downloadApk 写入的文件名一致
  await ApkInstaller.install({ fileName: APK_FILE_NAME })
}
