import EntryCard from '../core/components/EntryCard'
import StatusBadge from '../core/components/StatusBadge'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'
import { getCategories, getModules, type DisciplineMeta } from '../registry'
import ComingSoonPage from './ComingSoonPage'

/** 学科页：展示该学科下的分类 */
export default function DisciplinePage({ discipline }: { discipline: DisciplineMeta }) {
  useDocumentTitle(`${discipline.title} · ${PLATFORM_TITLE}`)

  if (discipline.status === 'planned') {
    return (
      <ComingSoonPage
        kind="discipline"
        title={discipline.title}
        description={discipline.description}
        backTo="/"
        backLabel="返回学科列表"
      />
    )
  }

  const categories = getCategories(discipline.id)

  return (
    <section className="pl-section">
      <div className="pl-title-row">
        <h1 className="pl-title">{discipline.title}</h1>
        <StatusBadge status={discipline.status} />
      </div>
      <p className="pl-lead">{discipline.description}</p>
      {categories.length === 0 ? (
        <p className="pl-empty">该学科暂无分类。分类接入注册中心后会自动展示在这里。</p>
      ) : (
        <div className="pl-grid">
          {categories.map((category) => {
            const moduleCount = getModules(category.id).length
            return (
              <EntryCard
                key={category.id}
                title={category.title}
                description={category.description}
                status={category.status}
                to={`/${category.id}`}
                meta={moduleCount > 0 ? `${moduleCount} 个模块` : '暂无模块'}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
