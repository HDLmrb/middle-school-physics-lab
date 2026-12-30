import { Link, useSearchParams } from 'react-router-dom'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'
import {
  getEdition,
  getVolume,
  getVolumeResources,
  getVolumes,
  TEXTBOOK_DISCIPLINE_ID,
  TEXTBOOK_ENTRY_PATH,
} from '../textbook'
import type {
  ResourceKind,
  SupportLevel,
  TextbookVerification,
  VolumeResource,
} from '../textbook'

const VERIFY_TEXT: Record<TextbookVerification, string> = {
  verified: '已核',
  'verified-non-section': '已核·非独立节',
  'verified-pending-guide': '已核·待教参',
  unverified: '待核',
}

const LEVEL_TEXT: Record<SupportLevel, string> = {
  full: '完整支持',
  partial: '部分支持',
  minimal: '最小验证级',
}

const KIND_TEXT: Record<ResourceKind, string> = {
  simulation: '互动模型',
  experiment: '实验专题',
}

/**
 * 教材学习页（V1.2：物理学科内部的两级导航）：
 * 第一级选择册次；第二级直接显示该册已有模型卡片，不展示章节与知识主题目录。
 */
export default function TextbookPage() {
  useDocumentTitle(`按教材学习 · ${PLATFORM_TITLE}`)
  const [searchParams] = useSearchParams()
  const edition = getEdition()
  const volumes = getVolumes()
  const volume = getVolume(searchParams.get('volume') ?? '')
  const resources = volume ? getVolumeResources(volume.id) : []
  const formal = resources.filter((r) => !r.isTesting)
  const testing = resources.filter((r) => r.isTesting)
  const disciplinePath = `/${TEXTBOOK_DISCIPLINE_ID}`

  return (
    <section className="pl-section pl-tb">
      <nav className="pl-tb-nav" aria-label="导航方式">
        <Link className="pl-tb-nav-link" to={disciplinePath}>← 返回物理学科</Link>
        {volume ? (
          <Link className="pl-tb-nav-link" to={TEXTBOOK_ENTRY_PATH}>选择其他册次</Link>
        ) : null}
        <Link className="pl-tb-nav-link subtle" to={disciplinePath}>按知识领域学习</Link>
      </nav>

      {volume ? (
        <>
          <div className="pl-title-row">
            <h1 className="pl-title">{volume.title} · 已有互动模型</h1>
            <span className={`pl-tb-verify ${volume.verification}`}>{VERIFY_TEXT[volume.verification]}</span>
          </div>
          <p className="pl-lead">
            教材版本：{edition.title}。以下模型按现有教材映射归入本册，点击卡片直接进入原有模型页面。
          </p>
          {volume.verification === 'unverified' ? (
            <div className="pl-tb-notice">
              该册教材目录尚待纸质核定，以下仅列出现有映射已有依据的现有资源，不代表完整教材内容。
            </div>
          ) : null}

          {resources.length > 0 ? (
            <>
              <h2 className="pl-tb-h2">正式可用模型（{formal.length}）</h2>
              {formal.length > 0 ? (
                <div className="pl-grid pl-tb-model-grid">
                  {formal.map((r) => (
                    <ModelCard key={r.module.id} resource={r} volumeId={volume.id} />
                  ))}
                </div>
              ) : (
                <p className="pl-tb-empty">该册暂无正式可用模型，保留教材位置。</p>
              )}

              {testing.length > 0 ? (
                <>
                  <h2 className="pl-tb-h2">测试中资源（{testing.length}，不计正式可用）</h2>
                  <div className="pl-grid pl-tb-model-grid">
                    {testing.map((r) => (
                      <ModelCard key={r.module.id} resource={r} volumeId={volume.id} />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <p className="pl-tb-empty">
              该册暂无已有映射依据的现有模型，保留教材位置，不生成虚假模型入口。
            </p>
          )}
        </>
      ) : (
        <>
          <div className="pl-title-row">
            <h1 className="pl-title">按教材学习 · 选择册次</h1>
          </div>
          <p className="pl-lead">教材版本：{edition.title}。选择册次后直接查看该册已有模型。</p>
          <div className="pl-grid pl-home-volumes">
            {volumes.map((v) => {
              const list = getVolumeResources(v.id)
              const open = list.filter((r) => !r.isTesting).length
              const test = list.filter((r) => r.isTesting).length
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
                    {open} 个可用模型{test > 0 ? ` · ${test} 项测试中资源` : ''}
                  </p>
                  <span className="pl-home-volume-go">查看本册模型 →</span>
                </Link>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

function ModelCard({ resource, volumeId }: { resource: VolumeResource; volumeId: string }) {
  const { module, path, isTesting, kind, level, mode } = resource
  return (
    <Link
      className={`pl-card pl-tb-model-card${isTesting ? ' testing' : ''}`}
      to={path}
      state={{ from: 'textbook', volumeId }}
    >
      <div className="pl-card-head">
        <h3 className="pl-card-title">{module.title}</h3>
        <span className={isTesting ? 'pl-tb-card-status testing' : 'pl-tb-card-status'}>
          {isTesting ? '测试中' : '正式可用'}
        </span>
      </div>
      <p className="pl-card-desc">{module.description}</p>
      <p className="pl-tb-card-meta">
        <span>{KIND_TEXT[kind]}</span>
        <span className={`pl-tb-level ${level}`}>{LEVEL_TEXT[level]}</span>
        {mode ? <span>{mode}</span> : null}
      </p>
      <span className="pl-home-volume-go">
        {isTesting ? '查看测试中资源 →' : '进入模型 →'}
      </span>
    </Link>
  )
}
