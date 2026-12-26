import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'

/** 404：地址未对应任何已注册的学科、分类或模块 */
export default function NotFoundPage() {
  useDocumentTitle(`页面不存在 · ${PLATFORM_TITLE}`)

  return (
    <section className="pl-section">
      <div className="pl-notice">
        <h1 className="pl-notice-title">页面不存在</h1>
        <p className="pl-notice-text">该地址未对应任何已注册的学科、分类或模块。</p>
        <p className="pl-notice-text">请从平台主页重新进入，或检查链接是否完整。</p>
        <div className="pl-actions">
          <Link className="pl-btn primary" to="/">
            返回平台主页
          </Link>
        </div>
      </div>
    </section>
  )
}
