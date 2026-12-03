/**
 * 文档页 — 内嵌外部文档站。
 * 沿用 v1 的 iframe 方案（文档内容是独立的 Docusaurus 站，无本地业务）。
 */
import AppHeader from '@/shared/ui/AppHeader'
import styles from './DocsHome.module.css'

const DOCS_URL = 'https://doc.zhangpan.online/'

export default function DocsHome() {
  return (
    <div className={styles.page}>
      <AppHeader title="文档" />
      <iframe
        className={styles.iframe}
        src={DOCS_URL}
        title="文档"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
      />
    </div>
  )
}
