/**
 * 打点计时器虚拟实验模块 —— 阶段 F1 工作区自动化测试
 *
 * 零新增依赖：Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 真实执行 reducer / 参数提取 / 几何生成 / 数据链与映射函数；
 * 静态源码断言仅作为架构约束的补充。
 * 用法：node --test scripts/ticker-workspace.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createServer } from 'vite'

let server
let S
let G
let R
let D
let F
let ADAPTER

const base = 'src/modules/inquiry/ticker-timer/'

function read(rel) {
  return readFileSync(base + rel, 'utf8')
}

function readRoot(rel) {
  return readFileSync(rel, 'utf8')
}

/** 剥离块注释与行注释，仅对真实代码做静态断言 */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

/** 从源码中定位对象字面量并求值，得到真实参数对象（而非字符串匹配） */
function extractObjectLiteral(src, marker, sandbox = {}) {
  const clean = stripComments(src)
  const at = clean.indexOf(marker)
  assert.ok(at >= 0, `未找到标记：${marker}`)
  const brace = clean.indexOf('{', at)
  assert.ok(brace >= 0, `标记后未找到对象字面量：${marker}`)
  let depth = 0
  let quote = null
  for (let i = brace; i < clean.length; i += 1) {
    const ch = clean[i]
    if (quote) {
      if (ch === '\\') { i += 1; continue }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) return runInNewContext(`(${clean.slice(brace, i + 1)})`, sandbox)
    }
  }
  assert.fail(`对象字面量未闭合：${marker}`)
}

const run = (s, action) => S.reduceExperiment(s, action, G.E1_PARAMS.duration)

/** 真实走完阶段 D 全部前置、装配、设备电源与操作顺序 */
function completeExperiment(device = 'electric-spark') {
  let s = S.initialExperimentState()
  for (const step of S.ASSEMBLY_STEPS) s = run(s, { type: 'ASSEMBLE', step: step.id })
  s = run(s, { type: 'SELECT_DEVICE', device })
  s = run(s, { type: 'SELECT_POWER', powerType: 'ac' })
  for (const item of S.PREFLIGHT_LABELS) s = run(s, { type: 'SET_PREFLIGHT', key: item.key, value: true })
  for (const step of S.OPERATION_STEPS.slice(0, 4)) s = run(s, { type: 'OPERATE', step: step.id })
  s = run(s, { type: 'SET_SIM_TIME', time: G.E1_PARAMS.duration })
  s = run(s, { type: 'OPERATE', step: 'observe' })
  s = run(s, { type: 'OPERATE', step: 'finish' })
  return s
}

function confirmAt(state, index, raw) {
  const nav = R.requestSelectCountPoint(state, index)
  assert.equal(nav.kind, 'switch')
  const withDraft = R.updateDraft(nav.state, raw)
  return R.confirmDraft(withDraft)
}

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const url = '/src/modules/inquiry/ticker-timer/'
  S = await server.ssrLoadModule(url + 'state.ts')
  G = await server.ssrLoadModule(url + 'measurement/geometry.ts')
  R = await server.ssrLoadModule(url + 'measurement/data/records.ts')
  D = await server.ssrLoadModule(url + 'measurement/data/derived.ts')
  F = await server.ssrLoadModule(url + 'measurement/data/fitSelection.ts')
  ADAPTER = await server.ssrLoadModule(url + 'DExperimentAdapter.tsx')
})

after(async () => {
  await server?.close()
})

describe('六阶段导航与 D 状态映射', () => {
  it('工作区包含两个平级入口与六个教学阶段', () => {
    const src = stripComments(read('TickerLabWorkspace.tsx'))
    const titles = [
      '认识实验与器材',
      '器材选择与装置搭建',
      '实验操作流程',
      '纸带测量与数据处理',
      '现象与规律探索',
      '误差、安全与总结',
    ]
    for (const title of titles) {
      assert.ok(src.includes(title), `缺少教学阶段：${title}`)
    }
    assert.ok(src.includes('实验工作区'), '缺少实验工作区入口')
    assert.ok(src.includes('知识地图'), '缺少知识地图平级入口')
    assert.ok(src.includes('data-tlw-entry="knowledge-map"'), '缺少知识地图正式入口绑定')
    assert.ok(src.includes('KnowledgeMapWorkspace'), '缺少知识地图正式工作区接入')
    assert.ok(!src.includes('tlw-soon'), '知识地图待开发标识应已移除')
    assert.ok(src.includes('data-tlw-stage-btn={item.id}'), '缺少阶段导航按钮绑定')
    const stageIds = [...src.matchAll(/id:\s*([1-6]),\s*title:/g)].map(m => Number(m[1]))
    assert.deepEqual(stageIds, [1, 2, 3, 4, 5, 6])
  })

  it('教学阶段与 D 内部 reducer phase 明确映射且不绕过门禁', () => {
    const fresh = S.initialExperimentState()
    assert.equal(ADAPTER.resolveAdapterView(1, fresh), 'apparatus')
    assert.equal(ADAPTER.resolveAdapterView(2, fresh), 'assembly')
    assert.equal(ADAPTER.resolveAdapterView(3, fresh), 'power')
    assert.equal(ADAPTER.resolveAdapterView(4, fresh), null)
    assert.equal(ADAPTER.resolveAdapterView(5, fresh), null)
    assert.equal(ADAPTER.resolveAdapterView(6, fresh), null)
    assert.equal(ADAPTER.defaultStageThreePhase(fresh), 'power')

    const attempted = run(fresh, { type: 'SET_PHASE', phase: 'operation' })
    assert.equal(attempted.error?.code, 'PREREQUISITE_MISSING')
    assert.equal(attempted.phase, 'apparatus')
    assert.equal(ADAPTER.resolveAdapterView(3, attempted), 'power')
  })

  it('D 未完成时第四阶段不可进入', () => {
    let s = S.initialExperimentState()
    for (const step of S.ASSEMBLY_STEPS) s = run(s, { type: 'ASSEMBLE', step: step.id })
    s = run(s, { type: 'SELECT_DEVICE', device: 'electromagnetic' })
    s = run(s, { type: 'SELECT_POWER', powerType: 'ac' })
    for (const item of S.PREFLIGHT_LABELS) s = run(s, { type: 'SET_PREFLIGHT', key: item.key, value: true })

    const blocked = run(s, { type: 'SET_PHASE', phase: 'result' })
    assert.equal(blocked.error?.code, 'NOT_FINISHED')
    assert.equal(blocked.finished, false)
    const snap = ADAPTER.buildSnapshot(s)
    assert.equal(snap.finished, false)
    assert.equal(ADAPTER.resolveAdapterView(3, s), 'operation')
  })

  it('D 完成后第四阶段解锁，设备与电源状态真实上报', () => {
    const s = completeExperiment('electric-spark')
    assert.equal(s.finished, true)
    assert.equal(s.phase, 'result')
    assert.equal(s.device, 'electric-spark')
    assert.equal(s.powerType, 'ac')
    assert.equal(s.completedOperations.length, S.OPERATION_STEPS.length)

    const snap = ADAPTER.buildSnapshot(s)
    assert.equal(snap.finished, true)
    assert.equal(snap.device, 'electric-spark')
    assert.equal(snap.powerType, 'ac')
    assert.deepEqual([...snap.completedOperations], S.OPERATION_STEPS.map(step => step.id))
    assert.equal(ADAPTER.resolveAdapterView(3, s), 'result')
  })

  it('工作区阶段一来回切换不改变 D 的实验状态', () => {
    let s = S.initialExperimentState()
    for (const step of S.ASSEMBLY_STEPS.slice(0, 3)) s = run(s, { type: 'ASSEMBLE', step: step.id })
    const before = ADAPTER.buildSnapshot(s)
    for (const stage of [2, 1, 3, 1, 2, 3]) {
      assert.ok(
        ['apparatus', 'assembly', 'power', 'operation', 'result'].includes(
          ADAPTER.resolveAdapterView(stage, s),
        ),
        `阶段 ${stage} 映射异常`,
      )
    }
    assert.deepEqual(ADAPTER.buildSnapshot(s), before)
  })
})

describe('D→E1 参数一致性', () => {
  it('App.tsx、geometry.ts 与 workflow 测试三处参数逐字段一致', () => {
    const workflowSrc = readRoot('scripts/ticker-workflow.test.mjs')
    const duration = Number(workflowSrc.match(/const DURATION\s*=\s*([\d.]+)/)[1])
    const appParams = extractObjectLiteral(read('App.tsx'), 'const PARAMS =')
    const geometryParams = extractObjectLiteral(read('measurement/geometry.ts'), 'export const E1_PARAMS')
    const workflowParams = extractObjectLiteral(workflowSrc, 'const PARAMS =', { DURATION: duration })
    const normalize = obj => JSON.parse(JSON.stringify(obj))
    assert.deepEqual(normalize(appParams), normalize(geometryParams))
    assert.deepEqual(normalize(workflowParams), normalize(geometryParams))
    assert.deepEqual(normalize(G.E1_PARAMS), normalize(geometryParams))
    assert.equal(typeof ADAPTER.resolveAdapterView, 'function')
    assert.equal(typeof ADAPTER.defaultStageThreePhase, 'function')
    assert.equal(typeof ADAPTER.buildSnapshot, 'function')
  })

  it('buildTapeGeometry(E1_PARAMS) 仍产生 51 个原始点与 11 个计数点，间隔 0.10 s', () => {
    const { dots, countPoints } = G.buildTapeGeometry(G.E1_PARAMS)
    assert.equal(dots.length, 51)
    assert.equal(countPoints.length, 11)
    assert.deepEqual(countPoints.map(cp => cp.dotIndex), [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50])
    for (let i = 1; i < countPoints.length; i += 1) {
      assert.ok(Math.abs((countPoints[i].t - countPoints[i - 1].t) - 0.10) < 1e-9)
    }
    assert.equal(dots[0].cm, 0)
    assert.equal(countPoints[0].t, 0)
    assert.ok(Math.abs(countPoints[10].t - 1.00) < 1e-9)
  })

  it('适配层不重复定义 PARAMS 字面量，且 D5 提供真实测量入口', () => {
    const adapter = stripComments(read('DExperimentAdapter.tsx'))
    assert.ok(adapter.includes("import { E1_PARAMS } from './measurement/geometry'"))
    assert.ok(!/const\s+PARAMS\s*=/.test(adapter))
    const tape = stripComments(read('components/TapeResult.tsx'))
    assert.ok(tape.includes('onEnterMeasurement?: () => void'))
    assert.ok(tape.includes('进入纸带测量'))
    assert.ok(tape.includes('onClick={onEnterMeasurement}'))
    assert.ok(tape.includes('下一阶段衔接入口（占位）'), '无回调时须保留独立运行兼容行为')
    const workspace = stripComments(read('TickerLabWorkspace.tsx'))
    assert.ok(workspace.includes('onEnterMeasurement={enterMeasurement}'))
  })
})

describe('E3Controller 唯一实例与隐藏策略', () => {
  it('仅 E3Controller 调用 useMeasurementData，工作区不另建控制器', () => {
    const workspace = stripComments(read('TickerLabWorkspace.tsx'))
    const adapter = stripComments(read('DExperimentAdapter.tsx'))
    const e3 = stripComments(read('measurement/components/E3Controller.tsx'))
    assert.equal((e3.match(/useMeasurementData\(\)/g) ?? []).length, 1)
    assert.ok(!workspace.includes('useMeasurementData'))
    assert.ok(!adapter.includes('useMeasurementData'))
    assert.ok(!workspace.includes('createMeasurementRecords'))
    assert.ok(!workspace.includes('injected ?? own'))
    assert.equal((workspace.match(/<E3Controller\s*\/>/g) ?? []).length, 1, '工作区须恒渲染唯一一份 E3Controller')
    assert.ok(!workspace.includes('{stage === 4 && <E3Controller'), '不得按阶段条件挂载 E3Controller')
  })

  it('隐藏规则使用保尺寸隐藏，禁止 display:none', () => {
    const css = stripComments(read('workspace.css'))
    const match = css.match(/\.tlw-layer\.tlw-hidden\s*\{([^}]+)\}/)
    assert.ok(match, '缺少 .tlw-layer.tlw-hidden 规则')
    const body = match[1]
    assert.ok(body.includes('position: absolute'))
    assert.ok(body.includes('width: 100%'))
    assert.ok(body.includes('visibility: hidden'))
    assert.ok(body.includes('pointer-events: none'))
    assert.ok(!/display\s*:\s*none/.test(css), '禁止使用 display:none 隐藏常驻阶段')
    assert.ok(/\.tlw-stage-host\s*\{[^}]*position:\s*relative/.test(css), '隐藏绝对定位父容器须明确位置与宽度')
    assert.ok(/\.tlw-stage-host\s*\{[^}]*width:\s*100%/.test(css), '隐藏绝对定位父容器须有明确宽度')
  })

  it('新增工作区代码的学生可见文案不含开发术语', () => {
    const forbidden = ['阶段 E1', '阶段 E2', '阶段 E3', 'derivedRevision', 'useMeasurementData', 'analyze(', 'reducer phase', 'μ =']
    for (const rel of ['TickerLabWorkspace.tsx', 'DExperimentAdapter.tsx']) {
      const src = stripComments(read(rel))
      for (const word of forbidden) {
        assert.ok(!src.includes(word), `${rel} 学生可见文案含开发术语：${word}`)
      }
    }
  })
})

describe('测量与分析状态数据链（补充真实执行验证）', () => {
  it('10 点确认后 derivedRevision = 10 且完整分析就绪，原文保留', () => {
    let s = R.createMeasurementRecords()
    const raws = {
      1: '2.10', 2: '4.40', 3: '6.90', 4: '9.60', 5: '12.50',
      6: '15.60', 7: '18.90', 8: '22.40', 9: '26.10', 10: '30.00',
    }
    for (let j = 1; j <= 10; j += 1) s = confirmAt(s, j, raws[j])
    assert.equal(s.derivedRevision, 10)
    assert.equal(s.points[4].confirmedReading.rawReading, '12.50')
    const derived = D.computeDerived(s)
    assert.equal(derived.completeReady, true)
    assert.equal(derived.estimates.length, 9)
    assert.equal(derived.analysis.student !== null, true)
    assert.ok(Math.abs(derived.analysis.deltaTCount - 0.10) < 1e-9)
  })

  it('重测仅覆盖单点并递增 derivedRevision，其余原文不变', () => {
    let s = R.createMeasurementRecords()
    for (let j = 1; j <= 10; j += 1) s = confirmAt(s, j, (2.1 * j).toFixed(2))
    const before = D.computeDerived(s)
    let next = R.requestSelectCountPoint(s, 5).state
    next = R.updateDraft(next, '12.5')
    next = R.confirmDraft(next)
    assert.equal(next.derivedRevision, 11)
    assert.equal(next.points[4].confirmedReading.rawReading, '12.5')
    assert.equal(next.points[4].confirmedReading.revision, 2)
    assert.equal(next.points[3].confirmedReading.rawReading, (2.1 * 4).toFixed(2))
    const after = D.computeDerived(next)
    assert.equal(after.derivedRevision, 11)
    assert.equal(before.derivedRevision, 10)
  })

  it('拟合排除按索引保留、聚焦范围校验可用（与状态保持对应）', () => {
    let s = R.createMeasurementRecords()
    for (let j = 1; j <= 10; j += 1) s = confirmAt(s, j, (2.1 * j).toFixed(2))
    const derived = D.computeDerived(s)
    const excluded = [3, 7]
    const selection = F.computeFitSelection(derived.estimates, excluded)
    assert.deepEqual(selection.points.map(e => e.index).filter(i => excluded.includes(i)), [])
    assert.equal(selection.points.length, derived.estimates.length - 2)
    assert.deepEqual(selection.ignoredExcludedIndices, [])
    assert.ok(selection.fit !== null)
    assert.equal(selection.status, 'ready')
    const focus = F.validateFocusRange('0.0', '0.6')
    assert.equal(focus.valid, true)
    assert.equal(focus.range.min, 0)
    assert.equal(focus.range.max, 0.6)
    assert.equal(focus.message, null)
    const invalid = F.validateFocusRange('0.6', '0.2')
    assert.equal(invalid.valid, false)
    assert.equal(invalid.range, null)
    assert.ok(invalid.message !== null)
  })
})
