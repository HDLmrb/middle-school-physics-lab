import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'

interface ComingSoonPageProps {
  kind: 'discipline' | 'category' | 'module'
  title: string
  description?: string
  backTo: string
  backLabel: string
}

const KIND_TEXT: Record<ComingSoonPageProps['kind'], string> = {
  discipline: '该学科已登记为规划状态，尚未开放。功能建设完成后会自动出现在平台主页，无需修改其他学科。',
  category: '该分类已登记，尚未开放。模块接入注册中心后会自动展示在这里。',
  module: '该模块已登记，尚未开放。功能完成后会自动展示在所属分类下。',
}

/** 统一的未开放说明页：学科、分类、模块共用，不出现空白页或错误页 */
export default function ComingSoonPage({
  kind,
  title,
  description,
  backTo,
  backLabel,
}: ComingSoonPageProps) {
  useDocumentTitle(`${title} · 即将开放 · ${PLATFORM_TITLE}`)

  return (
    <section className="pl-section">
      <div className="pl-notice">
        <h1 className="pl-notice-title">{title} · 即将开放</h1>
        {description ? <p className="pl-notice-text">{description}</p> : null}
        <p className="pl-notice-text">{KIND_TEXT[kind]}</p>
        <div className="pl-actions">
          <Link className="pl-btn primary" to={backTo}>
            {backLabel}
          </Link>
          <Link className="pl-btn" to="/">
            返回平台主页
          </Link>
        </div>
      </div>
    </section>
  )
}
