import { Link } from 'react-router-dom'
import EntryCard from '../core/components/EntryCard'
import StatusBadge from '../core/components/StatusBadge'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'
import { getCategories, getModules, type DisciplineMeta } from '../registry'
import {
  getVolumeResources,
  getVolumes,
  TEXTBOOK_DISCIPLINE_ID,
  TEXTBOOK_ENTRY_PATH,
} from '../textbook'
import type { TextbookVerification } from '../textbook'
import ComingSoonPage from './ComingSoonPage'

const VERIFY_TEXT: Record<TextbookVerification, string> = {
  verified: '已核',
  'verified-non-section': '已核·非独立节',
  'verified-pending-guide': '已核·待教参',
  unverified: '待核',
}

/** 学科页：物理学科内部以教材学习为主要入口、知识领域为次要入口；其余学科保持分类列表 */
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

  if (discipline.id === TEXTBOOK_DISCIPLINE_ID) {
    const volumes = getVolumes()
    return (
      <section className="pl-section pl-home-v11">
        <div className="pl-title-row">
          <h1 className="pl-title">{discipline.title}</h1>
          <StatusBadge status={discipline.status} />
        </div>
        <p className="pl-lead">{discipline.description}</p>

        <div className="pl-title-row pl-discipline-primary-head">
          <h2 className="pl-title">按教材学习</h2>
          <span className="pl-primary-tag">主要入口</span>
        </div>
        <p className="pl-lead">
          选择 2019 年人教版高中物理教材册次，直接进入该册已有的互动模型与实验专题；待核教材与测试中资源均如实标注。
        </p>
        <div className="pl-grid pl-home-volumes">
          {volumes.map((v) => {
            const resources = getVolumeResources(v.id)
            const formal = resources.filter((r) => !r.isTesting).length
            const testing = resources.filter((r) => r.isTesting).length
            return (
              <Link
                key={v.id}
                className="pl-card pl-home-volume"
                to={`${TEXTBOOK_ENTRY_PATH}?volume=${v.id}`}
              >
                <div className="pl-card-head">
                  <h3 className="pl-card-title">{v.title}</h3>
                  <span className={`pl-tb-verify ${v.verification}`}>{VERIFY_TEXT[v.verification]}</span>
                </div>
                <p className="pl-card-meta">
                  {formal} 个可用模型{testing > 0 ? ` · ${testing} 项测试中资源` : ''}
                </p>
                <span className="pl-home-volume-go">查看本册模型 →</span>
              </Link>
            )
          })}
        </div>

        <div className="pl-domain-secondary">
          <div className="pl-domain-secondary-head">
            <h2>按知识领域学习</h2>
            <span>辅助查找 · 保留原有学科与分类入口</span>
          </div>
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
        </div>
      </section>
    )
  }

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
