/**
 * 阶段 F2c —— 知识地图展示层纯函数适配
 *
 * 只读消费 F2a 冻结数据（KNOWLEDGE_NODES / KNOWLEDGE_EDGES / KNOWLEDGE_TOPICS /
 * SOURCE_INDEX / APPLICABILITY_CONDITIONS / PENDING_VERIFICATION_ITEMS）。
 * 不建立第二套节点或关系数据；不持有测量状态；不将知识前置转换为实验门禁。
 */

import {
  APPLICABILITY_CONDITIONS,
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  KNOWLEDGE_TOPICS,
  PENDING_VERIFICATION_ITEMS,
  SOURCE_INDEX,
} from '../knowledge/knowledgeGraphData'
import type {
  ApplicabilityCondition,
  ImplementationStatus,
  KnowledgeEdge,
  KnowledgeNode,
  KnowledgeNodeId,
  KnowledgeStage,
  KnowledgeTopic,
  PendingVerificationItem,
  RelationType,
  SourceEntry,
} from '../knowledge/types'

export const STATUS_LABEL: Readonly<Record<ImplementationStatus, string>> = {
  implemented: '完整实现',
  partial: '部分实现',
  unimplemented: '尚未实现',
  card: '仅知识卡片',
  'not-planned': '明确不做交互',
  'pending-verification': '待核实',
}

export const RELATION_LABEL: Readonly<Record<RelationType, string>> = {
  prerequisite: '学习前置',
  derives: '定义/公式推导',
  applies: '应用指向',
  contrasts: '无向对比',
  procedure: '实验操作顺序',
}

/** 五类关系图例：方向、线型与文字三重区分，不依赖颜色 */
export const RELATION_LEGEND: readonly {
  type: RelationType
  label: string
  direction: string
  lineStyle: string
  marker: string
  description: string
}[] = [
  {
    type: 'prerequisite',
    label: '学习前置',
    direction: '有向',
    lineStyle: '实线',
    marker: '→',
    description: '先修知识指向后续知识，仅为学习前置，不是实验操作门禁',
  },
  {
    type: 'derives',
    label: '定义/公式推导',
    direction: '有向',
    lineStyle: '双线',
    marker: '⇒',
    description: '存在明确物理定义、公式或逻辑推导依据',
  },
  {
    type: 'applies',
    label: '应用指向',
    direction: '有向',
    lineStyle: '点线',
    marker: '▷',
    description: '知识或规则指向具体使用场景；设备分支不合并为 AND',
  },
  {
    type: 'contrasts',
    label: '无向对比',
    direction: '无向',
    lineStyle: '虚线',
    marker: '— 无箭头',
    description: '概念辨析或方法比较，只保存一条无向边',
  },
  {
    type: 'procedure',
    label: '实验操作顺序',
    direction: '有向',
    lineStyle: '粗实线',
    marker: '⇢',
    description: '对应实验操作顺序，并附操作步骤依据',
  },
]

export const NODE_BY_ID: ReadonlyMap<KnowledgeNodeId, KnowledgeNode> =
  new Map(KNOWLEDGE_NODES.map(node => [node.id, node]))

export const SOURCE_BY_REF: ReadonlyMap<string, SourceEntry> =
  new Map(SOURCE_INDEX.map(entry => [entry.ref, entry]))

export const TOPIC_BY_ID = new Map(KNOWLEDGE_TOPICS.map(topic => [topic.id, topic]))

export function nodesByTopic(topic: KnowledgeTopic): readonly KnowledgeNode[] {
  return KNOWLEDGE_NODES.filter(node => node.topic === topic)
}

export function topicCounts(): Record<KnowledgeTopic, number> {
  const out = {} as Record<KnowledgeTopic, number>
  for (const topic of KNOWLEDGE_TOPICS) out[topic.id] = nodesByTopic(topic.id).length
  return out
}

export function statusCounts(): Record<ImplementationStatus, number> {
  const out = {} as Record<ImplementationStatus, number>
  for (const node of KNOWLEDGE_NODES) {
    out[node.implementationStatus] = (out[node.implementationStatus] ?? 0) + 1
  }
  return out
}

export function relationCounts(): Record<RelationType, number> {
  const out = {} as Record<RelationType, number>
  for (const edge of KNOWLEDGE_EDGES) out[edge.type] = (out[edge.type] ?? 0) + 1
  return out
}

export function shortId(id: KnowledgeNodeId): string {
  return id.replace(/^KM-/, '')
}

/** 与节点关联的全部关系，按前置（入）、后续（出）、其他（对比等）分组 */
export interface NodeRelations {
  readonly incoming: readonly KnowledgeEdge[]
  readonly outgoing: readonly KnowledgeEdge[]
  readonly other: readonly KnowledgeEdge[]
}

export function relationsOf(id: KnowledgeNodeId): NodeRelations {
  const incoming: KnowledgeEdge[] = []
  const outgoing: KnowledgeEdge[] = []
  const other: KnowledgeEdge[] = []
  for (const edge of KNOWLEDGE_EDGES) {
    if (edge.target === id && edge.sources.includes(id)) {
      other.push(edge)
    } else if (edge.target === id) {
      incoming.push(edge)
    } else if (edge.sources.includes(id)) {
      outgoing.push(edge)
    }
  }
  return { incoming, outgoing, other }
}

/** 描述一条关系的可读文本，AND 组保留多源共同成立语义 */
export function describeEdge(edge: KnowledgeEdge): {
  readonly fromText: string
  readonly directionText: string
  readonly andGroup: boolean
} {
  const fromText = edge.sources.map(source => {
    const node = NODE_BY_ID.get(source)
    return node ? `${source} ${node.name}` : source
  }).join(' ＋ ')
  const directionText = edge.combinator === 'AND'
    ? `〔AND 共同成立〕${edge.type === 'contrasts' ? '— 无向对比' : RELATION_LEGEND.find(l => l.type === edge.type)?.marker ?? '→'}`
    : edge.type === 'contrasts'
      ? '— 无向对比'
      : RELATION_LEGEND.find(l => l.type === edge.type)?.marker ?? '→'
  return { fromText, directionText, andGroup: edge.combinator === 'AND' }
}

export function sourcesOf(node: KnowledgeNode): readonly SourceEntry[] {
  const out: SourceEntry[] = []
  for (const ref of node.sources.abSources) {
    const entry = SOURCE_BY_REF.get(ref)
    if (entry) out.push(entry)
  }
  return out
}

export function conditionsOf(node: KnowledgeNode): readonly ApplicabilityCondition[] {
  return APPLICABILITY_CONDITIONS.filter(item => item.relatedKnowledgeIds.includes(node.id))
}

export function pendingOf(node: KnowledgeNode): readonly PendingVerificationItem[] {
  const direct = PENDING_VERIFICATION_ITEMS.filter(item => item.relatedKnowledgeIds.includes(node.id))
  const own = node.sources.pendingVerification.map(text => ({
    id: `NODE-PV-${node.id}`,
    item: text,
    boundary: '保留待核实标识，不自动推广为通用设备结论',
    relatedKnowledgeIds: [node.id],
  }))
  return [...direct, ...own]
}

export interface SearchFilter {
  readonly query: string
  readonly topic: KnowledgeTopic | 'ALL'
  readonly status: ImplementationStatus | 'ALL'
}

export function filterNodes(filter: SearchFilter): readonly KnowledgeNode[] {
  const q = filter.query.trim().toLowerCase()
  return KNOWLEDGE_NODES.filter(node => {
    if (filter.topic !== 'ALL' && node.topic !== filter.topic) return false
    if (filter.status !== 'ALL' && node.implementationStatus !== filter.status) return false
    if (!q) return true
    return node.id.toLowerCase().includes(q)
      || shortId(node.id).includes(q)
      || node.name.toLowerCase().includes(q)
  })
}

/** 节点关联的实验阶段：仅从 relatedExperimentStages 与 suggestedExperimentStage 读取 */
export function experimentStagesOf(node: KnowledgeNode): readonly KnowledgeStage[] {
  const stages = new Set<number>()
  for (const ch of node.relatedExperimentStages) {
    const n = Number(ch)
    if (n >= 1 && n <= 6) stages.add(n)
  }
  if (node.suggestedExperimentStage) stages.add(node.suggestedExperimentStage)
  return [...stages].sort((a, b) => a - b) as KnowledgeStage[]
}

/** 受控跳转判定：仅阶段 4 依赖 D 阶段完成门禁，不改变 F1 原有门禁 */
export function jumpPermission(stage: KnowledgeStage, experimentFinished: boolean): {
  readonly allowed: boolean
  readonly reason: string
} {
  if (stage === 4 && !experimentFinished) {
    return {
      allowed: false,
      reason: '阶段四需先完成装置搭建与实验操作、取得纸带后开放；知识地图不可绕过该门禁。',
    }
  }
  return { allowed: true, reason: '' }
}

/** 文件夹内纯展示用 AND 汇合组：只引用已有边，不产生虚拟知识节点 */
export function andGroupsOf(edges: readonly KnowledgeEdge[]): readonly {
  readonly groupId: string
  readonly edges: readonly KnowledgeEdge[]
}[] {
  const groups = new Map<string, KnowledgeEdge[]>()
  for (const edge of edges) {
    if (edge.combinator !== 'AND' || !edge.groupId) continue
    const list = groups.get(edge.groupId) ?? []
    list.push(edge)
    groups.set(edge.groupId, list)
  }
  return [...groups].map(([groupId, list]) => ({ groupId, edges: list }))
}
