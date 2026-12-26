/**
 * 阶段 F2c —— 桌面端知识关系可视化
 *
 * 策略：八主题总览 + 选中节点局部分层关系图 + 全部关系清单。
 * 不将 45 节点 63 边一次性叠成线团；所有节点与关系均可通过界面访问。
 * AND 汇合点为纯展示元素（data-f2c="and-junction"），不计入 45 个知识节点。
 */

import { KNOWLEDGE_EDGES, KNOWLEDGE_NODES } from '../knowledge/knowledgeGraphData'
import type { KnowledgeNode, KnowledgeNodeId } from '../knowledge/types'
import {
  NODE_BY_ID,
  RELATION_LEGEND,
  STATUS_LABEL,
  andGroupsOf,
  describeEdge,
  relationsOf,
  shortId,
} from './knowledgeView'

export function RelationLegend() {
  return (
    <div className="tlm-legend" data-f2c="relation-legend">
      <h4>关系图例</h4>
      <ul>
        {RELATION_LEGEND.map(item => (
          <li key={item.type} data-f2c="legend-item" data-relation-type={item.type}>
            <span className={`tlm-legend-line tlm-line-${item.type}`} aria-hidden="true" />
            <strong>{item.marker} {item.label}</strong>
            <span>{item.direction} · {item.lineStyle}</span>
            <small>{item.description}</small>
          </li>
        ))}
      </ul>
      <p className="tlm-hint">
        「AND 共同成立」表示多个前置知识需同时具备；AND 汇合点仅是展示元素，不计入 45 个知识节点。
      </p>
    </div>
  )
}

interface Props {
  readonly selected: KnowledgeNode | null
  readonly visibleNodes: readonly KnowledgeNode[]
  readonly onSelectNode: (id: KnowledgeNodeId) => void
}

interface RowItem {
  readonly id: string
  readonly edgeIds: readonly string[]
  readonly label: string
  readonly sub: string
  readonly andGroup: boolean
  readonly groupId?: string
}

function edgeLineType(type: string): string {
  return type
}

/** 局部关系分层图：左（来源/前置）→ 中（选中节点）→ 右（后续/应用） */
function LocalRelationGraph({
  selected,
  onSelectNode,
}: {
  selected: KnowledgeNode
  onSelectNode: (id: KnowledgeNodeId) => void
}) {
  const rels = relationsOf(selected.id)
  const incoming = rels.incoming
  const outgoing = rels.outgoing
  const other = rels.other

  const leftRows: RowItem[] = []
  const seenLeft = new Set<string>()
  const leftAndGroups = andGroupsOf(incoming)
  const groupedEdgeIds = new Set(leftAndGroups.flatMap(g => g.edges.map(e => e.id)))
  for (const edge of incoming) {
    if (groupedEdgeIds.has(edge.id)) continue
    const key = `${edge.sources.join('+')}|${edge.type}`
    if (seenLeft.has(key)) continue
    seenLeft.add(key)
    leftRows.push({
      id: key,
      edgeIds: [edge.id],
      label: edge.sources.map(s => NODE_BY_ID.get(s)?.name ?? s).join(' ＋ '),
      sub: `${edge.sources.map(s => shortId(s)).join('+')} ${describeEdge(edge).directionText} ${edge.type}`,
      andGroup: false,
    })
  }
  for (const group of leftAndGroups) {
    leftRows.push({
      id: group.groupId,
      edgeIds: group.edges.map(e => e.id),
      label: group.edges.map(e => e.sources.map(s => NODE_BY_ID.get(s)?.name ?? s).join(' ＋ ')).join(' / '),
      sub: `AND 共同成立 · ${group.groupId}`,
      andGroup: true,
      groupId: group.groupId,
    })
  }

  const rightRows: RowItem[] = []
  const seenRight = new Set<string>()
  for (const edge of outgoing) {
    const key = `${edge.target}|${edge.type}`
    if (seenRight.has(key)) continue
    seenRight.add(key)
    rightRows.push({
      id: key,
      edgeIds: [edge.id],
      label: NODE_BY_ID.get(edge.target)?.name ?? edge.target,
      sub: `${describeEdge(edge).directionText} ${shortId(edge.target)} · ${edge.type}`,
      andGroup: edge.combinator === 'AND',
      groupId: edge.groupId,
    })
  }

  const rowCount = Math.max(3, leftRows.length, rightRows.length, other.length)
  const rowHeight = 62
  const height = Math.max(240, 60 + rowCount * rowHeight)
  const centerY = height / 2
  const boxW = 176
  const boxH = 44
  const leftX = 16
  const centerX = 350
  const rightX = 684
  const junctionX = 300
  const rightJunctionX = 640

  const rowY = (i: number) => 56 + i * rowHeight

  return (
    <div className="tlm-local-graph" data-f2c="local-graph" data-node-id={selected.id}>
      <div className="tlm-local-head">
        <h4>选中节点局部关系图</h4>
        <span className="tlm-hint">分层展开：来源/前置 → 当前节点 → 后续/应用；对比与操作步骤见下方清单</span>
      </div>
      <svg
        className="tlm-graph-svg"
        viewBox={`0 0 880 ${height}`}
        role="img"
        aria-label={`${selected.id} ${selected.name} 的局部知识关系图`}
        data-f2c="graph-svg"
      >
        <defs>
          <marker id="tlm-arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
          </marker>
          <marker id="tlm-arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </marker>
        </defs>

        <text x={leftX} y="26" className="tlm-svg-col-title">前置 / 依据来源</text>
        <text x={centerX} y="26" className="tlm-svg-col-title">选中知识点</text>
        <text x={rightX} y="26" className="tlm-svg-col-title">后续 / 应用指向</text>

        {/* 选中节点 */}
        <g className="tlm-svg-node tlm-svg-node-focus" onClick={() => onSelectNode(selected.id)}
           style={{ cursor: 'pointer' }} data-f2c="graph-focus-node">
          <rect x={centerX} y={centerY - boxH / 2} width={boxW} height={boxH} rx="8" />
          <text x={centerX + 8} y={centerY - 4} className="tlm-svg-node-id">{selected.id}</text>
          <text x={centerX + 8} y={centerY + 14} className="tlm-svg-node-name">
            {selected.name.length > 11 ? selected.name.slice(0, 10) + '…' : selected.name}
          </text>
        </g>

        {/* 左侧来源 → 汇合/选中 */}
        {leftRows.map((row, i) => {
          const y = rowY(i) + boxH / 2
          const primary = KNOWLEDGE_EDGES.find(e => e.id === row.edgeIds[0])
          const lineType = edgeLineType(primary?.type ?? 'prerequisite')
          return (
            <g key={row.id} data-f2c="graph-left-row" data-and={row.andGroup ? 'true' : 'false'}>
              {row.andGroup ? (
                <>
                  <line x1={leftX + boxW} y1={y} x2={junctionX} y2={centerY}
                    className={`tlm-svg-line tlm-svg-${lineType}`} />
                  <circle cx={junctionX} cy={centerY} r="11" className="tlm-svg-and" data-f2c="and-junction" />
                  <text x={junctionX} y={centerY + 4} textAnchor="middle" className="tlm-svg-and-text">AND</text>
                  <line x1={junctionX + 11} y1={centerY} x2={centerX} y2={centerY}
                    className={`tlm-svg-line tlm-svg-${lineType}`} markerEnd="url(#tlm-arrow-solid)" />
                </>
              ) : (
                <line x1={leftX + boxW} y1={y} x2={centerX} y2={centerY}
                  className={`tlm-svg-line tlm-svg-${lineType}`}
                  markerEnd={lineType === 'contrasts' ? undefined
                    : lineType === 'applies' ? 'url(#tlm-arrow-open)' : 'url(#tlm-arrow-solid)'} />
              )}
              <g className="tlm-svg-node" onClick={() => {
                const firstSource = primary?.sources[0]
                if (firstSource && NODE_BY_ID.has(firstSource)) onSelectNode(firstSource)
              }} style={{ cursor: 'pointer' }}>
                <rect x={leftX} y={rowY(i)} width={boxW} height={boxH} rx="8" />
                <text x={leftX + 8} y={rowY(i) + 16} className="tlm-svg-node-id">
                  {row.sub.slice(0, 22)}
                </text>
                <text x={leftX + 8} y={rowY(i) + 34} className="tlm-svg-node-name">
                  {row.label.length > 11 ? row.label.slice(0, 10) + '…' : row.label}
                </text>
              </g>
            </g>
          )
        })}

        {/* 选中 → 右侧后续/应用 */}
        {rightRows.map((row, i) => {
          const y = rowY(i) + boxH / 2
          const primary = KNOWLEDGE_EDGES.find(e => e.id === row.edgeIds[0])
          const lineType = edgeLineType(primary?.type ?? 'applies')
          return (
            <g key={row.id} data-f2c="graph-right-row" data-and={row.andGroup ? 'true' : 'false'}>
              {row.andGroup ? (
                <>
                  <line x1={centerX + boxW} y1={centerY} x2={rightJunctionX} y2={centerY}
                    className={`tlm-svg-line tlm-svg-${lineType}`} />
                  <circle cx={rightJunctionX} cy={centerY} r="11" className="tlm-svg-and" data-f2c="and-junction" />
                  <text x={rightJunctionX} y={centerY + 4} textAnchor="middle" className="tlm-svg-and-text">AND</text>
                  <line x1={rightJunctionX + 11} y1={centerY} x2={rightX} y2={y}
                    className={`tlm-svg-line tlm-svg-${lineType}`} markerEnd="url(#tlm-arrow-solid)" />
                </>
              ) : (
                <line x1={centerX + boxW} y1={centerY} x2={rightX} y2={y}
                  className={`tlm-svg-line tlm-svg-${lineType}`}
                  markerEnd={lineType === 'contrasts' ? undefined
                    : lineType === 'applies' ? 'url(#tlm-arrow-open)' : 'url(#tlm-arrow-solid)'} />
              )}
              <g className="tlm-svg-node" onClick={() => onSelectNode(primary?.target ?? selected.id)}
                 style={{ cursor: 'pointer' }}>
                <rect x={rightX} y={rowY(i)} width={boxW} height={boxH} rx="8" />
                <text x={rightX + 8} y={rowY(i) + 16} className="tlm-svg-node-id">{row.sub.slice(0, 22)}</text>
                <text x={rightX + 8} y={rowY(i) + 34} className="tlm-svg-node-name">
                  {row.label.length > 11 ? row.label.slice(0, 10) + '…' : row.label}
                </text>
              </g>
            </g>
          )
        })}

        {leftRows.length === 0 && (
          <text x={leftX + 8} y={centerY + 4} className="tlm-svg-empty">无入向关系</text>
        )}
        {rightRows.length === 0 && (
          <text x={rightX + 8} y={centerY + 4} className="tlm-svg-empty">无出向关系</text>
        )}
      </svg>

      <div className="tlm-local-edge-list" data-f2c="local-edge-list">
        {[...rels.incoming, ...rels.outgoing, ...rels.other].map(edge => {
          const desc = describeEdge(edge)
          return (
            <button
              key={edge.id}
              type="button"
              className={`tlm-edge-chip tlm-edge-${edge.type}`}
              data-f2c="edge-chip"
              data-edge-id={edge.id}
              onClick={() => {
                const next = KNOWLEDGE_EDGES.find(e => e.id === edge.id)
                const pick = next && !next.sources.includes(selected.id) ? next.sources[0] : next?.target
                if (pick && NODE_BY_ID.has(pick)) onSelectNode(pick)
              }}
            >
              <span>{desc.directionText} {desc.fromText} → {NODE_BY_ID.get(edge.target)?.name ?? edge.target}</span>
              <small>{edge.label}{edge.dStepRefs?.length ? ` · 步骤 ${edge.dStepRefs.length} 项` : ''}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function KnowledgeGraphDesktop({
  selected,
  visibleNodes,
  onSelectNode,
}: Props) {
  return (
    <div className="tlm-desktop" data-f2c="desktop-view">
      <RelationLegend />
      <div className="tlm-topic-grid" data-f2c="topic-overview">
        {visibleNodes.length === 0 && (
          <p className="tlm-empty" data-f2c="no-result">没有符合搜索或筛选条件的知识点，请清除条件后重试。</p>
        )}
        {visibleNodes.map(node => (
          <button
            key={node.id}
            type="button"
            className={`tlm-node-card ${selected?.id === node.id ? 'tlm-node-card-active' : ''}`}
            onClick={() => onSelectNode(node.id)}
            data-f2c="node-card"
            data-node-id={node.id}
            data-status={node.implementationStatus}
          >
            <span className="tlm-node-card-top">
              <strong>{node.id}</strong>
              <span className={`tlm-status tlm-status-${node.implementationStatus}`}>
                {STATUS_LABEL[node.implementationStatus]}
              </span>
            </span>
            <span className="tlm-node-card-name">{node.name}</span>
            <span className="tlm-node-card-sub">{node.topic} · 阶段 {node.originalStage}</span>
          </button>
        ))}
      </div>

      {selected && <LocalRelationGraph selected={selected} onSelectNode={onSelectNode} />}

      <details className="tlm-all-edges" data-f2c="all-edges">
        <summary>全部 {KNOWLEDGE_EDGES.length} 条关系清单（含 AND 组与实验步骤依据）</summary>
        <ul>
          {KNOWLEDGE_EDGES.map(edge => {
            const desc = describeEdge(edge)
            return (
              <li key={edge.id} data-f2c="all-edge-row" data-edge-id={edge.id} data-type={edge.type}>
                <div className="tlm-rel-head">
                  <span className="tlm-rel-type">{edge.type}</span>
                  <span className="tlm-rel-dir">{desc.directionText}</span>
                  {desc.andGroup && <span className="tlm-and-badge" data-f2c="and-badge">AND 共同成立</span>}
                </div>
                <p>{desc.fromText} → {NODE_BY_ID.get(edge.target)?.name ?? edge.target}（{edge.target}）</p>
                <p className="tlm-muted">{edge.label}｜依据：{edge.evidence}</p>
                {edge.dStepRefs && edge.dStepRefs.length > 0 && (
                  <p className="tlm-muted" data-f2c="procedure-steps">实验步骤：{edge.dStepRefs.join(' → ')}</p>
                )}
                <div className="tlm-rel-links">
                  {[...edge.sources, edge.target].map(id => (
                    <button
                      key={id}
                      type="button"
                      className="tlm-node-link"
                      data-f2c="node-link"
                      data-node-id={id}
                      onClick={() => onSelectNode(id)}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      </details>
      <p className="tlm-hint" data-f2c="node-count-note">
        共 {KNOWLEDGE_NODES.length} 个知识节点 · {KNOWLEDGE_EDGES.length} 条关系边；搜索与筛选仅改变显示。
      </p>
    </div>
  )
}

export default KnowledgeGraphDesktop
