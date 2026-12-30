/**
 * 打点计时器虚拟实验模块 —— 阶段 F2b 专项自动化测试
 *
 * 用法：node --test scripts/ticker-f2b.test.mjs
 * 说明：A 内容完整性 / B 数据一致性 / C 状态与只读保护（源码级断言）/ D 全量回归。
 * 浏览器实测另行统计，不以本文件节点测试替代。
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

import {
  APPLICABILITY_CONDITIONS,
  ERROR_CATEGORY_MAP,
  ERROR_CAUSALITY_GROUPS,
  EXPERIMENT_CONDITIONS,
  PENDING_VERIFICATION_ITEMS,
  STAGE_FIVE_TEACHING_TOPICS,
  STAGE_SIX_TEACHING_TOPICS,
  TEN_QUESTIONS_EVIDENCE_CHAIN,
} from '../src/modules/inquiry/ticker-timer/knowledge/knowledgeGraphData.ts'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const BASE = 'src/modules/inquiry/ticker-timer/'

let server
let R
let D
let F
let A
let G

function read(rel) {
  return readFileSync(resolve(ROOT, BASE + rel), 'utf8')
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function confirmAt(state, index, raw) {
  const nav = R.requestSelectCountPoint(state, index)
  assert.equal(nav.kind, 'switch')
  return R.confirmDraft(R.updateDraft(nav.state, raw))
}

function stateWithPrefix(m, overrides = {}) {
  let s = R.createMeasurementRecords()
  for (let j = 1; j <= m; j += 1) {
    s = confirmAt(s, j, overrides[j] ?? String((2.1 * j + 0.1 * j * (j - 1)).toFixed(2)))
  }
  return s
}

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const url = '/' + BASE
  R = await server.ssrLoadModule(url + 'measurement/data/records.ts')
  D = await server.ssrLoadModule(url + 'measurement/data/derived.ts')
  F = await server.ssrLoadModule(url + 'measurement/data/fitSelection.ts')
  A = await server.ssrLoadModule(url + 'analysis.ts')
  G = await server.ssrLoadModule(url + 'measurement/geometry.ts')
})

after(async () => {
  await server?.close()
})

describe('A 内容完整性', () => {
  it('A1 阶段五五个主题与阶段六四个主题来自 F2a 冻结数据并全部渲染', () => {
    assert.deepEqual(STAGE_FIVE_TEACHING_TOPICS.map(t => t.id), ['5.1', '5.2', '5.3', '5.4', '5.5'])
    assert.deepEqual(STAGE_SIX_TEACHING_TOPICS.map(t => t.id), ['6.1', '6.2', '6.3', '6.4'])
    const s5 = stripComments(read('StageFiveExplore.tsx'))
    const s6 = stripComments(read('StageSixSummary.tsx'))
    assert.ok(s5.includes('STAGE_FIVE_TEACHING_TOPICS.map'))
    assert.ok(s5.includes('data-topic-id={topic.id}'))
    for (const t of STAGE_SIX_TEACHING_TOPICS) assert.ok(s6.includes(`data-topic-id="${t.id}"`))
    assert.equal(APPLICABILITY_CONDITIONS.length, 13)
    assert.equal(PENDING_VERIFICATION_ITEMS.length, 7)
  })

  it('A2 十问证据链完整呈现，无评分、考试、成绩与通关判定', () => {
    assert.equal(TEN_QUESTIONS_EVIDENCE_CHAIN.length, 10)
    assert.deepEqual(TEN_QUESTIONS_EVIDENCE_CHAIN.map(q => q.order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    const s6 = stripComments(read('StageSixSummary.tsx'))
    assert.ok(s6.includes('TEN_QUESTIONS_EVIDENCE_CHAIN.map'))
    assert.ok(s6.includes('观察 · 证据 · 解释 · 反思'))
    for (const file of ['StageFiveExplore.tsx', 'StageSixSummary.tsx']) {
      const src = stripComments(read(file)).toLowerCase()
      for (const banned of ['score', 'grade', 'exam', 'ranking', '得分', '正确答案', '判分结果']) {
        assert.ok(!src.includes(banned), `${file} 不得包含评分/考试内容：${banned}`)
      }
    }
  })

  it('A3 S1/S2 目的区分明确，S2 仅知识拓展无独立实验参数控制', () => {
    assert.equal(EXPERIMENT_CONDITIONS.length, 2)
    const s1 = EXPERIMENT_CONDITIONS.find(c => c.id === 'S1')
    const s2 = EXPERIMENT_CONDITIONS.find(c => c.id === 'S2')
    assert.ok(s1.title.includes('速度随时间变化'))
    assert.ok(s1.purpose.includes('v-t'))
    assert.ok(s1.boardAndFriction.includes('一般水平放置'))
    assert.ok(!s1.boardAndFriction.includes('需摩擦补偿'))
    assert.ok(s2.boardAndFriction.includes('摩擦补偿'))
    assert.ok(s2.implementationBoundary.includes('不新增 S1 交互参数'))
    const s5 = stripComments(read('StageFiveExplore.tsx'))
    assert.ok(s5.includes('EXPERIMENT_CONDITIONS'))
    assert.ok(s5.includes('S2 仅作知识拓展与条件对照'))
    assert.ok(!s5.includes('<input') && !s5.includes('slider'))
  })

  it('A4 误差 A/B/C 因果分组与四类 12 项归因映射完整', () => {
    assert.deepEqual(ERROR_CAUSALITY_GROUPS.map(g => g.id), ['A', 'B', 'C'])
    assert.equal(ERROR_CATEGORY_MAP.filter(r => r.category !== '概念辨析').reduce((n, r) => n + r.count, 0), 12)
    assert.ok(ERROR_CAUSALITY_GROUPS[0].statement.includes('T_dot=1/f'))
    assert.ok(ERROR_CAUSALITY_GROUPS[1].factors.length === 5)
    assert.ok(ERROR_CAUSALITY_GROUPS[2].forbiddenClaim.includes('线圈发热'))
    const s6 = stripComments(read('StageSixSummary.tsx'))
    assert.ok(s6.includes('ERROR_CAUSALITY_GROUPS.map'))
    assert.ok(s6.includes('ERROR_CATEGORY_MAP.map'))
    assert.ok(s6.includes('data-f2b="error-causality"'))
    assert.ok(s6.includes('data-f2b="error-category-map"'))
  })

  it('A5 无随机误差模拟、无逐差法交互计算且适用条件明确标注', () => {
    for (const file of ['StageFiveExplore.tsx', 'StageSixSummary.tsx', 'MeasurementReadOnlyGuard.tsx']) {
      const src = stripComments(read(file))
      assert.ok(!/Math\.random|randomError|扰动模拟/.test(src), `${file} 不得添加随机误差模拟`)
    }
    const s5 = stripComments(read('StageFiveExplore.tsx'))
    assert.ok(s5.includes('KM-04-08'))
    assert.ok(s5.includes('不实现逐差法交互计算器'))
    for (const id of ['AC-SPACING-SPEED', 'AC-ACCEL-SIGN', 'AC-ZERO-CROSS', 'AC-ERROR-TYPES', 'AC-S1-S2']) {
      assert.ok(APPLICABILITY_CONDITIONS.some(c => c.id === id))
    }
    assert.ok(APPLICABILITY_CONDITIONS.find(c => c.id === 'AC-ZERO-CROSS').statement.includes('不无条件宣称必然折返'))
  })
})

describe('B 数据一致性', () => {
  it('B1 理论、学生测量、拟合结果分离；F2b 不新增独立物理或拟合计算', () => {
    const e3 = stripComments(read('measurement/components/E3Controller.tsx'))
    assert.equal((e3.match(/useMeasurementData\(\)/g) ?? []).length, 1)
    assert.ok(e3.includes('<E2MeasurementView controller={controller} />'))
    assert.ok(e3.includes('<E3ResultView'))

    for (const file of ['StageFiveExplore.tsx', 'StageSixSummary.tsx', 'MeasurementReadOnlyGuard.tsx']) {
      const src = stripComments(read(file))
      assert.ok(!src.includes('useMeasurementData('), `${file} 不得调用测量 Hook`)
      assert.ok(!src.includes('analyze('), `${file} 不得另建理论分析`)
      assert.ok(!src.includes('computeFitSelection('), `${file} 不得另建拟合计算`)
      assert.ok(!src.includes('leastSquaresFit'), `${file} 不得另建拟合算法`)
    }
    const ws = stripComments(read('TickerLabWorkspace.tsx'))
    assert.equal((ws.match(/<E3Controller\s*\/?>/g) ?? []).length, 1)
    assert.equal((ws.match(/useMeasurementData\(\)/g) ?? []).length, 0)
  })

  it('B2 无学生读数时不伪造测量结果，只显示理论知识与证据缺失提示', () => {
    const state = R.createMeasurementRecords()
    const derived = D.computeDerived(state)
    assert.equal(derived.completeReady, false)
    const rows = F.buildResultRows(state, derived)
    assert.equal(F.computeFitSelection(derived.estimates, []).fit, null)
    assert.equal(rows[0].rawReading, '0.00', 'p0 为固定零点约定，不属学生读数')
    for (const row of rows.filter(r => !r.origin)) {
      assert.equal(row.rawReading, null, '未测量行不得填入理论读数')
    }
    const s5 = stripComments(read('StageFiveExplore.tsx'))
    const s6 = stripComments(read('StageSixSummary.tsx'))
    assert.ok(s5.includes('readyForEvidence'))
    assert.ok(s5.includes('data-f2b="stage5-no-data"'))
    assert.ok(s6.includes('data-f2b="stage6-no-data"'))
    assert.ok(s5.includes('不伪造学生测量结果'))
    assert.ok(s6.includes('不给出基于本次纸带的实验结论'))
  })

  it('B3 原始输入保持不变，修改读数后分析结果按唯一数据链更新', () => {
    const before = stateWithPrefix(10)
    const derivedBefore = D.computeDerived(before)
    assert.equal(derivedBefore.completeReady, true)
    const rowsBefore = F.buildResultRows(before, derivedBefore)
    assert.equal(rowsBefore[3].rawReading, before.points[2].confirmedReading.rawReading)

    const after = confirmAt(before, 3, '7.15')
    for (const p of before.points) {
      if (p.index === 3) continue
      const q = after.points.find(x => x.index === p.index)
      assert.deepEqual(q.confirmedReading, p.confirmedReading, '重测单点不得改变其他点已确认读数')
    }
    assert.equal(after.points[2].confirmedReading.rawReading, '7.15')
    assert.equal(after.points[2].confirmedReading.revision, 2)
    const derivedAfter = D.computeDerived(after)
    assert.ok(derivedAfter.derivedRevision > derivedBefore.derivedRevision)
    const rowsAfter = F.buildResultRows(after, derivedAfter)
    assert.equal(rowsAfter[3].rawReading, '7.15')
    assert.notEqual(rowsAfter[3].avgVelocity, rowsBefore[3].avgVelocity)
    assert.notEqual(rowsAfter[2].vEst, rowsBefore[2].vEst, 'p3 读数经唯一数据链影响邻点中间时刻速度估算')
    assert.notEqual(rowsAfter[4].vEst, rowsBefore[4].vEst)
    const theory = A.analyze({ params: G.E1_PARAMS })
    assert.equal(theory.deltaTCount, derivedAfter.analysis.deltaTCount, '理论层与学生层保持同源且分离')
  })

  it('B4 拟合手动排除点仅影响拟合，不删除原始点与数据表行', () => {
    const state = stateWithPrefix(10)
    const derived = D.computeDerived(state)
    const rows = F.buildResultRows(state, derived)
    const full = F.computeFitSelection(derived.estimates, [])
    const excluded = F.computeFitSelection(derived.estimates, [2])
    assert.equal(full.points.length, derived.estimates.length)
    assert.equal(excluded.points.length, derived.estimates.length - 1)
    assert.ok(full.fit && excluded.fit, '排除单点后仍应产生拟合结果')
    assert.equal(rows.length, 11)
    assert.equal(state.points.filter(p => p.confirmedReading !== null).length, 10)
    assert.equal(state.points[2].confirmedReading.rawReading, rows[3].rawReading)
  })
})

describe('C 状态与只读保护（源码级）', () => {
  const ws = stripComments(read('TickerLabWorkspace.tsx'))
  const guard = stripComments(read('MeasurementReadOnlyGuard.tsx'))
  const css = read('workspace.css')

  it('C1 阶段五、六进入只读保护，返回阶段四恢复编辑，D/E 常驻单实例', () => {
    assert.ok(ws.includes('const measurementReadOnly = stage !== 4'))
    assert.ok(ws.includes('<MeasurementReadOnlyGuard'))
    assert.ok(ws.includes('locked={measurementReadOnly}'))
    assert.ok(ws.includes('showMeasurement ? \'\' : \'tlw-hidden\''))
    assert.ok(ws.includes('readyForEvidence = measurementUnlocked && confirmedCount > 0'))
    assert.ok(ws.includes('<DExperimentAdapter'))
    assert.ok(ws.includes('<StageFiveExplore'))
    assert.ok(ws.includes('<StageSixSummary'))
  })

  it('C2 M1 采用 inert + 保尺寸视觉隐藏 + 可信用户事件阻断 + 焦点撤离', () => {
    assert.ok(guard.includes("EDITABLE_ROOT = '[data-e2=\"e2-app\"]'"))
    assert.ok(guard.includes("setAttribute('inert', '')"))
    assert.ok(guard.includes("setAttribute('aria-hidden', 'true')"))
    assert.ok(guard.includes("setAttribute('data-tlw-readonly', 'locked')"))
    assert.ok(guard.includes('active.blur()'))
    assert.ok(guard.includes('blockEditableEvent'))
    assert.ok(guard.includes('stopImmediatePropagation()'))
    assert.ok(!guard.includes('event.isTrusted'), '须同时覆盖程序化 DOM 用户事件')
    assert.ok(css.includes('.tlw-guard-locked [data-e2="e2-app"]'))
    assert.ok(css.includes('visibility: hidden'))
    assert.ok(!/\.tlw-guard-locked \[data-e2="e2-app"\][\s\S]{0,240}display:\s*none/.test(css))
  })

  it('C3 不锁定 E3 结果区、分析功能及合法阶段导航', () => {
    assert.ok(!guard.includes('[data-e3="e3-results"]'))
    assert.ok(css.includes('.tlw-layer.tlw-hidden'))
    assert.ok(css.includes('.tlw-layer[data-tlw-layer="stage5"]'))
    assert.ok(css.includes('.tlw-layer[data-tlw-readonly="locked"]'))
    assert.ok(ws.includes('data-tlw="next-stage"'))
    assert.ok(ws.includes('data-tlw="prev-stage"'))
    assert.ok(ws.includes('const locked = item.id === 4 && !measurementUnlocked'))
  })

  it('C4 不新增第二套测量状态，阶段四入口自由开放', () => {
    assert.ok(ws.includes('useState(0)'))
    assert.ok(ws.includes('onConfirmedCountChange'))
    assert.ok(!ws.includes('createMeasurementRecords'))
    assert.ok(!ws.includes('confirmDraft'))
    assert.ok(!ws.includes('useMeasurementData'))
    assert.ok(ws.includes('const measurementUnlocked = true'))
    assert.ok(ws.includes('const enterMeasurement = useCallback(() => {'))
    assert.ok(ws.includes('setStage(4)'))
    assert.ok(ws.includes('disabled={stage === 6 || (stage === 3 && !measurementUnlocked)}'))
  })

  it('C5 阶段五、六之间切换仅跳转阶段，不派发任何数据写入', () => {
    for (const file of ['StageFiveExplore.tsx', 'StageSixSummary.tsx']) {
      const src = stripComments(read(file))
      assert.ok(src.includes('onJumpToStage'))
      assert.ok(!src.includes('onConfirm') && !src.includes('onRemeasure') && !src.includes('onDraftChange'))
      assert.ok(!src.includes('onToggleExclude') && !src.includes('onApplyFocus'))
      assert.ok(!src.includes('window.dispatchEvent'))
    }
  })
})

describe('D 全量回归', () => {
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT

  function runNodeTest(script) {
    const out = execFileSync(process.execPath, ['--test', script], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env,
    })
    assert.match(out, /# fail 0\b/, `${script} 回归失败`)
    assert.match(out, /# pass \d+/, `${script} 无通过计数`)
    return out
  }

  it('D1 全部既有 ticker 测试与 F2a 测试通过', () => {
    for (const script of [
      'scripts/ticker-physics.test.mjs',
      'scripts/ticker-workflow.test.mjs',
      'scripts/ticker-e1.test.mjs',
      'scripts/ticker-e2.test.mjs',
      'scripts/ticker-e3.test.mjs',
      'scripts/ticker-workspace.test.mjs',
      'scripts/ticker-f2a.test.mjs',
    ]) runNodeTest(script)
  })

  it('D2 旧运动学模块与注册中心测试通过', () => {
    for (const script of ['scripts/physics.test.mjs', 'scripts/registry.test.mjs']) runNodeTest(script)
  })

  it('D3 registry 检查、lint、production build 与配置只读状态', () => {
    execFileSync('pnpm', ['run', 'check:registry'], { cwd: ROOT, encoding: 'utf8', env })
    const lint = execFileSync('pnpm', ['run', 'lint'], { cwd: ROOT, encoding: 'utf8', env })
    assert.match(lint, /Found 1 warning and 0 errors\./, 'lint 不得新增警告或错误')
    execFileSync('pnpm', ['run', 'build'], { cwd: ROOT, encoding: 'utf8', env })
    const coreConfigs = ['vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json']
    const configDiff = execFileSync('git', ['diff', '--exit-code', '--', ...coreConfigs], {
      cwd: ROOT, encoding: 'utf8', env,
    })
    assert.equal(configDiff.trim(), '')
    // 三维技术基础获准新增 three / @types/three；核心依赖与已有版本不得改动
    const addedOnly = (diff) => diff.split('\n')
      .filter((line) => !line.startsWith('---') && !line.startsWith('+++') && !line.startsWith('@@'))
      .every((line) => !line.startsWith('-'))
    const basePkg = JSON.parse(execFileSync('git', ['show', 'HEAD:package.json'], { cwd: ROOT, encoding: 'utf8', env }))
    const currPkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'))
    for (const field of ['dependencies', 'devDependencies']) {
      for (const [name, version] of Object.entries(basePkg[field])) {
        assert.equal(currPkg[field][name], version, `${field} 中 ${name} 版本不得改动`)
      }
    }
    assert.deepEqual(
      Object.keys(currPkg.dependencies).filter((k) => !(k in basePkg.dependencies)),
      ['three'],
      'dependencies 仅新增 three',
    )
    assert.deepEqual(
      Object.keys(currPkg.devDependencies).filter((k) => !(k in basePkg.devDependencies)),
      ['@types/three'],
      'devDependencies 仅新增 @types/three',
    )
    const lockDiff = execFileSync('git', ['diff', '--', 'pnpm-lock.yaml'], { cwd: ROOT, encoding: 'utf8', env })
    assert.ok(addedOnly(lockDiff), 'pnpm-lock.yaml 只允许新增三维依赖，不得改动既有版本')
  })
})
