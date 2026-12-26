/**
 * 阶段 F2c —— 知识节点详情面板
 *
 * 仅展示 F2a 冻结字段与派生关系，不虚构来源、不伪造实现、
 * 不提供测量数据写入入口；实验阶段跳转受 F1 门禁约束。
 */

import {
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
} from '../knowledge/knowledgeGraphData'
import type {
  KnowledgeNode,
  KnowledgeNodeId,
  KnowledgeStage,
  RelationType,
} from '../knowledge/types'
import {
  NODE_BY_ID,
  RELATION_LABEL,
  STATUS_LABEL,
  TOPIC_BY_ID,
  conditionsOf,
  describeEdge,
  experimentStagesOf,
  jumpPermission,
  pendingOf,
  relationsOf,
  sourcesOf,
} from './knowledgeView'

const STAGE_TITLE: Readonly<Record<KnowledgeStage, string>> = {
  1: '认识实验与器材',
  2: '器材选择与装置搭建',
  3: '实验操作流程',
  4: '纸带测量与数据处理',
  5: '现象与规律探索',
  6: '误差、安全与总结',
}

interface Props {
  readonly node: KnowledgeNode | null
  readonly experimentFinished: boolean
  readonly onSelectNode: (id: KnowledgeNodeId) => void
  readonly onJumpToStage: (stage: KnowledgeStage) => void
  readonly onClose?: () => void
  readonly variant?: 'desktop' | 'drawer'
}

function NodeLink({
  id,
  onSelectNode,
}: {
  id: KnowledgeNodeId
  onSelectNode: (id: KnowledgeNodeId) => void
}) {
  const target = NODE_BY_ID.get(id)
  return (
    <button
      type="button"
      className="tlm-node-link"
      onClick={() => onSelectNode(id)}
      data-f2c="node-link"
      data-node-id={id}
    >
      <span className="tlm-node-link-id">{id}</span>
      <span>{target ? target.name : '未知节点'}</span>
    </button>
  )
}

function RelationRow({
  edge,
  node,
  onSelectNode,
}: {
  edge: (typeof KNOWLEDGE_EDGES)[number]
  node: KnowledgeNode
  onSelectNode: (id: KnowledgeNodeId) => void
}) {
  const desc = describeEdge(edge)
  const relatedIds = edge.sources.includes(node.id)
    ? edge.sources.filter(id => id !== node.id).concat(edge.target)
    : edge.sources
  return (
    <li className={`tlm-rel-row tlm-rel-${edge.type}`} data-f2c="relation-row" data-edge-id={edge.id}>
      <div className="tlm-rel-head">
        <span className="tlm-rel-type">{RELATION_LABEL[edge.type as RelationType]}</span>
        <span className="tlm-rel-dir">{desc.directionText}</span>
        {edge.combinator === 'AND' && (
          <span className="tlm-and-badge" data-f2c="and-badge">
            AND 共同成立{edge.groupId ? ` · ${edge.groupId}` : ''}
          </span>
        )}
      </div>
      <p className="tlm-rel-path">
        {desc.fromText} <strong>{desc.directionText}</strong>{' '}
        {NODE_BY_ID.get(edge.target)?.name ?? edge.target}（{edge.target}）
      </p>
      <p className="tlm-rel-label">说明：{edge.label}</p>
      {edge.evidence && <p className="tlm-rel-evidence">依据：{edge.evidence}</p>}
      {edge.dStepRefs && edge.dStepRefs.length > 0 && (
        <p className="tlm-rel-steps" data-f2c="procedure-steps">
          实验步骤依据：{edge.dStepRefs.join(' → ')}
        </p>
      )}
      <div className="tlm-rel-links">
        {relatedIds.map(id => (
          <NodeLink key={id} id={id} onSelectNode={onSelectNode} />
        ))}
      </div>
    </li>
  )
}

export function KnowledgeDetailPanel({
  node,
  experimentFinished,
  onSelectNode,
  onJumpToStage,
  onClose,
  variant = 'desktop',
}: Props) {
  if (!node) {
    return (
      <section className="tlm-detail tlm-detail-empty" data-f2c="detail-panel" data-variant={variant}>
        <h3>知识节点详情</h3>
        <p>请选择左侧主题中的任一知识点，查看概念、关系、依据与可跳转的实验阶段。</p>
      </section>
    )
  }

  const topic = TOPIC_BY_ID.get(node.topic)
  const rels = relationsOf(node.id)
  const conditions = conditionsOf(node)
  const pending = pendingOf(node)
  const sources = sourcesOf(node)
  const stages = experimentStagesOf(node)
  const isCard = node.implementationStatus === 'card'
  const isNotPlanned = node.implementationStatus === 'not-planned'

  return (
    <section
      className="tlm-detail"
      data-f2c="detail-panel"
      data-variant={variant}
      data-node-id={node.id}
    >
      <div className="tlm-detail-bar">
        <div>
          <p className="tlm-eyebrow">知识详情 · {node.id} · 原始行序 {node.sourceOrder}/45</p>
          <h3>{node.name}</h3>
        </div>
        {onClose && (
          <button
            type="button"
            className="tlm-btn"
            onClick={onClose}
            data-f2c="detail-close"
            aria-label="关闭详情"
          >
            收起
          </button>
        )}
      </div>

      <dl className="tlm-meta">
        <div><dt>主题</dt><dd>{topic ? `${topic.id} ${topic.label}` : node.topic}</dd></div>
        <div><dt>原始实验阶段</dt><dd>阶段 {node.originalStage}</dd></div>
        <div>
          <dt>相关实验阶段</dt>
          <dd>
            {stages.length ? stages.map(s => `阶段 ${s}`).join(' / ') : '无'}
            <small className="tlm-muted">（相关阶段原始记录：{node.relatedExperimentStages || '空'}）</small>
          </dd>
        </div>
        <div><dt>规划纳入</dt><dd>{node.plannedInclusion === 'included' ? '纳入当前版本' : '不纳入对应交互'}</dd></div>
        <div>
          <dt>实现状态</dt>
          <dd>
            <span className={`tlm-status tlm-status-${node.implementationStatus}`} data-f2c="status-badge">
              {STATUS_LABEL[node.implementationStatus]}
            </span>
          </dd>
        </div>
        <div><dt>地图位置</dt><dd>{node.mapPosition}</dd></div>
      </dl>

      {node.plannedDecisionNote && node.plannedDecisionNote !== '—' && (
        <p className="tlm-note" data-f2c="planned-note">规划说明：{node.plannedDecisionNote}</p>
      )}
      {isCard && (
        <p className="tlm-boundary-note" data-f2c="card-only-note">
          逐差法仅作为知识卡片呈现，不提供交互计算器。
        </p>
      )}
      {isNotPlanned && (
        <p className="tlm-boundary-note" data-f2c="not-planned-note">
          {node.statusNote}（不注入随机误差扰动，不修改学生读数）
        </p>
      )}

      <div className="tlm-block">
        <h4>概念说明与教学边界</h4>
        <p>{node.conceptNote}</p>
        {node.originalTeachingContent && (
          <p className="tlm-muted">原始教学内容：{node.originalTeachingContent}</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>已覆盖内容 / 尚缺内容</h4>
        {node.implementedContent && (
          <p data-f2c="implemented-content">已实现：{node.implementedContent}</p>
        )}
        {node.missingContent ? (
          <p data-f2c="missing-content">尚缺：{node.missingContent}</p>
        ) : (
          <p className="tlm-muted">按当前核查口径无单独尚缺条目；核查说明：{node.statusNote}</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>适用条件</h4>
        {node.applicabilityConditions && node.applicabilityConditions.length > 0 && (
          <p className="tlm-muted">关联条件编号：{node.applicabilityConditions.join('、')}</p>
        )}
        {conditions.length > 0 ? (
          <ul>
            {conditions.map(item => (
              <li key={item.id} data-f2c="applicability">
                <strong>{item.title}：</strong>{item.statement}（条件：{item.condition}）
              </li>
            ))}
          </ul>
        ) : (
          <p className="tlm-muted">无额外适用条件条目。</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>前置知识（学习前置，不作为实验门禁）</h4>
        {node.prerequisites.length > 0 ? (
          <ul className="tlm-prereq-list">
            {node.prerequisites.map(group => (
              <li key={group.edgeId} data-f2c="prerequisite-group">
                {group.combinator === 'AND' ? (
                  <span className="tlm-and-badge" data-f2c="and-badge">AND 共同成立</span>
                ) : null}{' '}
                {group.sources.map(source => (
                  <NodeLink key={source} id={source} onSelectNode={onSelectNode} />
                ))}
                <span className="tlm-muted">（{group.edgeId}）</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tlm-muted">无已登记学习前置。</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>后续关联知识</h4>
        {rels.outgoing.length > 0 ? (
          <ul className="tlm-follow-list">
            {rels.outgoing.map(edge => (
              <li key={edge.id} data-f2c="follow-edge">
                <span className="tlm-rel-type">{RELATION_LABEL[edge.type]}</span>
                {edge.combinator === 'AND' && <span className="tlm-and-badge">AND</span>}{' '}
                <NodeLink id={edge.target} onSelectNode={onSelectNode} />
                <span className="tlm-muted"> · {edge.label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tlm-muted">无指向其他节点的关系边。</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>其他关系及类型（共 {KNOWLEDGE_EDGES.filter(e => e.sources.includes(node.id) || e.target === node.id).length} 条）</h4>
        {[...rels.incoming, ...rels.outgoing, ...rels.other].length > 0 ? (
          <ul className="tlm-rel-list">
            {[...rels.incoming, ...rels.outgoing, ...rels.other].map(edge => (
              <RelationRow key={edge.id} edge={edge} node={node} onSelectNode={onSelectNode} />
            ))}
          </ul>
        ) : (
          <p className="tlm-muted">该节点暂未登记关系边。</p>
        )}
      </div>

      <div className="tlm-block">
        <h4>来源依据（不虚构页码或说明书）</h4>
        {sources.length > 0 ? (
          <ul>
            {sources.map(entry => (
              <li key={entry.ref} data-f2c="source-ref">
                <strong>{entry.ref}</strong> · {entry.title}（{entry.kind}）
              </li>
            ))}
          </ul>
        ) : (
          <p className="tlm-muted" data-f2c="no-source-ref">原始来源无 R 编号；保留此事实，不虚构来源。</p>
        )}
        {node.sources.codeEvidence.length > 0 && (
          <p className="tlm-muted">代码依据：{node.sources.codeEvidence.join('、')}</p>
        )}
        {node.sources.testEvidence.length > 0 && (
          <p className="tlm-muted">验证依据：{node.sources.testEvidence.join('、')}</p>
        )}
        <p className="tlm-muted">原始资料编号：{node.sources.abSources.length ? node.sources.abSources.join('、') : '无'}</p>
      </div>

      <div className="tlm-block">
        <h4>待核实事项（保留待核实标识）</h4>
        {pending.length > 0 ? (
          <ul>
            {pending.map((item, i) => (
              <li key={`${item.id}-${i}`} data-f2c="pending-item">
                <span className="tlm-pending-badge">待核实</span> {item.item} · {item.boundary}
              </li>
            ))}
          </ul>
        ) : (
          <p className="tlm-muted">该节点无具体设备待核实条目。</p>
        )}
      </div>

      <div className="tlm-block tlm-jump-block">
        <h4>相关实验阶段跳转（遵守既有门禁）</h4>
        {stages.length > 0 ? (
          <div className="tlm-jump-list">
            {stages.map(stage => {
              const perm = jumpPermission(stage, experimentFinished)
              return (
                <div key={stage} className="tlm-jump-item">
                  <button
                    type="button"
                    className="tlm-btn"
                    disabled={!perm.allowed}
                    onClick={() => perm.allowed && onJumpToStage(stage)}
                    data-f2c="jump-stage"
                    data-target-stage={stage}
                    data-allowed={perm.allowed ? 'true' : 'false'}
                  >
                    进入阶段 {stage}：{STAGE_TITLE[stage]}
                  </button>
                  {!perm.allowed && (
                    <p className="tlm-lock-hint" data-f2c="jump-locked">{perm.reason}</p>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="tlm-muted">本节点无实验阶段跳转入口。</p>
        )}
        <p className="tlm-muted">
          当前浏览 {KNOWLEDGE_NODES.length} 个知识点；跳转不会确认实验步骤或学生读数。
        </p>
      </div>
    </section>
  )
}

export default KnowledgeDetailPanel
