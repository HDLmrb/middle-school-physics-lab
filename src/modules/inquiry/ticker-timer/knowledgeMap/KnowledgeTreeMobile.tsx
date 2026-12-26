/**
 * 阶段 F2c —— 平板/手机端分层知识树与简化关系列表
 *
 * 不是缩小版桌面图谱：八主题展开收起、节点分组浏览、关系逐跳查看。
 * 知识点可具有多关系网络，故在节点下显式列出前置/后续/其他关系，
 * 不把多关系错误简化为唯一父节点的知识树。
 */

import { KNOWLEDGE_TOPICS } from '../knowledge/knowledgeGraphData'
import type { KnowledgeNode, KnowledgeNodeId, KnowledgeTopic } from '../knowledge/types'
import {
  NODE_BY_ID,
  RELATION_LABEL,
  STATUS_LABEL,
  describeEdge,
  relationsOf,
} from './knowledgeView'

interface Props {
  readonly mode: 'tablet' | 'mobile'
  readonly visibleNodes: readonly KnowledgeNode[]
  readonly expandedTopics: ReadonlySet<KnowledgeTopic>
  readonly onToggleTopic: (topic: KnowledgeTopic) => void
  readonly selected: KnowledgeNode | null
  readonly onSelectNode: (id: KnowledgeNodeId) => void
}

function SimplifiedRelations({
  selected,
  onSelectNode,
}: {
  selected: KnowledgeNode
  onSelectNode: (id: KnowledgeNodeId) => void
}) {
  const rels = relationsOf(selected.id)
  const all = [...rels.incoming, ...rels.outgoing, ...rels.other]
  return (
    <section className="tlm-simple-graph" data-f2c="simplified-relations" data-node-id={selected.id}>
      <h4>简化关系图 · {selected.id} {selected.name}</h4>
      {all.length === 0 ? (
        <p className="tlm-hint">该节点无已登记关系边。</p>
      ) : (
        <ul>
          {all.map(edge => {
            const desc = describeEdge(edge)
            const related = [...edge.sources, edge.target].filter(id => id !== selected.id)
            return (
              <li key={edge.id} className={`tlm-simple-rel tlm-rel-${edge.type}`}
                  data-f2c="edge-chip" data-edge-id={edge.id} data-type={edge.type}>
                <div className="tlm-rel-head">
                  <span className="tlm-rel-type">{RELATION_LABEL[edge.type]}</span>
                  <span className="tlm-rel-dir">{desc.directionText}</span>
                  {desc.andGroup && <span className="tlm-and-badge" data-f2c="and-badge">AND 共同成立</span>}
                </div>
                <p className="tlm-rel-path">{desc.fromText} → {NODE_BY_ID.get(edge.target)?.name ?? edge.target}</p>
                <p className="tlm-muted">{edge.label}</p>
                {edge.dStepRefs && edge.dStepRefs.length > 0 && (
                  <p className="tlm-muted" data-f2c="procedure-steps">实验步骤：{edge.dStepRefs.join(' → ')}</p>
                )}
                <div className="tlm-rel-links">
                  {related.map(id => (
                    <button
                      key={id}
                      type="button"
                      className="tlm-node-link"
                      data-f2c="node-link"
                      data-node-id={id}
                      onClick={() => onSelectNode(id)}
                    >
                      {id} {NODE_BY_ID.get(id)?.name ?? ''}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function KnowledgeTreeMobile({
  mode,
  visibleNodes,
  expandedTopics,
  onToggleTopic,
  selected,
  onSelectNode,
}: Props) {
  return (
    <div className={`tlm-tree tlm-tree-${mode}`} data-f2c="tree-view" data-mode={mode}>
      {mode === 'tablet' && (
        <div className="tlm-topic-tabs" data-f2c="topic-tabs">
          {KNOWLEDGE_TOPICS.map(topic => {
            const count = visibleNodes.filter(n => n.topic === topic.id).length
            const active = expandedTopics.has(topic.id)
            return (
              <button
                key={topic.id}
                type="button"
                className={`tlm-topic-tab ${active ? 'tlm-topic-tab-active' : ''}`}
                aria-expanded={active}
                onClick={() => onToggleTopic(topic.id)}
                data-f2c="topic-toggle"
                data-topic-id={topic.id}
              >
                {topic.id} {topic.label}（{count}）
              </button>
            )
          })}
        </div>
      )}

      {KNOWLEDGE_TOPICS.map(topic => {
        const nodes = visibleNodes.filter(node => node.topic === topic.id)
        const expanded = expandedTopics.has(topic.id)
        return (
          <section key={topic.id} className="tlm-tree-group" data-f2c="topic-group" data-topic-id={topic.id}>
            <button
              type="button"
              className="tlm-tree-group-head"
              aria-expanded={expanded}
              onClick={() => onToggleTopic(topic.id)}
              data-f2c="topic-toggle"
              data-topic-id={topic.id}
            >
              <span className="tlm-tree-caret" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
              <span className="tlm-tree-topic-label">{topic.id} {topic.label}</span>
              <span className="tlm-tree-count">{nodes.length} 条</span>
            </button>
            {expanded && (
              <ul className="tlm-tree-nodes">
                {nodes.length === 0 && (
                  <li className="tlm-hint" data-f2c="topic-empty">本主题在当前筛选下无匹配知识点。</li>
                )}
                {nodes.map(node => (
                  <li key={node.id}>
                    <button
                      type="button"
                      className={`tlm-tree-node ${selected?.id === node.id ? 'tlm-tree-node-active' : ''}`}
                      onClick={() => onSelectNode(node.id)}
                      data-f2c="node-card"
                      data-node-id={node.id}
                      data-status={node.implementationStatus}
                    >
                      <span className="tlm-tree-node-id">{node.id}</span>
                      <span className="tlm-tree-node-name">{node.name}</span>
                      <span className={`tlm-status tlm-status-${node.implementationStatus}`}>
                        {STATUS_LABEL[node.implementationStatus]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}

      {visibleNodes.length === 0 && (
        <p className="tlm-empty" data-f2c="no-result">没有符合搜索或筛选条件的知识点，请清除条件后重试。</p>
      )}

      {mode === 'tablet' && selected && (
        <SimplifiedRelations selected={selected} onSelectNode={onSelectNode} />
      )}
    </div>
  )
}

export default KnowledgeTreeMobile
