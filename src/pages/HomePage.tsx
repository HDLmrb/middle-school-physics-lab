import EntryCard from '../core/components/EntryCard'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_ENGLISH, PLATFORM_TITLE } from '../core/labels'
import { getCategories, getDisciplines } from '../registry'

/** 平台主页：只负责学科选择，完全由注册数据生成 */
export default function HomePage() {
  useDocumentTitle(`${PLATFORM_TITLE} · ${PLATFORM_ENGLISH}`)
  const disciplines = getDisciplines()

  return (
    <section className="pl-section">
      <h1 className="pl-title">选择学科</h1>
      <p className="pl-lead">
        物理为首期建设学科；其他学科已登记规划状态，接入后会自动出现在这里。
      </p>
      <div className="pl-grid">
        {disciplines.map((discipline) => {
          const categoryCount = getCategories(discipline.id).length
          return (
            <EntryCard
              key={discipline.id}
              title={discipline.title}
              subtitle={discipline.englishTitle}
              description={discipline.description}
              status={discipline.status}
              to={`/${discipline.id}`}
              meta={categoryCount > 0 ? `${categoryCount} 个分类` : '尚未接入'}
            />
          )
        })}
      </div>
    </section>
  )
}
