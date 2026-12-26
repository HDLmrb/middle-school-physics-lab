/**
 * 阶段 F2a —— 知识数据结构与静态教学内容自动化测试
 *
 * 只读测试：不修改任何源码、冻结文件或 Git 状态；不创建 UI；不冒充浏览器验收数量。
 * 运行：node --test scripts/ticker-f2a.test.mjs
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  APPLICABILITY_CONDITIONS,
  ERROR_CATEGORY_MAP,
  ERROR_CAUSALITY_GROUPS,
  EXPERIMENT_CONDITIONS,
  KNOWLEDGE_BUNDLE,
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  KNOWLEDGE_TOPICS,
  PENDING_VERIFICATION_ITEMS,
  SOURCE_INDEX,
  STAGE_FIVE_TEACHING_TOPICS,
  STAGE_SIX_TEACHING_TOPICS,
  TEN_QUESTIONS_EVIDENCE_CHAIN,
} from '../src/modules/inquiry/ticker-timer/knowledge/knowledgeGraphData.ts'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const MODULE_DIR = resolve(ROOT, 'src/modules/inquiry/ticker-timer')
const idSet = new Set(KNOWLEDGE_NODES.map(n => n.id))
const edgeMap = new Map(KNOWLEDGE_EDGES.map(e => [e.id, e]))
const short = id => id.replace(/^KM-/, '')

/** A+B V1.0 §一 45 条原始名称，按原始行序逐字核对 */
const AB_NAMES = [
  '实验目的与适用情境', '电磁打点计时器结构与原理', '电火花计时器结构与原理', '两类计时器对比',
  '交流电与直流电', '打点周期 T=1/f', '相邻点、计数点与计数点时间间隔', '额定电压与接线方式按型号说明',
  '器材清单与用途', '纸带正确穿法与连接', '小车—细绳—滑轮—槽码连接', '限位孔与木板对中',
  '木板水平/倾斜与实验目的关系', '装置检查清单', '槽码/悬挂物选择原则', '装置搭建步骤与典型错误',
  '实验前检查与安全措施', '按设备要求连接电源', '先启动计时器、待稳定后释放小车', '纸带编号与实验记录',
  '典型操作错误示例', '点迹辨认与起点/方向', '计数点选取与 Δt 确定', '刻度尺测量与有效数字',
  '平均速度计算', '中间时刻速度估算瞬时速度', '加速度计算', 'v-t 图像分析与斜率',
  '逐差法知识卡片', '异常数据与有效数据筛选', '匀速运动纸带特征', '加速运动纸带特征',
  '减速运动与方向辨析', '点迹间距与速度的关系', '纸带—运动—数据—图像对应', '改变初速度/加速度/方向后的联动',
  '带测量扰动/误差的模拟', '纸带与限位孔/计时器摩擦', '纸带松弛、弯曲与方向偏斜', '计时器工作状态与点迹清晰度',
  '测量起止点、读数与有效数字误差', '释放与装置操作误差', '系统误差与偶然误差区分', '电气、重物与运动部件安全',
  '实验结论、证据与局限总结',
]

const VALID_STATUS = new Set([
  'implemented', 'partial', 'unimplemented', 'card', 'not-planned', 'pending-verification',
])
const VALID_TOPICS = new Set(['EQ', 'PR', 'AP', 'OP', 'DA', 'LA', 'ER', 'SF'])
const VALID_TYPE = new Set(['prerequisite', 'derives', 'applies', 'contrasts', 'procedure'])

test('A1 节点总数、ID 唯一与原始行序', () => {
  assert.equal(KNOWLEDGE_NODES.length, 45)
  assert.equal(new Set(KNOWLEDGE_NODES.map(n => n.id)).size, 45)
  assert.deepEqual(KNOWLEDGE_NODES.map(n => n.sourceOrder), Array.from({ length: 45 }, (_, i) => i + 1))
  for (const n of KNOWLEDGE_NODES) {
    assert.match(n.id, /^KM-0[1-6]-\d{2}$/)
    assert.equal(n.id, `KM-${String(n.originalStage).padStart(2, '0')}-${String(n.sourceOrder - [0, 8, 16, 21, 30, 37][n.originalStage - 1]).padStart(2, '0')}`)
  }
  assert.equal(KNOWLEDGE_BUNDLE.nodes.length, 45)
})

test('A2 原始阶段数量为 8/8/5/9/7/8', () => {
  const counts = [1, 2, 3, 4, 5, 6].map(s => KNOWLEDGE_NODES.filter(n => n.originalStage === s).length)
  assert.deepEqual(counts, [8, 8, 5, 9, 7, 8])
})

test('A3 八主题数量符合设计', () => {
  assert.equal(KNOWLEDGE_TOPICS.length, 8)
  assert.deepEqual(KNOWLEDGE_TOPICS.map(t => t.id), ['EQ', 'PR', 'AP', 'OP', 'DA', 'LA', 'ER', 'SF'])
  const expected = { EQ: 2, PR: 5, AP: 7, OP: 4, DA: 10, LA: 7, ER: 8, SF: 2 }
  for (const [topic, count] of Object.entries(expected)) {
    assert.equal(KNOWLEDGE_NODES.filter(n => n.topic === topic).length, count, topic)
    assert.ok(VALID_TOPICS.has(topic))
  }
})

test('A4 原始名称与顺序保持（A+B V1.0 §一逐行）', () => {
  assert.deepEqual(KNOWLEDGE_NODES.map(n => n.name), AB_NAMES)
  assert.equal(new Set(AB_NAMES).size, 45)
})

test('A5 规划状态与实现状态独立、统计正确', () => {
  assert.equal(KNOWLEDGE_NODES.filter(n => n.plannedInclusion === 'included').length, 43)
  assert.deepEqual(
    KNOWLEDGE_NODES.filter(n => n.plannedInclusion === 'excluded').map(n => short(n.id)),
    ['04-08', '05-07'],
  )
  const expectedStatus = {
    implemented: 10, partial: 24, unimplemented: 9, card: 1, 'not-planned': 1, 'pending-verification': 0,
  }
  for (const [status, count] of Object.entries(expectedStatus)) {
    assert.equal(KNOWLEDGE_NODES.filter(n => n.implementationStatus === status).length, count, status)
  }
  for (const n of KNOWLEDGE_NODES) assert.ok(VALID_STATUS.has(n.implementationStatus), n.id)
  // 规划为「是」不等于已实现
  assert.ok(KNOWLEDGE_NODES.some(n => n.plannedInclusion === 'included' && n.implementationStatus !== 'implemented'))
  assert.equal(idSet.size, 45)
})

test('A6 partial 有已实现与尚缺说明，implemented 有代码依据', () => {
  for (const n of KNOWLEDGE_NODES.filter(n => n.implementationStatus === 'partial')) {
    assert.ok(n.implementedContent && n.implementedContent.length > 5, `${n.id} 缺已实现说明`)
    assert.ok(n.missingContent && n.missingContent.length > 5, `${n.id} 缺尚缺说明`)
  }
  for (const n of KNOWLEDGE_NODES.filter(n => n.implementationStatus === 'implemented')) {
    assert.ok(n.statusNote && n.statusNote.length > 5, `${n.id} 缺实现依据`)
    assert.ok(n.sources.codeEvidence.length > 0, `${n.id} 缺源码证据`)
  }
  for (const n of KNOWLEDGE_NODES) {
    // KM-05-07 原始 A+B 来源列为「方案 V1.0 第五节可选扩展」，无 [R#] 编号，保留空来源不虚构
    if (short(n.id) !== '05-07') assert.ok(n.sources.abSources.length > 0, `${n.id} 缺 A+B 资料来源`)
    assert.ok(n.conceptNote && n.conceptNote.length > 10, `${n.id} 缺概念说明`)
    assert.ok(n.originalTeachingContent && n.originalApplicableContext, `${n.id} 缺原始教学字段`)
    assert.ok(typeof n.relatedExperimentStages === 'string' && typeof n.mapPosition === 'string')
  }
})

test('A7 学习前置字段与 prerequisite/derives 边严格一致', () => {
  for (const n of KNOWLEDGE_NODES) {
    const expected = KNOWLEDGE_EDGES
      .filter(e => e.target === n.id && (e.type === 'prerequisite' || e.type === 'derives'))
      .map(e => ({
        sources: e.sources,
        ...(e.combinator === 'AND' ? { combinator: 'AND' } : {}),
        edgeId: e.id,
      }))
    assert.deepEqual(n.prerequisites, expected, `${n.id} 前置与边表不一致`)
    for (const g of expected) {
      assert.ok(edgeMap.has(g.edgeId))
      for (const s of g.sources) assert.ok(idSet.has(s))
    }
  }
})

test('B1 边 ID 唯一、节点引用有效、无自指、类型统计', () => {
  assert.equal(KNOWLEDGE_EDGES.length, 63)
  assert.equal(new Set(KNOWLEDGE_EDGES.map(e => e.id)).size, 63)
  const typeCount = {}
  for (const e of KNOWLEDGE_EDGES) {
    assert.ok(VALID_TYPE.has(e.type), e.id)
    typeCount[e.type] = (typeCount[e.type] ?? 0) + 1
    assert.ok(e.sources.length >= 1, e.id)
    for (const s of e.sources) {
      assert.ok(idSet.has(s), `${e.id} 悬空源 ${s}`)
      assert.notEqual(s, e.target, `${e.id} 自指`)
    }
    assert.ok(idSet.has(e.target), `${e.id} 悬空目标 ${e.target}`)
    assert.ok(e.evidence && e.evidence.length > 5, `${e.id} 缺依据`)
    assert.ok(e.label && e.label.length > 2, `${e.id} 缺标签`)
  }
  assert.deepEqual(typeCount, { prerequisite: 41, derives: 3, applies: 9, contrasts: 5, procedure: 5 })
})

test('B2 AND 结构合法且统计正确', () => {
  const andEdges = KNOWLEDGE_EDGES.filter(e => e.combinator === 'AND')
  assert.equal(andEdges.length, 22)
  for (const e of KNOWLEDGE_EDGES) {
    if (e.sources.length > 1) {
      assert.equal(e.combinator, 'AND', `${e.id} 多源未声明 AND`)
      assert.ok(e.groupId && e.groupId.length > 0, `${e.id} 缺 groupId`)
    } else {
      assert.notEqual(e.combinator, 'AND', `${e.id} 单源误标 AND`)
      assert.equal(e.groupId, undefined, `${e.id} 单源误设 groupId`)
    }
    if (e.type === 'contrasts') assert.equal(e.sources.length, 1, `${e.id} contrasts 多源`)
  }
  assert.equal(new Set(andEdges.map(e => e.groupId)).size, andEdges.length)
})

test('B3 contrasts 无向单边、无重复反向边，不存在双向 applies', () => {
  const contrasts = KNOWLEDGE_EDGES.filter(e => e.type === 'contrasts')
  assert.equal(contrasts.length, 5)
  const normPair = (a, b) => [a, b].sort().join('|')
  const contrastPairs = contrasts.map(e => normPair(e.sources[0], e.target))
  assert.equal(new Set(contrastPairs).size, contrastPairs.length)
  for (const e of contrasts) {
    const reverseExists = KNOWLEDGE_EDGES.some(
      x => x.type === 'contrasts' && normPair(x.sources[0], x.target) === normPair(e.sources[0], e.target),
    )
    assert.ok(reverseExists)
  }
  const appliesPairs = KNOWLEDGE_EDGES.filter(e => e.type === 'applies').map(e => `${e.sources.join(',')}->${e.target}`)
  for (const p of appliesPairs) {
    const [from, to] = p.split('->')
    assert.ok(!appliesPairs.includes(`${to}->${from}`), `双向 applies: ${p}`)
  }
})

test('B4 prerequisite 与 derives 有向无环（AND 展开为超边）', () => {
  const graph = new Map([...idSet].map(id => [id, new Set()]))
  const indeg = new Map([...idSet].map(id => [id, 0]))
  for (const e of KNOWLEDGE_EDGES) {
    if (e.type !== 'prerequisite' && e.type !== 'derives') continue
    for (const s of e.sources) {
      if (!graph.get(s).has(e.target)) {
        graph.get(s).add(e.target)
        indeg.set(e.target, indeg.get(e.target) + 1)
      }
    }
  }
  const queue = [...indeg].filter(([, d]) => d === 0).map(([id]) => id)
  let visited = 0
  while (queue.length > 0) {
    const u = queue.shift()
    visited += 1
    for (const v of graph.get(u)) {
      indeg.set(v, indeg.get(v) - 1)
      if (indeg.get(v) === 0) queue.push(v)
    }
  }
  assert.equal(visited, idSet.size, 'prerequisite/derives 存在有向环')
})

test('B5 derives 有明确物理定义/公式/逻辑依据', () => {
  const derives = KNOWLEDGE_EDGES.filter(e => e.type === 'derives')
  assert.equal(derives.length, 3)
  for (const e of derives) {
    assert.equal(e.combinator, 'AND')
    assert.match(e.evidence, /physics\.ts|v\(t\)|a=Δv\/Δt/)
  }
  assert.ok(edgeMap.has('E-D3') && short(edgeMap.get('E-D3').target) === '04-04')
  assert.ok(edgeMap.has('E-D4') && short(edgeMap.get('E-D4').target) === '04-06')
  assert.ok(edgeMap.has('E-D6') && short(edgeMap.get('E-D6').target) === '04-07')
  assert.ok(!KNOWLEDGE_EDGES.some(e => short(e.sources[0]) === '04-07' && short(e.target) === '04-06'))
})

test('B6 procedure 步骤引用与 D 阶段源码一致且顺序合法', () => {
  const stateSrc = readFileSync(resolve(MODULE_DIR, 'state.ts'), 'utf8')
  const apparatusSrc = readFileSync(resolve(MODULE_DIR, 'apparatus.ts'), 'utf8')
  const assemblyIds = [...stateSrc.matchAll(/id: '([^']+)'/g)].map(m => m[1])
    .filter(id => ['fix-timer', 'thread-tape', 'attach-tape-to-car', 'attach-string', 'over-pulley', 'attach-mass', 'check-assembly'].includes(id))
  const operationIds = ['check', 'power-on', 'start-timer', 'release-car', 'observe', 'finish']
  assert.equal(assemblyIds.length, 7)
  for (const id of operationIds) assert.ok(stateSrc.includes(`id: '${id}'`), id)
  assert.ok(apparatusSrc.includes('hanging-mass'))

  const canonical = [
    'SELECT_APPARATUS',
    ...assemblyIds.map(s => `ASSEMBLY_STEPS.${s}`),
    'SELECT_DEVICE', 'SELECT_POWER', 'SET_PREFLIGHT',
    'PREFLIGHT_LABELS.assembly', 'PREFLIGHT_LABELS.tapeThreaded', 'PREFLIGHT_LABELS.carFree',
    'PREFLIGHT_LABELS.tapePasses', 'PREFLIGHT_LABELS.powerMatches',
    ...operationIds.map(s => `OPERATION_STEPS.${s}`),
    'SET_SIM_TIME',
  ]
  assert.ok(stateSrc.includes('SELECT_APPARATUS'))
  assert.ok(stateSrc.includes('SELECT_DEVICE'))
  assert.ok(stateSrc.includes('SELECT_POWER'))
  assert.ok(stateSrc.includes('SET_PREFLIGHT'))
  assert.ok(stateSrc.includes('SET_SIM_TIME'))
  for (const key of ['assembly', 'tapeThreaded', 'carFree', 'tapePasses', 'powerMatches']) {
    assert.ok(stateSrc.includes(`| '${key}'`), key)
  }

  const procedures = KNOWLEDGE_EDGES.filter(e => e.type === 'procedure')
  assert.equal(procedures.length, 5)
  for (const e of procedures) {
    assert.ok(e.dStepRefs && e.dStepRefs.length > 0, `${e.id} 缺 dStepRefs`)
    for (const ref of e.dStepRefs) {
      assert.ok(canonical.includes(ref), `${e.id} 无效步骤引用 ${ref}`)
      const indices = e.dStepRefs.map(r => canonical.indexOf(r))
      assert.deepEqual(indices, [...indices].sort((a, b) => a - b), `${e.id} 步骤顺序与 D 源码不一致`)
    }
  }
  assert.deepEqual(procedures.map(e => [short(e.sources[0]), short(e.target)]), [
    ['02-01', '02-02'], ['02-02', '02-03'], ['02-03', '02-06'], ['03-01', '03-02'], ['03-02', '03-03'],
  ])
  assert.ok(KNOWLEDGE_EDGES.some(e => e.type === 'prerequisite' && short(e.sources[0]) === '02-06' && short(e.target) === '03-01'))
})

test('B7 关键关系语义逐条锁定（R3）', () => {
  const find = (type, from, to) => KNOWLEDGE_EDGES.find(
    e => e.type === type && e.sources.length === 1 && short(e.sources[0]) === from && short(e.target) === to,
  )
  assert.ok(find('prerequisite', '01-05', '01-06'), '01-05→01-06 须为 prerequisite')
  assert.ok(find('prerequisite', '01-06', '01-07'), '01-06→01-07 须为 prerequisite')
  assert.ok(KNOWLEDGE_NODES.find(n => short(n.id) === '01-07').conceptNote.includes('k 为跨越的打点周期数'))
  assert.ok(edgeMap.get('E-D3').sources.map(short).sort().join(',') === '01-07,04-03')
  assert.ok(edgeMap.get('E-D4').sources.map(short).sort().join(',') === '04-02,04-05')
  assert.ok(edgeMap.get('E-D6').sources.map(short).sort().join(',') === '04-05,04-06')
  assert.ok(find('applies', '02-04', '02-02'), '02-04→02-02 须为单向 applies')
  assert.ok(!find('applies', '02-02', '02-04'))
  assert.ok(find('applies', '01-02', '02-02') && find('applies', '01-03', '02-02'))
  assert.ok(!KNOWLEDGE_EDGES.some(e => e.combinator === 'AND' && short(e.target) === '02-02'))
})

test('C1 阶段五五个主题、阶段六四个主题存在', () => {
  assert.deepEqual(STAGE_FIVE_TEACHING_TOPICS.map(t => t.id), ['5.1', '5.2', '5.3', '5.4', '5.5'])
  assert.deepEqual(STAGE_SIX_TEACHING_TOPICS.map(t => t.id), ['6.1', '6.2', '6.3', '6.4'])
  for (const t of [...STAGE_FIVE_TEACHING_TOPICS, ...STAGE_SIX_TEACHING_TOPICS]) {
    assert.ok(t.title && t.summary && t.detailParagraphs.length > 0, t.id)
    assert.ok(t.relatedKnowledgeIds.length > 0, t.id)
    for (const id of t.relatedKnowledgeIds) assert.ok(idSet.has(id), `${t.id} 悬空知识点 ${id}`)
    for (const cid of t.applicabilityConditionIds ?? []) {
      assert.ok(APPLICABILITY_CONDITIONS.some(c => c.id === cid), `${t.id} 悬空条件 ${cid}`)
    }
  }
  assert.equal(KNOWLEDGE_BUNDLE.stageFiveTopics.length, 5)
  assert.equal(KNOWLEDGE_BUNDLE.stageSixTopics.length, 4)
})

test('C2 十问证据链完整且无评分考试字段', () => {
  assert.equal(TEN_QUESTIONS_EVIDENCE_CHAIN.length, 10)
  assert.deepEqual(TEN_QUESTIONS_EVIDENCE_CHAIN.map(q => q.order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  for (const q of TEN_QUESTIONS_EVIDENCE_CHAIN) {
    assert.ok(q.question && q.evidenceChain.length > 0 && q.relatedKnowledgeIds.length > 0, q.order)
    for (const id of q.relatedKnowledgeIds) assert.ok(idSet.has(id), `十问 ${q.order} 悬空 ${id}`)
  }
  for (const bundleKey of ['score', 'exam', 'quiz', 'pass', 'grade', 'ranking']) {
    assert.ok(!Object.keys(KNOWLEDGE_BUNDLE).some(k => k.toLowerCase().includes(bundleKey)))
  }
})

test('C3 04-08 卡片与 05-07 不做交互的原因保留', () => {
  const card = KNOWLEDGE_NODES.find(n => short(n.id) === '04-08')
  assert.equal(card.implementationStatus, 'card')
  assert.equal(card.plannedInclusion, 'excluded')
  assert.match(card.statusNote, /D4/)
  assert.match(card.conceptNote, /方法之一/)

  const skip = KNOWLEDGE_NODES.find(n => short(n.id) === '05-07')
  assert.equal(skip.implementationStatus, 'not-planned')
  assert.equal(skip.plannedInclusion, 'excluded')
  assert.match(skip.statusNote, /D5/)
  assert.match(skip.conceptNote, /不实现随机误差模拟/)
})

test('C4 设备参数保留待核实边界与真实来源', () => {
  assert.equal(SOURCE_INDEX.length, 11)
  assert.deepEqual(SOURCE_INDEX.map(s => s.ref), ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11'])
  const validRefs = new Set(SOURCE_INDEX.map(s => s.ref))
  for (const n of KNOWLEDGE_NODES) for (const r of n.sources.abSources) assert.ok(validRefs.has(r), `${n.id} 虚构来源 ${r}`)
  for (const s of SOURCE_INDEX) assert.match(s.url, /^https:\/\//)
  assert.ok(PENDING_VERIFICATION_ITEMS.length >= 7)
  for (const item of PENDING_VERIFICATION_ITEMS) {
    assert.ok(item.item && item.boundary && item.relatedKnowledgeIds.length > 0, item.id)
    for (const id of item.relatedKnowledgeIds) assert.ok(idSet.has(id), `${item.id} 悬空 ${id}`)
  }
  const pvText = PENDING_VERIFICATION_ITEMS.map(i => i.item + i.boundary).join(' ')
  assert.match(pvText, /铭牌与说明书/)
  assert.match(pvText, /线圈发热/)
  assert.match(pvText, /非 50 Hz/)
  assert.match(KNOWLEDGE_NODES.find(n => short(n.id) === '01-08').sources.pendingVerification[0], /教材常见参考值/)
})

test('C5 S1/S2 目的区分明确、误差因果分组完整', () => {
  assert.deepEqual(EXPERIMENT_CONDITIONS.map(c => c.id), ['S1', 'S2'])
  assert.match(EXPERIMENT_CONDITIONS[0].boardAndFriction, /不要求平衡摩擦力/)
  assert.match(EXPERIMENT_CONDITIONS[1].boardAndFriction, /摩擦补偿/)
  assert.match(EXPERIMENT_CONDITIONS[1].implementationBoundary, /不开发 S2 独立虚拟实验/)
  assert.deepEqual(ERROR_CAUSALITY_GROUPS.map(g => g.id), ['A', 'B', 'C'])
  assert.match(ERROR_CAUSALITY_GROUPS[0].statement, /T_dot=1\/f/)
  assert.match(ERROR_CAUSALITY_GROUPS[2].forbiddenClaim, /不得直接把线圈发热表述为打点周期偏离 1\/f/)
  assert.deepEqual(ERROR_CATEGORY_MAP.map(c => c.category), ['仪器', '系统性', '操作', '测量', '概念辨析'])
  assert.equal(ERROR_CATEGORY_MAP.slice(0, 4).reduce((s, c) => s + c.count, 0), 12)
})

test('C6 适用条件覆盖关键物理约束', () => {
  const byId = new Map(APPLICABILITY_CONDITIONS.map(c => [c.id, c]))
  assert.ok(byId.has('AC-SPACING-SPEED') && /间距增大不等于匀加速/.test(byId.get('AC-SPACING-SPEED').condition))
  assert.ok(byId.has('AC-ACCEL-SIGN') && /a<0 不等于减速/.test(byId.get('AC-ACCEL-SIGN').condition))
  assert.ok(byId.has('AC-ZERO-CROSS') && /不无条件宣称/.test(byId.get('AC-ZERO-CROSS').statement))
  assert.ok(byId.has('AC-ERROR-TYPES') && /确定偏向/.test(byId.get('AC-ERROR-TYPES').statement))
  assert.ok(byId.has('AC-S1-S2') && /不要求平衡摩擦力/.test(byId.get('AC-S1-S2').statement))
  assert.ok(byId.has('AC-TDOT-50HZ') && /50 Hz/.test(byId.get('AC-TDOT-50HZ').statement))
  assert.ok(byId.has('AC-K-COUNT') && /0\.10 s/.test(byId.get('AC-K-COUNT').statement))
  assert.ok(byId.has('AC-DISPLACEMENT-PATH') && /路程/.test(byId.get('AC-DISPLACEMENT-PATH').statement))
  assert.ok(byId.has('AC-VAVG-VEST') && /估算值/.test(byId.get('AC-VAVG-VEST').condition))
  assert.ok(byId.has('AC-FIT-INTERPRET') && /a_fit/.test(byId.get('AC-FIT-INTERPRET').statement))
  assert.ok(byId.has('AC-DOT-QUALITY') && /直连/.test(byId.get('AC-DOT-QUALITY').condition))
  assert.ok(byId.has('AC-CARD-ONLY') && /不实现交互计算/.test(byId.get('AC-CARD-ONLY').statement))
  for (const c of APPLICABILITY_CONDITIONS) {
    for (const id of c.relatedKnowledgeIds) assert.ok(idSet.has(id), `${c.id} 悬空 ${id}`)
  }
  assert.equal(KNOWLEDGE_BUNDLE.applicabilityConditions.length, APPLICABILITY_CONDITIONS.length)
})

test('C7 本阶段未创建任何知识地图 UI 组件', () => {
  const files = readdirSync(resolve(MODULE_DIR, 'knowledge')).sort()
  assert.deepEqual(files, ['knowledgeGraphData.ts', 'types.ts'])
})

test('D1 回归：阶段 C/D/E1/E2/E3/F1 与平台注册、旧运动学模块测试', () => {
  const scripts = [
    'scripts/ticker-physics.test.mjs',
    'scripts/ticker-workflow.test.mjs',
    'scripts/ticker-e1.test.mjs',
    'scripts/ticker-e2.test.mjs',
    'scripts/ticker-e3.test.mjs',
    'scripts/ticker-workspace.test.mjs',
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
