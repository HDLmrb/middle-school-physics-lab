/**
 * 打点计时器虚拟实验模块 —— 阶段 E3 数据分析与图像展示自动化测试
 *
 * 零新增依赖：Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/ticker-e3.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

let server
let R
let D
let F
let A
let G

const base = 'src/modules/inquiry/ticker-timer/'

function read(rel) {
  return readFileSync(base + rel, 'utf8')
}

/** 剥离块注释与行注释，仅对真实代码做静态断言 */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function confirmAt(state, index, raw) {
  const nav = R.requestSelectCountPoint(state, index)
  assert.equal(nav.kind, 'switch')
  const withDraft = R.updateDraft(nav.state, raw)
  return R.confirmDraft(withDraft)
}

/** 通过连续确认 p1..pm 生成指定前缀长度状态 */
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
  const url = '/src/modules/inquiry/ticker-timer/'
  R = await server.ssrLoadModule(url + 'measurement/data/records.ts')
  D = await server.ssrLoadModule(url + 'measurement/data/derived.ts')
  F = await server.ssrLoadModule(url + 'measurement/data/fitSelection.ts')
  A = await server.ssrLoadModule(url + 'analysis.ts')
  G = await server.ssrLoadModule(url + 'measurement/geometry.ts')
})

after(async () => {
  await server?.close()
})

describe('架构与单实例共享', () => {
  it('E2 受控视图拆分：E2MeasurementView 不调用 Hook，E2Controller 保持零 props 入口', () => {
    const view = stripComments(read('measurement/components/E2MeasurementView.tsx'))
    const entry = stripComments(read('measurement/components/E2Controller.tsx'))
    assert.ok(!view.includes('useMeasurementData('), 'E2MeasurementView 不得调用 useMeasurementData')
    assert.match(view, /controller:\s*MeasurementController/)
    assert.match(view, /data-e2="e2-app"/)
    assert.match(view, /MeasurementRecordPanel/)
    assert.match(view, /E1App bridge/)
    assert.match(view, /data-e2="leave-dialog"/)
    assert.match(entry, /export default function E2Controller\(\)/)
    assert.equal((entry.match(/useMeasurementData\(\)/g) ?? []).length, 1)
    assert.match(entry, /<E2MeasurementView controller=\{controller\} \/>/)
  })

  it('Hook 单实例架构：仅 E3Controller 调用一次，E3 子组件不调用 Hook，禁用 injected ?? own', () => {
    const ctrl = stripComments(read('measurement/components/E3Controller.tsx'))
    assert.equal((ctrl.match(/useMeasurementData\(\)/g) ?? []).length, 1)
    assert.ok(!ctrl.includes('injected ?? own'))
    const children = [
      'E3ResultView.tsx', 'DataResultTable.tsx', 'VChartView.tsx',
      'FitSummaryPanel.tsx', 'TheoryComparePanel.tsx', 'E2MeasurementView.tsx',
    ]
    for (const f of children) {
      assert.ok(!stripComments(read('measurement/components/' + f)).includes('useMeasurementData('), `${f} 不得调用 Hook`)
    }
  })

  it('同一个 controller 引用传给 E2MeasurementView 与 E3ResultView', () => {
    const ctrl = read('measurement/components/E3Controller.tsx')
    assert.match(ctrl, /<E2MeasurementView controller=\{controller\} \/>/)
    assert.match(ctrl, /<E3ResultView[\s\S]*controller=\{controller\}/)
  })

  it('样式前缀隔离：analysis.css 仅使用 te-e3- 前缀且不修改 measurement.css', () => {
    const css = read('measurement/analysis.css')
    assert.ok(css.includes('.te-e3-'))
    assert.ok(!read('measurement/measurement.css').includes('te-e3-'))
  })
})

describe('数据表、渐进门槛与同步', () => {
  it('m=0/1/2/3/9/10 渐进门槛与表格行数正确，理论值不填入学生行', () => {
    const cases = [
      [0, 0, 0, 0],
      [1, 2, 0, 0],
      [2, 3, 2, 0],
      [3, 4, 3, 2],
      [9, 10, 9, 8],
      [10, 11, 10, 9],
    ]
    for (const [m, pts, intervals, estimates] of cases) {
      const s = stateWithPrefix(m)
      const derived = D.computeDerived(s)
      assert.equal(derived.prefixLength, m)
      assert.equal(derived.studentPoints?.length ?? 0, pts, `m=${m} 位置数`)
      assert.equal(derived.intervals?.length ?? 0, intervals, `m=${m} 区间数`)
      assert.equal(derived.estimates?.length ?? 0, estimates, `m=${m} 估算数`)
      assert.equal(derived.completeReady, m === 10)
      const rows = F.buildResultRows(s, derived)
      assert.equal(rows.length, 11)
      assert.equal(rows[0].rawReading, '0.00')
      assert.equal(rows[0].origin, true)
      for (let j = m + 1; j <= 10; j += 1) {
        assert.equal(rows[j].rawReading, null, `m=${m} 未测 p${j} 不得填理论值`)
        assert.equal(rows[j].deltaX, null)
        assert.equal(rows[j].vEst, null)
      }
    }
  })

  it('原始读数共享与字符串保留：12.5 与 12.50 分别保留，不补零', () => {
    const s = stateWithPrefix(5, { 4: '12.5', 5: '12.50' })
    const derived = D.computeDerived(s)
    const rows = F.buildResultRows(s, derived)
    assert.equal(rows[4].rawReading, '12.5')
    assert.equal(rows[5].rawReading, '12.50')
    assert.equal(R.getConfirmedRawMap(s)[4], '12.5')
    assert.equal(R.getConfirmedRawMap(s)[5], '12.50')
    assert.equal(rows[4].dCm, 12.5)
    assert.equal(rows[5].dCm, 12.5)
  })

  it('derivedRevision 同步：草稿变化不触发重算，成功确认后同步递增', () => {
    let s = stateWithPrefix(3)
    const rev0 = s.derivedRevision
    const rows0 = F.buildResultRows(s, D.computeDerived(s))
    s = R.requestSelectCountPoint(s, 4).state
    s = R.updateDraft(s, '9.60')
    assert.equal(s.derivedRevision, rev0)
    s = R.updateDraft(s, 'abc')
    assert.equal(s.derivedRevision, rev0)
    s = R.cancelDraft(s)
    assert.equal(s.derivedRevision, rev0)
    assert.deepEqual(F.buildResultRows(s, D.computeDerived(s)), rows0)

    const s2 = confirmAt(s, 4, '9.60')
    assert.equal(s2.derivedRevision, rev0 + 1)
    const rows2 = F.buildResultRows(s2, D.computeDerived(s2))
    assert.equal(rows2[4].rawReading, '9.60')
    assert.notEqual(rows2[3].vEst, rows0[3].vEst)
  })

  it('重测同步与稀疏数据隔离', () => {
    let s = stateWithPrefix(4)
    const rev0 = s.derivedRevision
    s = confirmAt(s, 2, '4.45')
    assert.equal(s.derivedRevision, rev0 + 1)
    const derived = D.computeDerived(s)
    const rows = F.buildResultRows(s, derived)
    assert.equal(rows[2].rawReading, '4.45')
    assert.equal(derived.prefixLength, 4)

    let sparse = stateWithPrefix(5)
    sparse = confirmAt(sparse, 7, '18.90')
    const dSparse = D.computeDerived(sparse)
    assert.deepEqual(dSparse.sparseIndices, [7])
    assert.equal(dSparse.prefixLength, 5)
    const rowsSparse = F.buildResultRows(sparse, dSparse)
    assert.equal(rowsSparse[7].rawReading, '18.90')
    assert.equal(rowsSparse[7].sparse, true)
    assert.equal(rowsSparse[7].vEst, null)
    assert.equal(rowsSparse[7].deltaX, null)
  })
})

describe('理论数据、v-t 与最小二乘拟合', () => {
  it('analyze({ params }) 纯理论来源与 m=10 一致性', () => {
    const theoryBundle = A.analyze({ params: G.E1_PARAMS })
    assert.equal(theoryBundle.student, null)
    assert.equal(theoryBundle.vChart.studentFit, null)
    assert.equal(theoryBundle.vChart.theory.length, 11)
    const s = stateWithPrefix(10, { 1: '2.10', 2: '4.40', 3: '6.90', 4: '9.60', 5: '12.50', 6: '15.60', 7: '18.90', 8: '22.40', 9: '26.10', 10: '30.00' })
    const derived = D.computeDerived(s)
    assert.equal(F.theoryMatchesAnalysis(theoryBundle, derived.analysis), true)
    assert.equal(theoryBundle.vChart.theory[0].vTrue, 0.2)
    assert.equal(theoryBundle.vChart.theory[10].vTrue, 0.4)
  })

  it('v-t 学生估算点取中间时刻，来源为阶段 C 估算结果', () => {
    const s = stateWithPrefix(10, { 1: '2.10', 2: '4.40', 3: '6.90', 4: '9.60', 5: '12.50', 6: '15.60', 7: '18.90', 8: '22.40', 9: '26.10', 10: '30.00' })
    const derived = D.computeDerived(s)
    assert.deepEqual(derived.estimates.map(e => e.index), [1, 2, 3, 4, 5, 6, 7, 8, 9])
    assert.deepEqual(derived.estimates.map(e => Number(e.t.toFixed(2))), [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9])
    assert.ok(derived.estimates.every(e => e.source === 'student-estimate'))
    assert.ok(Math.abs(derived.estimates[0].vEst - 0.22) < 1e-9)
  })

  it('最小二乘拟合全选一致，residuals 按 index 映射', () => {
    const s = stateWithPrefix(10, { 1: '2.10', 2: '4.40', 3: '6.90', 4: '9.60', 5: '12.50', 6: '15.60', 7: '18.90', 8: '22.40', 9: '26.10', 10: '30.00' })
    const derived = D.computeDerived(s)
    const sel = F.computeFitSelection(derived.estimates, [])
    assert.equal(sel.status, 'ready')
    assert.equal(sel.fit.pointCount, 9)
    assert.ok(Math.abs(sel.fit.aFit - derived.analysis.vChart.studentFit.aFit) < 1e-12)
    assert.ok(Math.abs(sel.fit.v0Fit - derived.analysis.vChart.studentFit.v0Fit) < 1e-12)
    sel.points.forEach((p, i) => assert.equal(sel.residualsByIndex[p.index], derived.analysis.vChart.studentFit.residuals[i]))
  })

  it('拟合点数门槛：<2 不拟合，=2 弱提示，≥3 正常，排除后 <2 禁用', () => {
    const s = stateWithPrefix(10)
    const est = D.computeDerived(s).estimates
    assert.equal(F.computeFitSelection(null, []).status, 'no-estimates')
    assert.equal(F.computeFitSelection(est.slice(0, 1), []).fit, null)
    assert.equal(F.computeFitSelection(est.slice(0, 2), []).status, 'two-points')
    assert.equal(F.computeFitSelection(est.slice(0, 3), []).status, 'ready')
    assert.equal(F.computeFitSelection(est.slice(0, 3), [1, 2]).fit, null)
    assert.equal(F.computeFitSelection(est.slice(0, 3), [1, 2]).status, 'insufficient-after-exclude')
  })

  it('手动排除按 index 保留，不存在 index 自动忽略，恢复全选还原', () => {
    const s = stateWithPrefix(10)
    const est = D.computeDerived(s).estimates
    const excluded = [3, 99]
    const sel = F.computeFitSelection(est, excluded)
    assert.equal(sel.points.length, 8)
    assert.ok(sel.points.every(p => p.index !== 3))
    assert.deepEqual(sel.ignoredExcludedIndices, [99])
    assert.equal(sel.residualsByIndex[3], undefined)
    assert.equal(Object.keys(sel.residualsByIndex).length, 8)
    assert.equal(F.computeFitSelection(est, []).points.length, 9)
  })

  it('聚焦范围校验与窗口外点数，且不影响拟合输入', () => {
    assert.equal(F.validateFocusRange('0.45', '0.15').valid, false)
    assert.equal(F.validateFocusRange('abc', '0.45').valid, false)
    assert.deepEqual(F.validateFocusRange('0.15', '0.45').range, { min: 0.15, max: 0.45 })
    const theory = A.analyze({ params: G.E1_PARAMS }).vChart.theory
    const full = F.fullRangeBounds(theory, [])
    assert.ok(full.min < 0.2 && full.max > 0.4)

    const overrides = {}
    for (let j = 1; j <= 10; j += 1) overrides[j] = (2.1 * j + 0.1 * j * (j - 1)).toFixed(2)
    overrides[7] = '999'
    const s = stateWithPrefix(10, overrides)
    const derived = D.computeDerived(s)
    const rows = F.buildResultRows(s, derived)
    assert.equal(rows[7].rawReading, '999')
    const focus = { min: 0.15, max: 0.45 }
    const outside = F.outsideFocusEstimates(derived.estimates, focus)
    assert.deepEqual(outside.map(e => e.index), [6, 8])
    assert.equal(F.outsideFocusEstimates(derived.estimates, F.fullRangeBounds(theory, derived.estimates)).length, 0)
    const fitBefore = F.computeFitSelection(derived.estimates, [])
    assert.equal(fitBefore.points.length, 9)
    assert.ok(Math.abs(fitBefore.fit.aFit + 16.135) < 1e-3)
  })

  it('表格、图像与拟合面板联动接口一致', () => {
    const table = read('measurement/components/DataResultTable.tsx')
    const chart = read('measurement/components/VChartView.tsx')
    const fit = read('measurement/components/FitSummaryPanel.tsx')
    assert.match(table, /data-e3="table-row"/)
    assert.match(chart, /data-e3="chart-point"/)
    assert.match(fit, /data-e3="fit-row"/)
    for (const src of [table, chart, fit]) {
      assert.match(src, /selectedIndex/)
      assert.match(src, /onSelectIndex/)
    }
    assert.match(chart, /data-e3="theory-curve"/)
    assert.match(chart, /data-e3="fit-line"/)
    assert.match(chart, /data-e3="outside-count"/)
  })

  it('leastSquaresFit 默认不传 threshold，阶段 C 唯一公式源', () => {
    const f = read('measurement/data/fitSelection.ts')
    assert.match(f, /import \{ leastSquaresFit \} from '\.\.\/\.\.\/physics'/)
    assert.match(f, /leastSquaresFit\(points\)/)
    assert.ok(!f.includes('threshold:'))
    assert.ok(!read('measurement/components/E3Controller.tsx').includes('v0Fit'))
  })
})
