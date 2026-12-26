import { Link } from 'react-router-dom'
import type { RegistryStatus } from '../../registry'
import StatusBadge from './StatusBadge'

interface EntryCardProps {
  title: string
  subtitle?: string
  description: string
  status: RegistryStatus
  to: string
  meta?: string
}

/** 通用入口卡片：用于学科、分类与模块 */
export default function EntryCard({
  title,
  subtitle,
  description,
  status,
  to,
  meta,
}: EntryCardProps) {
  return (
    <Link className="pl-card" to={to}>
      <div className="pl-card-head">
        <h2 className="pl-card-title">{title}</h2>
        <StatusBadge status={status} />
      </div>
      {subtitle ? <p className="pl-card-sub">{subtitle}</p> : null}
      <p className="pl-card-desc">{description}</p>
      {meta ? <p className="pl-card-meta">{meta}</p> : null}
    </Link>
  )
}
