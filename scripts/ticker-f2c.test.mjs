/**
 * 打点计时器虚拟实验模块 —— 阶段 F2c 知识地图专项自动化测试
 *
 * 用法：node --test scripts/ticker-f2c.test.mjs
 * A 数据完整性 / B 知识地图交互 / C 工作区与状态 / D 全量回归。
 * 浏览器三视口验收另行统计，不以本文件源码断言替代。
 */

import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const BASE = 'src/modules/inquiry/ticker-timer/'
const KM_DIR = BASE + 'knowledgeMap/'

import {
  KNOWLEDGE_BUNDLE,
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  KNOWLEDGE_TOPICS,
  PENDING_VERIFICATION_ITEMS,
  SOURCE_INDEX,
} from '../src/modules/inquiry/ticker-timer/knowledge/knowledgeGraphData.ts'

let V
let server

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  V = await server.ssrLoadModule('/' + BASE + 'knowledgeMap/knowledgeView.ts')
})

after(async () => {
  await server?.close()
})

const idSet = new Set(KNOWLEDGE_NODES.map(n => n.id))
const short = id => id.replace(/^KM-/, '')

function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8')
}

const FILES = {}
before(() => {
  for (const name of readdirSync(resolve(ROOT, KM_DIR))) {
    FILES[name] = read(KM_DIR + name)
  }
  FILES['TickerLabWorkspace.tsx'] = read(BASE + 'TickerLabWorkspace.tsx')
  FILES['workspace.css'] = read(BASE + 'workspace.css')
  FILES['MeasurementReadOnlyGuard.tsx'] = read(BASE + 'MeasurementReadOnlyGuard.tsx')
})

// ---------------------------------------------------------------- A. 数据完整性

test('A1 45 节点、原始阶段、八主题与实现状态统计完整', () => {
  assert.equal(KNOWLEDGE_NODES.length, 45)
  assert.equal(idSet.size, 45)
  assert.deepEqual(KNOWLEDGE_NODES.map(n => n.sourceOrder), [...Array(45)].map((_, i) => i + 1))
  const stageCount = {}
  const topicCount = {}
  const statusCount = {}
  for (const n of KNOWLEDGE_NODES) {
    stageCount[n.originalStage] = (stageCount[n.originalStage] ?? 0) + 1
    topicCount[n.topic] = (topicCount[n.topic] ?? 0) + 1
    statusCount[n.implementationStatus] = (statusCount[n.implementationStatus] ?? 0) + 1
  }
  assert.deepEqual(stageCount, { 1: 8, 2: 8, 3: 5, 4: 9, 5: 7, 6: 8 })
  assert.deepEqual(topicCount, { EQ: 2, PR: 5, AP: 7, OP: 4, DA: 10, LA: 7, ER: 8, SF: 2 })
  assert.deepEqual(statusCount, {
    implemented: 10, partial: 24, unimplemented: 9, card: 1, 'not-planned': 1,
  })
  assert.equal(KNOWLEDGE_TOPICS.length, 8)
  assert.deepEqual(Object.entries(V.topicCounts()), KNOWLEDGE_TOPICS.map(t => [t.id, topicCount[t.id]]))
  assert.deepEqual(V.statusCounts(), statusCount)
  assert.deepEqual(V.relationCounts(), {
    prerequisite: 41, derives: 3, applies: 9, contrasts: 5, procedure: 5,
  })
})

test('A2 63 关系五类完整，22 AND、无悬空、无自指、无有向环与双向边', () => {
  assert.equal(KNOWLEDGE_EDGES.length, 63)
  assert.equal(KNOWLEDGE_EDGES.filter(e => e.combinator === 'AND').length, 22)
  assert.equal(KNOWLEDGE_BUNDLE.edges.length, 63)
  const edgeIds = new Set()
  for (const e of KNOWLEDGE_EDGES) {
    assert.ok(!edgeIds.has(e.id), `重复边 ${e.id}`)
    edgeIds.add(e.id)
    assert.ok(e.sources.length >= 1)
    assert.ok(!e.sources.includes(e.target), `自指 ${e.id}`)
    for (const s of e.sources) assert.ok(idSet.has(s), `${e.id} 悬空源 ${s}`)
    assert.ok(idSet.has(e.target), `${e.id} 悬空目标 ${e.target}`)
    if (e.combinator === 'AND') {
      assert.ok(e.sources.length > 1 && e.groupId, `AND 组声明不完整 ${e.id}`)
    }
    if (e.type === 'contrasts') {
      assert.equal(e.sources.length, 1)
      assert.ok(!KNOWLEDGE_EDGES.some(o => o.type === 'contrasts'
        && o.sources[0] === e.target && o.target === e.sources[0]), `反向对比重复 ${e.id}`)
    }
    if (e.type === 'procedure') assert.ok(e.dStepRefs && e.dStepRefs.length > 0, e.id)
    if (e.type === 'derives') assert.ok(e.evidence.length > 0, e.id)
  }
  const key = e => `${e.type}|${[...e.sources].sort().join('+')}|${e.target}`
  assert.equal(new Set(KNOWLEDGE_EDGES.map(key)).size, 63, '存在重复关系')
  const dirEdges = KNOWLEDGE_EDGES.filter(e => e.type === 'prerequisite' || e.type === 'derives')
  const graph = new Map()
  for (const e of dirEdges) {
    for (const s of e.sources) {
      if (!graph.has(s)) graph.set(s, [])
      graph.get(s).push(e.target)
    }
  }
  const state = new Map()
  const dfs = u => {
    state.set(u, 1)
    for (const v of graph.get(u) ?? []) {
      if (state.get(v) === 1) throw new Error(`有向环 ${u}->${v}`)
      if (!state.get(v)) dfs(v)
    }
    state.set(u, 2)
  }
  for (const u of graph.keys()) if (!state.get(u)) dfs(u)
})

test('A3 重点关系语义与 AND 组在展示层正确解释', () => {
  const has = (type, sources, target) => KNOWLEDGE_EDGES.some(e =>
    e.type === type
    && e.sources.length === sources.length
    && sources.every(s => e.sources.includes(s))
    && e.target === target)
  assert.ok(has('prerequisite', ['KM-01-05'], 'KM-01-06'))
  assert.ok(has('prerequisite', ['KM-01-06'], 'KM-01-07'))
  assert.ok(has('applies', ['KM-02-04'], 'KM-02-02'))
  assert.ok(has('applies', ['KM-01-02'], 'KM-02-02') && has('applies', ['KM-01-03'], 'KM-02-02'))
  assert.ok(!KNOWLEDGE_EDGES.some(e => e.target === 'KM-02-02' && e.combinator === 'AND'
    && e.sources.includes('KM-01-02') && e.sources.includes('KM-01-03')),
    '设备分支应用于 02-02 不得解释为 AND')
  assert.ok(has('derives', ['KM-04-03', 'KM-01-07'], 'KM-04-04'))
  assert.ok(has('derives', ['KM-04-02', 'KM-04-05'], 'KM-04-06'))
  assert.ok(!KNOWLEDGE_EDGES.some(e => e.sources.includes('KM-04-07') && e.target === 'KM-04-06'))
  const d3 = KNOWLEDGE_EDGES.find(e => e.id === 'E-D3')
  assert.equal(d3.combinator, 'AND')
  assert.equal(d3.groupId, 'G-D3')
  assert.match(V.describeEdge(d3).directionText, /AND 共同成立/)
  assert.equal(V.andGroupsOf([d3])[0].groupId, 'G-D3')
  assert.equal(V.RELATION_LEGEND.length, 5)
  assert.deepEqual(V.RELATION_LEGEND.map(l => l.type),
    ['prerequisite', 'derives', 'applies', 'contrasts', 'procedure'])
  for (const item of V.RELATION_LEGEND) {
    assert.ok(item.direction && item.lineStyle && item.marker && item.description, item.type)
  }
  assert.equal(V.describeEdge(KNOWLEDGE_EDGES.find(e => e.type === 'contrasts')).directionText, '— 无向对比')
})

test('A4 来源、待核实与特殊节点状态按冻结数据展示', () => {
  const card = KNOWLEDGE_NODES.find(n => n.id === 'KM-04-08')
  const skip = KNOWLEDGE_NODES.find(n => n.id === 'KM-05-07')
  assert.equal(card.implementationStatus, 'card')
  assert.equal(skip.implementationStatus, 'not-planned')
  assert.equal(skip.sources.abSources.length, 0, 'KM-05-07 原始来源无 R 编号')
  assert.match(skip.statusNote, /D5/)
  assert.equal(V.sourcesOf(skip).length, 0)
  assert.ok(V.sourcesOf(card).length > 0)
  assert.ok(V.conditionsOf(card).some(c => c.id === 'AC-CARD-ONLY'))
  assert.ok(PENDING_VERIFICATION_ITEMS.length >= 7)
  assert.ok(V.pendingOf(KNOWLEDGE_NODES.find(n => short(n.id) === '01-08')).length > 0)
  assert.equal(SOURCE_INDEX.length, 11)
  assert.ok(FILES['KnowledgeDetailPanel.tsx'].includes('原始来源无 R 编号'))
  assert.ok(FILES['KnowledgeDetailPanel.tsx'].includes('逐差法仅作为知识卡片呈现'))
})

// ---------------------------------------------------------------- B. 知识地图交互

test('B1 八主题浏览、展开收起与节点选择覆盖全部 45 条', () => {
  const tree = FILES['KnowledgeTreeMobile.tsx']
  assert.ok(tree.includes('KNOWLEDGE_TOPICS.map'))
  assert.ok(tree.includes('aria-expanded={expanded}'))
  assert.ok(tree.includes('data-f2c="topic-toggle"'))
  assert.ok(tree.includes('data-f2c="node-card"'))
  assert.ok(tree.includes('data-f2c="simplified-relations"'))
  const desktop = FILES['KnowledgeGraphDesktop.tsx']
  assert.ok(desktop.includes('data-f2c="topic-overview"'))
  assert.ok(desktop.includes('data-f2c="node-card"'))
  assert.equal(V.filterNodes({ query: '', topic: 'ALL', status: 'ALL' }).length, 45)
  for (const topic of KNOWLEDGE_TOPICS) {
    assert.equal(V.filterNodes({ query: '', topic: topic.id, status: 'ALL' }).length,
      V.nodesByTopic(topic.id).length)
  }
})

test('B2 节点详情覆盖 15 项字段且不虚构内容', () => {
  const detail = FILES['KnowledgeDetailPanel.tsx']
  const required = [
    'node.name', 'node.id', 'topic.label', 'node.originalStage',
    'node.relatedExperimentStages', 'node.plannedInclusion', 'STATUS_LABEL[node.implementationStatus]',
    'node.implementedContent', 'node.missingContent', 'conditionsOf(node)',
    'node.prerequisites', 'rels.outgoing', 'RELATION_LABEL[edge.type]',
    'sourcesOf(node)', 'pendingOf(node)', 'data-f2c="jump-stage"',
  ]
  for (const field of required) assert.ok(detail.includes(field), `详情缺少 ${field}`)
  assert.ok(detail.includes('data-f2c="card-only-note"'))
  assert.ok(detail.includes('data-f2c="not-planned-note"'))
  assert.ok(detail.includes('data-f2c="procedure-steps"'))
  assert.ok(detail.includes('data-f2c="and-badge"'))
})

test('B3 搜索、筛选、无结果提示、定位与清除均实现', () => {
  const ws = FILES['KnowledgeMapWorkspace.tsx']
  for (const token of [
    'data-f2c="search-input"', 'data-f2c="topic-filter"', 'data-f2c="status-filter"',
    'data-f2c="locate-result"', 'data-f2c="clear-filters"', 'data-f2c="notice"',
  ]) assert.ok(ws.includes(token), token)
  assert.ok(FILES['KnowledgeGraphDesktop.tsx'].includes('data-f2c="no-result"'))
  assert.ok(FILES['KnowledgeTreeMobile.tsx'].includes('data-f2c="no-result"'))
  assert.equal(V.filterNodes({ query: 'KM-04-06', topic: 'ALL', status: 'ALL' }).length, 1)
  assert.equal(V.filterNodes({ query: '逐差法', topic: 'ALL', status: 'ALL' }).length, 1)
  assert.equal(V.filterNodes({ query: '不存在的知识点XYZ', topic: 'ALL', status: 'ALL' }).length, 0)
  assert.equal(V.filterNodes({ query: '', topic: 'ALL', status: 'partial' }).length, 24)
  assert.equal(KNOWLEDGE_NODES.length, 45, '筛选不得修改原始数据')
})

test('B4 AND 多前置、无向对比、procedure 步骤与图例可区分', () => {
  const desk = FILES['KnowledgeGraphDesktop.tsx']
  const tree = FILES['KnowledgeTreeMobile.tsx']
  assert.ok(desk.includes('data-f2c="and-junction"'))
  assert.ok(desk.includes('AND 共同成立'))
  assert.ok(desk.includes('data-f2c="all-edges"'))
  assert.ok(desk.includes(`KNOWLEDGE_EDGES.length} 条关系清单`))
  assert.ok(desk.includes('data-f2c="relation-legend"'))
  assert.ok(desk.includes('tlm-legend-line tlm-line-${item.type}'))
  assert.ok(FILES['knowledge.css'].includes('.tlm-line-contrasts')
    && FILES['knowledge.css'].includes('.tlm-line-procedure'))
  assert.ok(tree.includes('data-f2c="and-badge"'))
  assert.ok(tree.includes('data-f2c="procedure-steps"'))
  assert.ok(tree.includes('data-f2c="edge-chip"'))
  assert.ok(FILES['knowledge.css'].includes('.tlm-line-derives'))
  assert.ok(FILES['knowledge.css'].includes('.tlm-line-applies'))
  assert.ok(FILES['knowledge.css'].includes('.tlm-svg-and'))
})

// ---------------------------------------------------------------- C. 工作区与状态

test('C1 平级入口正式接入、常驻隐藏与既有门禁不变', () => {
  const ws = FILES['TickerLabWorkspace.tsx']
  const css = FILES['workspace.css']
  assert.ok(ws.includes('data-tlw-entry="knowledge-map"'))
  assert.ok(ws.includes('KnowledgeMapWorkspace'))
  assert.ok(ws.includes('data-tlw="knowledge-map-host"'))
  assert.ok(ws.includes('tlw-workspace-hidden'))
  assert.ok(!ws.includes('tlw-soon'))
  assert.ok(!ws.includes('知识地图 · 待开发'))
  assert.ok(css.includes('.tlw-layout.tlw-workspace-hidden'))
  assert.ok(css.includes('.tlw-km-host.tlw-workspace-hidden'))
  assert.ok(!css.includes('display: none'))
  assert.ok(ws.includes('const locked = item.id === 4 && !measurementUnlocked'))
  assert.ok(ws.includes('disabled={locked}'))
})

test('C2 D/E 单实例常驻、只读保护延续且无第二套数据', () => {
  const ws = FILES['TickerLabWorkspace.tsx']
  assert.equal((ws.match(/<E3Controller\s*\/>/g) ?? []).length, 1)
  assert.equal((ws.match(/<DExperimentAdapter/g) ?? []).length, 1)
  assert.ok(ws.includes('const measurementReadOnly = stage !== 4 || entry !== \'workspace\''))
  assert.ok(ws.includes('<MeasurementReadOnlyGuard'))
  assert.ok(ws.includes('aria-hidden={entry !== \'workspace\'}'))
  assert.ok(ws.includes('inert={entry !== \'workspace\'}'))
  assert.ok(ws.includes('inert={entry !== \'knowledge-map\'}'))
  for (const name of ['KnowledgeMapWorkspace.tsx', 'KnowledgeGraphDesktop.tsx',
    'KnowledgeTreeMobile.tsx', 'KnowledgeDetailPanel.tsx', 'knowledgeView.ts']) {
    const src = FILES[name]
    assert.ok(!src.includes('useMeasurementData'), `${name} 不得调用测量 Hook`)
    assert.ok(!src.includes('confirmDraft'), `${name} 不得写入学生读数`)
    assert.ok(!src.includes('createPortal'), `${name} 不得挂载外部浮层`)
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    assert.ok(!/score|exam|ranking|学习进度|浏览次数/.test(code), `${name} 不得含评分/进度`)
    assert.ok(src.includes('../knowledge/knowledgeGraphData') || name === 'knowledgeView.ts'
      || name === 'knowledge.css', `${name} 应复用 F2a 数据`)
  }
  assert.deepEqual(readdirSync(resolve(ROOT, KM_DIR)).sort(), [
    'KnowledgeDetailPanel.tsx', 'KnowledgeGraphDesktop.tsx',
    'KnowledgeMapWorkspace.tsx', 'KnowledgeTreeMobile.tsx',
    'knowledge.css', 'knowledgeView.ts',
  ])
})

test('C3 受控实验阶段跳转：全阶段直达且不改变 D/E 状态', () => {
  const ws = FILES['TickerLabWorkspace.tsx']
  assert.ok(ws.includes('const onJumpFromKnowledgeMap = useCallback((target: KnowledgeStage) => {'))
  assert.ok(ws.includes('setStage(target)'))
  assert.ok(ws.includes('onJumpToStage={onJumpFromKnowledgeMap}'))
  assert.equal(V.jumpPermission(4, false).allowed, true)
  assert.equal(V.jumpPermission(4, false).reason, '')
  assert.equal(V.jumpPermission(4, true).allowed, true)
  for (const s of [1, 2, 3, 5, 6]) assert.equal(V.jumpPermission(s, false).allowed, true)
  assert.ok(V.experimentStagesOf(KNOWLEDGE_NODES.find(n => n.id === 'KM-05-07')).includes(5))
  assert.ok(FILES['KnowledgeDetailPanel.tsx'].includes('disabled={!perm.allowed}'))
})

test('C4 F1 旧断言同步仅为知识地图正式入口（替换 1 条为 3 条）', () => {
  const src = read('scripts/ticker-workspace.test.mjs')
  assert.ok(src.includes('data-tlw-entry="knowledge-map"'))
  assert.ok(src.includes('KnowledgeMapWorkspace'))
  assert.ok(src.includes('知识地图待开发标识应已移除'))
  assert.ok(!src.includes("assert.ok(src.includes('待开发')"))
})

// ---------------------------------------------------------------- D. 回归

test('D1 全量回归：既有 ticker / F2a / F2b / 旧运动学 / 注册中心测试', () => {
  const scripts = [
    'scripts/ticker-physics.test.mjs',
    'scripts/ticker-workflow.test.mjs',
    'scripts/ticker-e1.test.mjs',
    'scripts/ticker-e2.test.mjs',
    'scripts/ticker-e3.test.mjs',
    'scripts/ticker-workspace.test.mjs',
    'scripts/ticker-f2a.test.mjs',
    'scripts/ticker-f2b.test.mjs',
    'scripts/physics.test.mjs',
    'scripts/registry.test.mjs',
  ]
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  for (const script of scripts) {
    const out = execFileSync(process.execPath, ['--test', script], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env,
    })
    assert.match(out, /# fail 0\b/, `${script} 回归失败`)
    assert.match(out, /# pass \d+/, `${script} 无通过计数`)
  }
})
