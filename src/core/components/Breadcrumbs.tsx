import { Fragment } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  getCategory,
  getDisciplineOfCategory,
  getModule,
  resolveTopLevel,
} from '../../registry'

interface Crumb {
  label: string
  to?: string
}

/**
 * 平台面包屑。
 * 完全由注册数据解析，不硬编码学科或分类名称。
 */
export default function Breadcrumbs() {
  const location = useLocation()
  const segments = location.pathname.split('/').filter(Boolean)
  const crumbs: Crumb[] = [{ label: '平台', to: '/' }]

  if (segments.length === 1) {
    const entry = resolveTopLevel(segments[0])
    if (entry?.kind === 'discipline') {
      crumbs.push({ label: entry.discipline.title })
    } else if (entry?.kind === 'category') {
      const discipline = getDisciplineOfCategory(entry.category.id)
      if (discipline) crumbs.push({ label: discipline.title, to: `/${discipline.id}` })
      crumbs.push({ label: entry.category.title })
    }
  } else if (segments.length === 2) {
    const [categoryId, moduleId] = segments
    const category = getCategory(categoryId)
    const module = getModule(categoryId, moduleId)
    if (category) {
      const discipline = getDisciplineOfCategory(categoryId)
      if (discipline) crumbs.push({ label: discipline.title, to: `/${discipline.id}` })
      crumbs.push({ label: category.title, to: `/${category.id}` })
    }
    if (module) crumbs.push({ label: module.title })
  }

  return (
    <nav className="pl-crumbs" aria-label="面包屑">
      {crumbs.map((crumb, index) => (
        <Fragment key={`${crumb.label}-${index}`}>
          {index > 0 ? <span className="pl-crumb-sep">/</span> : null}
          {crumb.to ? (
            <Link to={crumb.to}>{crumb.label}</Link>
          ) : (
            <span className="pl-crumb-current">{crumb.label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}
