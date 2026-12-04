/**
 * 登录页 — 输入账号密码调用真实后端认证接口，成功后写入 token 并进入主界面。
 *
 * 官方概念：React 是声明式 UI 库，组件是返回 JSX 的函数；useState Hook 让函数组件拥有状态，
 *           useState 返回 [当前值, 更新函数]，调用更新函数会触发组件重渲染。
 * 当前实现：本页管理 4 个状态——用户名、密码、错误提示、提交中；提交走真实 /auth/login 接口。
 *           修复前是骨架假登录：造 dev-<时间戳> 当 token，后端校验失败返回 401，前端把错误
 *           响应当空数据，导致"登录进去了却看不到任何历史数据"。
 */
import { useState, type FormEvent } from 'react'
// 官方概念：useState 是 React 内置 Hook，用于在函数组件内保存局部状态；FormEvent 是 React 对原生
//           Event 的类型封装，type 前缀表示只导入类型（编译期擦除，运行时无开销）。
// 当前实现：username/password 做表单受控输入，error 显示失败原因，submitting 防止重复提交。

import { useNavigate } from 'react-router-dom'
// 官方概念：react-router-dom 是 React 路由库；useNavigate 返回函数，用于编程式导航（代码里跳转页面）。
// 当前实现：登录成功后 navigate('/', {replace:true}) 跳首页；replace 让浏览器不保留登录页历史记录，
//           避免用户点"返回"又回到登录页。

import { login as apiLogin } from '@/shared/api/auth'
// 官方概念：import 重命名语法（as）把导出的 login 改名为 apiLogin，避免与 store 的 login 动作重名。
// 当前实现：调用真实认证接口——auth.ts 内部 POST /auth/login，拿 access_token 后 setToken 落 localStorage。

import { useAuthStore } from '@/store/auth'
// 官方概念：Zustand 是轻量状态管理库，useAuthStore(selector) 只订阅选中的状态切片，切片变化才重渲染。
// 当前实现：取 login 动作把 token 同步进全局 store，让 ProtectedOutlet 等组件立即感知登录态。

import styles from './LoginPage.module.css'
// 官方概念：CSS Modules 把类名做局部作用域哈希，避免全局样式冲突；import 得到的是 类名→哈希名 的映射对象。
// 当前实现：styles.wrap / styles.card 等引用 LoginPage.module.css 里的私有样式。

/** 把未知异常转成人可读的错误提示。 */
function toMessage(error: unknown): string {
  // 官方概念：unknown 是 TS 的顶级安全类型，接收前必须收窄才能访问属性。
  // 当前实现：错误对象可能被层层包装而丢失 AxiosError 实例身份，所以用鸭子类型（看有没有
  //           response.data.detail）判断，比 axios.isAxiosError 更稳，避免退化成 [object Object]。
  if (error !== null && typeof error === 'object') {
    // 官方概念：可选链 ?. 在中间值为 null/undefined 时短路返回 undefined，避免层层判空。
    // 当前实现：后端 401 返回裸 {detail:"用户名或密码错误"}（不经信封），这里直接取 detail。
    const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail
    // 官方概念：as 是类型断言，告诉 TS 按这个形状读取；运行时仍靠可选链保护，不会因缺字段报错。
    if (typeof detail === 'string') return detail
    // 官方概念：typeof 类型收窄，确保 detail 是字符串才返回，防止把对象渲染成 [object Object]。
    if ('response' in error) return '网络异常，请检查连接后重试'
    // 官方概念：in 操作符判断对象是否含某属性；有 response 却没 detail 说明请求到了但格式异常。
  }
  // 官方概念：Error 是所有错误对象的基类，instanceof 做运行时类型判断；String() 兜底任意值。
  // 当前实现：非 HTTP 异常（如断网、代码 bug）显示原始 message，便于排查。
  return error instanceof Error ? error.message : String(error)
}

export default function LoginPage() {
  // 官方概念：组件是函数，内部调用 Hook 必须无条件、按固定顺序，React 靠调用顺序 Memorize 状态。
  // 当前实现：4 个 useState 分别管理两个输入、错误文案、提交中标志。
  const navigate = useNavigate()
  // 官方概念：Hook 返回值可直接赋给局部变量；这里拿编程式导航函数。
  const storeLogin = useAuthStore((state) => state.login)
  // 官方概念：selector (state) => state.login 只订阅 login 函数引用，store 其他字段变化不会重渲染本组件。
  const [username, setUsername] = useState('')
  // 官方概念：受控输入——value 来自 state，onChange 把输入值写回 state，单一数据源。
  const [password, setPassword] = useState('')
  // 官方概念：password 输入框 type="password" 只影响显示（掩码），值仍以明文存在组件 state 中。
  const [error, setError] = useState('')
  // 官方概念：空字符串表示"无错误"，用字符串而非 boolean 是为了直接承载提示文案。
  const [submitting, setSubmitting] = useState(false)
  // 官方概念：布尔标志控制按钮 disabled，防止用户在请求未返回时重复点击造成并发登录。

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 官方概念：async 函数返回 Promise；表单 onSubmit 回调可以 async，但 React 不等待其完成。
    // 当前实现：完整走"提交中→调接口→成功跳转/失败提示"流程。
    event.preventDefault()
    // 官方概念：preventDefault 阻止表单默认提交行为（浏览器刷新页面），交给 JS 处理。
    setError('')
    // 官方概念：每次提交先清空上一次的错误，避免旧提示残留误导用户。
    setSubmitting(true)
    // 官方概念：进入提交态，按钮立即禁用。
    try {
      // 官方概念：try/catch/finally 是异步错误处理的标准结构，await 抛出的异常会进入 catch。
      const token = await apiLogin(username.trim(), password)
      // 官方概念：await 暂停执行直到 Promise resolve；trim() 去掉用户名首尾空格，避免手误带空格登录失败。
      // 当前实现：apiLogin 返回后端签发的真 JWT，必须用它同步 store——之前误传用户名，
      //           store 的 login 动作内部 setToken(username) 把 localStorage 里的真 JWT 覆盖成了 "zp"，
      //           导致后续请求带 Authorization: Bearer zp → 后端 401 → 前端静默显示空数据。
      storeLogin(token)
      // 官方概念：调用 store 动作更新全局状态，参数必须与 localStorage 的真 token 一致。
      // 当前实现：store 的 login 会 setToken(token) 写回 localStorage，传真 token 才是幂等写入；
      //           传用户名会破坏鉴权凭证，这正是"能登录但看不到数据"的根因。
      navigate('/', { replace: true })
      // 官方概念：replace:true 用新页面替换历史栈顶，用户按返回键不会回到登录页。
    } catch (caught) {
      // 官方概念：caught 类型是 unknown（TS 4.4+），必须先收窄再用，体现类型安全。
      setError(toMessage(caught))
      // 官方概念：把异常转成字符串写入 state，触发重渲染显示错误提示。
    } finally {
      // 官方概念：finally 无论 try 成功还是 catch 执行都会运行，适合做资源/状态清理。
      setSubmitting(false)
      // 官方概念：恢复按钮可点击；失败时用户能立刻重试。
    }
  }

  return (
    <div className={styles.wrap}>
      {/* 官方概念：JSX 是 JavaScript 的语法扩展，编译后变成 React.createElement 调用。 */}
      <div className={styles.card}>
        <h1 className={styles.brand}>Fuel Records</h1>
        <p className={styles.sub}>记录每一程，算清每一笔</p>
        <form onSubmit={handleSubmit}>
          {/* 官方概念：form 的 onSubmit 在按回车或点 submit 按钮时触发。 */}
          <input
            className={styles.input}
            placeholder="用户名"
            value={username}
            // 官方概念：value 绑定 state 使输入成为"受控组件"，界面永远反映 state。
            onChange={(event) => setUsername(event.target.value)}
            // 官方概念：箭头函数作事件处理器，event.target.value 是输入框当前文本。
            autoComplete="username"
            // 官方概念：HTML 原生属性，提示浏览器/密码管理器此框是用户名，便于自动填充。
          />
          <input
            className={styles.input}
            type="password"
            placeholder="密码"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            // 官方概念：current-password 告诉密码管理器用已保存的密码填充（区别于 new-password）。
          />
          {error && <p className={styles.error}>{error}</p>}
          {/* 官方概念：&& 短路运算做条件渲染——error 为空字符串时不渲染，非空时渲染错误段落。 */}
          <button className="btn-primary" type="submit" style={{ width: '100%' }} disabled={submitting}>
            {/* 官方概念：内联 style 对象覆盖 CSS 类名样式，width:100% 让按钮占满卡片宽度。 */}
            {submitting ? '登录中…' : '进入'}
            {/* 官方概念：三元表达式根据 submitting 切换按钮文案，给用户即时反馈。 */}
          </button>
        </form>
        <p className={styles.hint}>使用原账号密码登录，历史数据已迁移至新库</p>
      </div>
    </div>
  )
}
