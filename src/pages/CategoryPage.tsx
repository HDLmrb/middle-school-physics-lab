import EntryCard from '../core/components/EntryCard'
import StatusBadge from '../core/components/StatusBadge'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { MODULE_TYPE_LABELS, PLATFORM_TITLE } from '../core/labels'
import { getDiscipline, getModulePath, getModules, type CategoryMeta } from '../registry'
import ComingSoonPage from './ComingSoonPage'

/** 分类页：展示该分类下的模块 */
export default function CategoryPage({ category }: { category: CategoryMeta }) {
  useDocumentTitle(`${category.title} · ${PLATFORM_TITLE}`)
  const discipline = getDiscipline(category.disciplineId)
  const modules = getModules(category.id)

  if (discipline && discipline.status === 'planned') {
    return (
      <ComingSoonPage
        kind="category"
        title={category.title}
        description={category.description}
        backTo={`/${discipline.id}`}
        backLabel={`返回${discipline.title}`}
      />
    )
  }

  return (
    <section className="pl-section">
      <div className="pl-title-row">
        <h1 className="pl-title">{category.title}</h1>
        <StatusBadge status={category.status} />
      </div>
      <p className="pl-lead">{category.description}</p>
      {modules.length === 0 ? (
        <p className="pl-empty">该分类暂无模块。模块接入注册中心后会自动展示在这里。</p>
      ) : (
        <div className="pl-grid">
          {modules.map((module) => (
            <EntryCard
              key={module.id}
              title={module.title}
              subtitle={MODULE_TYPE_LABELS[module.type]}
              description={module.description}
              status={module.status}
              to={getModulePath(module)}
              meta={`版本 ${module.version}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}
