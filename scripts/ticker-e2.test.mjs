/**
 * 打点计时器虚拟实验模块 —— 阶段 E2 学生测量数据与渐进门禁自动化测试
 *
 * 零新增依赖：Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/ticker-e2.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let R
let D
let C
let S

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const base = '/src/modules/inquiry/ticker-timer/'
  R = await server.ssrLoadModule(base + 'measurement/data/records.ts')
  D = await server.ssrLoadModule(base + 'measurement/data/derived.ts')
  C = await server.ssrLoadModule(base + 'physics.ts')
  S = await server.ssrLoadModule(base + 'sampling.ts')
})

after(async () => {
  await server?.close()
})

/** 定位到计数点 index 并提交原文，确认成功 */
function enterAndConfirm(state, index, raw) {
  const nav = R.requestSelectCountPoint(state, index)
  assert.equal(nav.kind, 'switch', `切换到 p${index} 应无草稿冲突`)
  let s = R.updateDraft(nav.state, raw)
  s = R.confirmDraft(s)
  return s
}

describe('E2-1 状态机：已确认读数与草稿分离', () => {
  it('01 任意顺序录入，原始字符串按编号可查', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    s = enterAndConfirm(s, 3, '9.00')
    s = enterAndConfirm(s, 2, '6.00')
    s = enterAndConfirm(s, 5, '15.00')
    assert.deepEqual(R.getConfirmedRawMap(s), { 1: '3.00', 2: '6.00', 3: '9.00', 5: '15.00' })
  })

  it('02 12.5 与 12.50 原文分别保留，不补零、不回写数值化结果', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '12.5')
    s = enterAndConfirm(s, 2, '12.50')
    assert.equal(s.points[0].confirmedReading.rawReading, '12.5')
    assert.equal(s.points[1].confirmedReading.rawReading, '12.50')
    assert.equal(s.points[0].confirmedReading.dCm, 12.5)
    assert.equal(s.points[1].confirmedReading.dCm, 12.5)
  })

  it('03 首次确认 revision = 1，重测成功 revision = 2', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    assert.equal(s.points[0].confirmedReading.revision, 1)
    assert.equal(s.derivedRevision, 1)
    s = enterAndConfirm(s, 1, '3.10')
    assert.equal(s.points[0].confirmedReading.rawReading, '3.10')
    assert.equal(s.points[0].confirmedReading.revision, 2)
    assert.equal(s.derivedRevision, 2)
  })

  it('04 草稿格式错误不覆盖旧读数，revision 与派生版本不变', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    const before = s.points[0].confirmedReading
    for (const bad of ['abc', '12.345', '-1', '   ']) {
      let t = R.updateDraft(s, bad)
      assert.equal(t.points[0].draftStatus, 'format-error', bad)
      t = R.confirmDraft(t)
      assert.equal(t.points[0].confirmedReading, before, bad)
      assert.equal(t.points[0].confirmedReading.revision, 1, bad)
      assert.equal(t.derivedRevision, 1, bad)
      assert.equal(t.feedback.error, true, bad)
    }
  })

  it('05 草稿数值无效不覆盖旧读数（阶段 C 数值约束）', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    const before = s.points[0].confirmedReading
    const overflow = '9'.repeat(400)
    let t = R.updateDraft(s, overflow)
    assert.equal(t.points[0].draftStatus, 'invalid-value')
    t = R.confirmDraft(t)
    assert.equal(t.points[0].confirmedReading, before)
    assert.equal(t.points[0].confirmedReading.revision, 1)
    assert.equal(t.derivedRevision, 1)
  })

  it('06 取消草稿保留旧读数与旧派生版本', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    const before = s.points[0].confirmedReading
    s = R.updateDraft(s, '9.90')
    assert.equal(R.isRemeasuring(s.points[0]), true)
    s = R.cancelDraft(s)
    assert.equal(s.points[0].confirmedReading, before)
    assert.equal(s.points[0].draftReading, '')
    assert.equal(s.derivedRevision, 1)
  })

  it('07 切换计数点不破坏其他点的已确认记录', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    s = enterAndConfirm(s, 2, '6.00')
    const r1 = s.points[0].confirmedReading
    s = R.requestSelectCountPoint(s, 5)
    s = R.updateDraft(s.state, '16.00')
    s = R.confirmDraft(s)
    assert.equal(s.points[0].confirmedReading, r1)
    assert.equal(s.points[1].confirmedReading.rawReading, '6.00')
    assert.equal(s.points[4].confirmedReading.rawReading, '16.00')
  })

  it('08 离开未确认草稿时有明确保护：先确认 / 放弃 / 留在当前点', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    s = R.updateDraft(s, '3.50')
    const nav = R.requestSelectCountPoint(s, 2)
    assert.equal(nav.kind, 'need-confirm')
    assert.equal(nav.pendingIndex, 2)
    assert.equal(nav.state.activeIndex, 1)

    const stay = R.resolveLeaveDraft(s, 'stay', 2)
    assert.equal(stay.kind, 'stay')
    assert.equal(stay.state.points[0].draftReading, '3.50')

    const discard = R.resolveLeaveDraft(s, 'discard', 2)
    assert.equal(discard.kind, 'switch')
    assert.equal(discard.state.activeIndex, 2)
    assert.equal(discard.state.points[0].confirmedReading.rawReading, '3.00')
    assert.equal(discard.state.points[0].draftReading, '')
    assert.equal(discard.state.derivedRevision, 1)

    const confirmAndLeave = R.resolveLeaveDraft(s, 'confirm', 2)
    assert.equal(confirmAndLeave.kind, 'switch')
    assert.equal(confirmAndLeave.state.activeIndex, 2)
    assert.equal(confirmAndLeave.state.points[0].confirmedReading.rawReading, '3.50')
    assert.equal(confirmAndLeave.state.points[0].confirmedReading.revision, 2)
    assert.equal(confirmAndLeave.state.derivedRevision, 2)

    const bad = R.updateDraft(s, 'abc')
    const badResolve = R.resolveLeaveDraft(bad, 'confirm', 2)
    assert.equal(badResolve.kind, 'invalid')
    assert.equal(badResolve.state.activeIndex, 1)
    assert.equal(badResolve.state.points[0].confirmedReading.rawReading, '3.00')
  })

  it('09 999 cm 异常测量值保留为有效学生读数', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '999')
    assert.equal(s.points[0].draftStatus, 'empty')
    assert.equal(s.points[0].confirmedReading.rawReading, '999')
    assert.equal(s.points[0].confirmedReading.dCm, 999)
    assert.equal(s.points[0].confirmedReading.revision, 1)
  })

  it('10 草稿变化不触发派生版本变化', () => {
    let s = R.createMeasurementRecords()
    s = enterAndConfirm(s, 1, '3.00')
    const rev = s.derivedRevision
    s = R.updateDraft(s, '3.20')
    s = R.updateDraft(s, 'abc')
    s = R.confirmDraft(s)
    s = R.cancelDraft(s)
    assert.equal(s.derivedRevision, rev)
    assert.equal(s.points[0].confirmedReading.rawReading, '3.00')
  })
})

/** 用自造的学生读数序列（3*j cm，非理论值）连续录入 n 个点 */
function enterPrefix(n, overrides = {}) {
  let s = R.createMeasurementRecords()
  for (let j = 1; j <= n; j += 1) {
    const raw = overrides[j] ?? (3 * j).toFixed(2)
    s = enterAndConfirm(s, j, raw)
  }
  return { state: s, derived: D.computeDerived(s) }
}

describe('E2-2 渐进门禁与阶段 C 接口编排', () => {
  it('11 p0 基准点完全来自阶段 C countPoints[0]', () => {
    const params = R.createMeasurementRecords().params
    const cp = S.generateCountPoints(params)[0]
    assert.deepEqual(D.buildOriginBaseline(params), {
      index: cp.index,
      dotIndex: cp.dotIndex,
      t: cp.t,
      dCm: 0,
    })
    assert.equal(D.buildOriginBaseline(params).dCm, 0)
  })

  it('12 m=0 不调用任何物理分析函数', () => {
    const d = D.computeDerived(R.createMeasurementRecords())
    assert.equal(d.prefixLength, 0)
    assert.deepEqual(d.callLog, [])
    assert.equal(d.studentPoints, null)
    assert.equal(d.intervals, null)
    assert.equal(d.estimates, null)
    assert.equal(d.analysis, null)
    assert.equal(d.completeReady, false)
    assert.match(d.reason, /p1/)
  })

  it('13 m=1 仅调用 mapStudentReadings 生成 2 个位置点', () => {
    const { derived: d } = enterPrefix(1)
    assert.equal(d.prefixLength, 1)
    assert.deepEqual(d.callLog, [{ api: 'mapStudentReadings', inputCount: 2, outputCount: 2 }])
    assert.equal(d.studentPoints.length, 2)
    assert.equal(d.intervals, null)
    assert.equal(d.estimates, null)
    assert.equal(d.analysis, null)
  })

  it('14 m=2 生成 3 个位置点和 2 个区间数据，无估算', () => {
    const { derived: d } = enterPrefix(2)
    assert.equal(d.prefixLength, 2)
    assert.deepEqual(d.callLog, [
      { api: 'mapStudentReadings', inputCount: 3, outputCount: 3 },
      { api: 'buildIntervals', inputCount: 3, outputCount: 2 },
    ])
    assert.equal(d.studentPoints.length, 3)
    assert.equal(d.intervals.length, 2)
    assert.equal(d.estimates, null)
    assert.equal(d.analysis, null)
  })

  it('15 m=3 生成 2 条中间时刻速度估算（j=1..2）', () => {
    const { derived: d } = enterPrefix(3)
    assert.equal(d.prefixLength, 3)
    assert.deepEqual(d.callLog, [
      { api: 'mapStudentReadings', inputCount: 4, outputCount: 4 },
      { api: 'buildIntervals', inputCount: 4, outputCount: 3 },
      { api: 'buildStudentEstimates', inputCount: 4, outputCount: 2 },
    ])
    assert.equal(d.estimates.length, 2)
    assert.deepEqual(d.estimates.map(e => e.index), [1, 2])
    assert.equal(d.analysis, null)
  })

  it('16 m=9 不调用 analyze；m=10 才调用 analyze 且输出 11/10/9', () => {
    const d9 = enterPrefix(9).derived
    assert.equal(d9.completeReady, false)
    assert.equal(d9.analysis, null)
    assert.equal(d9.estimates.length, 8)
    assert.equal(d9.callLog.some(c => c.api === 'analyze'), false)

    const d10 = enterPrefix(10).derived
    assert.equal(d10.prefixLength, 10)
    assert.equal(d10.completeReady, true)
    assert.deepEqual(d10.callLog, [{ api: 'analyze', inputCount: 11, outputCount: 9 }])
    assert.equal(d10.analysis.student.points.length, 11)
    assert.equal(d10.analysis.student.distances.length, 10)
    assert.equal(d10.analysis.student.estimates.length, 9)
  })

  it('17 稀疏读数全部保存但不调用连续前缀接口或 analyze', () => {
    let s = R.createMeasurementRecords()
    for (const [j, raw] of [[1, '3.00'], [3, '9.00'], [5, '15.00']]) {
      s = enterAndConfirm(s, j, raw)
    }
    const d = D.computeDerived(s)
    assert.equal(d.prefixLength, 1)
    assert.deepEqual(d.sparseIndices, [3, 5])
    assert.equal(s.points[2].confirmedReading.rawReading, '9.00')
    assert.equal(s.points[4].confirmedReading.rawReading, '15.00')
    assert.equal(d.studentReadings.length, 2)
    assert.equal(d.callLog.some(c => c.api === 'analyze'), false)
  })

  it('18 异常读数 999 cm 保留为有效学生读数并进入学生估算链', () => {
    const { state, derived } = enterPrefix(3, { 2: '999' })
    assert.equal(state.points[1].confirmedReading.rawReading, '999')
    assert.equal(state.points[1].confirmedReading.dCm, 999)
    assert.equal(derived.estimates.length, 2)
    assert.ok(Math.abs(derived.estimates[0].vEst - (999 - 0) / 100 / 0.2) < 1e-9)
  })

  it('19 成功修改读数后派生失效并重算，草稿变化不触发重算', () => {
    const { state: s0 } = enterPrefix(4)
    const d0 = D.computeDerived(s0)
    const rev0 = d0.derivedRevision
    // j=1 的估算依赖 p2；j=2 不依赖 p2
    const v0 = d0.estimates[0].vEst
    const j2Before = d0.estimates[1].vEst

    let s1 = R.updateDraft(s0, '7.77')
    assert.equal(D.computeDerived(s1).derivedRevision, rev0)
    assert.equal(D.computeDerived(s1).estimates[0].vEst, v0)
    s1 = R.cancelDraft(s1)
    assert.equal(D.computeDerived(s1).derivedRevision, rev0)

    const s2 = enterAndConfirm(s1, 2, '8.00')
    const d2 = D.computeDerived(s2)
    assert.equal(d2.derivedRevision, rev0 + 1)
    assert.notEqual(d2.estimates[0].vEst, v0)
    assert.equal(d2.estimates[1].vEst, j2Before)
    assert.equal(s2.derivedRevision, d2.derivedRevision)
  })

  it('20 理论数据不进入学生读数链；μ 来自阶段 C deriveMapping', () => {
    const { state, derived } = enterPrefix(3)
    const params = state.params
    const theory = C.stateAt(params, 0.1)
    const xi0 = C.materialPosition(params, 0)
    const theoryP1cm = C.tapeDistance(theory.xi, xi0) * 100
    assert.ok(Math.abs(theoryP1cm - 2.10) < 1e-9)
    assert.equal(derived.studentReadings[1].dCm, 3.00)
    assert.equal(derived.studentPoints[1].dCm, 3.00)
    assert.equal(derived.mappingMu, C.deriveMapping(params).mu)
    assert.equal(derived.mappingMu, 1)
  })

  it('21 调用前完整性检查：时间轴对齐、非负有限', () => {
    const params = R.createMeasurementRecords().params
    const cp = S.generateCountPoints(params)
    assert.doesNotThrow(() => D.assertStudentReadings([
      D.buildOriginBaseline(params),
      { index: 1, dotIndex: cp[1].dotIndex, t: cp[1].t, dCm: 3 },
    ], cp, params))
    assert.throws(() => D.assertStudentReadings([
      D.buildOriginBaseline(params),
      { index: 1, dotIndex: 4, t: cp[1].t, dCm: 3 },
    ], cp, params), /不对齐/)
    assert.throws(() => D.assertStudentReadings([
      D.buildOriginBaseline(params),
      { index: 1, dotIndex: cp[1].dotIndex, t: cp[1].t, dCm: -1 },
    ], cp, params), /非负有限/)
  })
})
