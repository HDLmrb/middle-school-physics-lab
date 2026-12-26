/**
 * 打点计时器虚拟实验模块 —— 阶段 C 物理计算核心自动化测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/ticker-physics.test.mjs
 *
 * 所有预期值均来自已审核文档与独立手算：
 *   - V1.5 §四 0.40 m/s 匀速映射验算
 *   - V1.2（精简版）§5.4 v-t 偏差拟合验算
 *   - V1.2 §3.4 抽象坐标辨析算例（仅验证路程公式，非 S1 纸带操作）
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let physics
let sampling
let tape
let analysis

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const base = '/src/modules/inquiry/ticker-timer'
  physics = await server.ssrLoadModule(`${base}/physics.ts`)
  sampling = await server.ssrLoadModule(`${base}/sampling.ts`)
  tape = await server.ssrLoadModule(`${base}/tape.ts`)
  analysis = await server.ssrLoadModule(`${base}/analysis.ts`)
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9, label = '') =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}（容差 ${eps}）`,
  )

const makeParams = (overrides = {}) => ({
  frequencyHz: 50,
  countIntervalPeriods: 5,
  x0: 0,
  v0: 0.40,
  a: 0,
  duration: 0.40,
  timerPosX: -0.20,
  carStartX: 0,
  positiveDirection: 'away-from-timer',
  oneWay: true,
  ...overrides,
})

describe('1–3. 打点周期、打点时刻与计数点时间间隔', () => {
  it('50 Hz 对应 0.02 s', () => {
    close(physics.dotPeriod(50), 0.02)
    close(physics.dotTime(1, 50), 0.02)
    close(physics.dotTime(20, 50), 0.40)
  })

  it('不同打点频率的周期计算独立于 k', () => {
    close(physics.dotPeriod(60), 1 / 60)
    close(physics.dotPeriod(100), 0.01)
    close(physics.dotPeriod(25), 0.04)
    close(physics.dotTime(3, 100), 0.03)
  })

  it('不同 k 的计数点时间间隔 Δt = k·T_dot 且不与 T_dot 混淆', () => {
    close(physics.countDeltaT(5, 50), 0.10)
    close(physics.countDeltaT(1, 50), 0.02)
    close(physics.countDeltaT(10, 50), 0.20)
    close(physics.countDeltaT(3, 60), 3 / 60)
    assert.notEqual(physics.dotPeriod(50), physics.countDeltaT(5, 50))
  })

  it('打点与计数点序号严格对应 j·k', () => {
    const bundle = analysis.analyze({ params: makeParams() })
    assert.equal(bundle.tDot, 0.02)
    assert.equal(bundle.deltaTCount, 0.10)
    assert.equal(bundle.vChart.deltaTCount, 0.10)
    assert.equal(bundle.dots.length, 21)
    assert.deepEqual(
      bundle.countPoints.map(cp => cp.dotIndex),
      [0, 5, 10, 15, 20],
    )
    assert.deepEqual(
      bundle.countPoints.map(cp => Number(cp.t.toFixed(2))),
      [0, 0.1, 0.2, 0.3, 0.4],
    )
  })
})

describe('4–5. 理论运动状态解析计算（匀速与匀变速）', () => {
  it('匀速 0.40 m/s 的位置、速度与加速度', () => {
    const p = makeParams()
    for (let n = 0; n <= 4; n += 1) {
      const t = n * 0.10
      const st = physics.stateAt(p, t)
      close(st.xCar, 0.40 * t, 1e-9, `x(${t})`)
      close(st.v, 0.40, 1e-9, `v(${t})`)
      close(st.a, 0, 1e-9, `a(${t})`)
    }
  })

  it('匀变速 v₀ = 0.10 m/s、a = 0.50 m/s² 解析值（V1.2 §5.4 基准）', () => {
    const p = makeParams({ v0: 0.10, a: 0.50, duration: 0.60 })
    const expectedX = [0.0000, 0.0125, 0.0300, 0.0525, 0.0800, 0.1125, 0.1500]
    const expectedV = [0.100, 0.150, 0.200, 0.250, 0.300, 0.350, 0.400]
    const bundle = analysis.analyze({ params: p })
    assert.equal(bundle.countPoints.length, 7)
    bundle.theory.points.forEach((pt, j) => {
      close(pt.xCar, expectedX[j], 1e-9, `x${j}`)
      close(pt.v, expectedV[j], 1e-9, `v${j}`)
      close(pt.a, 0.50, 1e-9, `a${j}`)
    })
    const vTheory = bundle.vChart.theory.map(pt => pt.vTrue)
    for (let j = 0; j < expectedV.length; j += 1) close(vTheory[j], expectedV[j])
  })
})

describe('6–8. V1.5 纸带材料坐标、μ 判定与读数/位移区分', () => {
  it('0.40 m/s 验算：ξ_n、d_n、μ=+1 与小车坐标还原（V1.5 §四）', () => {
    const bundle = analysis.analyze({ params: makeParams() })
    assert.equal(bundle.mapping.nu, +1)
    assert.equal(bundle.mapping.mu, +1)
    assert.equal(bundle.mapping.oneWay, true)
    assert.deepEqual(
      bundle.theory.points.map(p => Number(p.xi.toFixed(2))),
      [0.20, 0.24, 0.28, 0.32, 0.36],
    )
    assert.deepEqual(
      bundle.theory.points.map(p => Number(p.dM.toFixed(2))),
      [0.00, 0.04, 0.08, 0.12, 0.16],
    )
    assert.deepEqual(
      bundle.theory.points.map(p => Number(p.deltaXi.toFixed(2))),
      [0.00, 0.04, 0.08, 0.12, 0.16],
    )
    bundle.theory.points.forEach((p, n) => {
      const t = n * 0.10
      close(physics.stateAt(bundle.params, t).xi, 0.20 + 0.40 * t)
      close(physics.distanceToCarPosition(p.dM, 0, bundle.mapping.mu), 0.40 * t)
      close(p.xCar, 0.40 * t)
    })
  })

  it('μ 由 v₀、a、duration 与正方向显式推导：远离/靠近/过零', () => {
    const away = physics.deriveMapping(makeParams({ oneWay: true }))
    const toward = physics.deriveMapping(makeParams({ positiveDirection: 'toward-timer', oneWay: true }))
    const approach = physics.deriveMapping(makeParams({ v0: -0.20, duration: 0.50, oneWay: true }))
    // 调用者声称 oneWay=true，但 v₀=0.6、a=−2 在 t=0.3 过零：须由物理验证否决
    const reversible = physics.deriveMapping(
      makeParams({ v0: 0.60, a: -2.0, duration: 0.60, oneWay: true }),
    )
    assert.equal(away.nu, +1)
    assert.equal(away.mu, +1)
    assert.equal(away.travelDirectionSign, +1)
    assert.equal(toward.nu, +1)
    assert.equal(toward.mu, -1)
    assert.equal(approach.travelDirectionSign, -1)
    assert.equal(approach.mu, -1)
    assert.equal(reversible.oneWay, false)
    assert.equal(reversible.declaredOneWay, true)
    close(reversible.zeroCrossingTime, 0.30)
    assert.equal(reversible.mu, null)
    assert.throws(
      () => physics.distanceToCarPosition(0.08, 0, reversible.mu),
      /不能用于恢复可能反向运动/,
    )
  })

  it('学生读数 cm → m → μ 映射：非负 d_n 与带符号位移、累计路程分离', () => {
    // 抽象一维坐标辨析数据验证路程公式（V1.2 §3.4），非 S1 单向纸带操作流程
    const x = [0.00, 0.04, 0.09, 0.11, 0.06, -0.02]
    const deltas = analysis.buildIntervals(
      x.map((xCar, index) => ({ index, t: index * 0.10, xCar })),
      0.10,
    )
    assert.deepEqual(
      deltas.map(d => Number(d.deltaX.toFixed(2))),
      [0.04, 0.05, 0.02, -0.05, -0.08],
    )
    assert.deepEqual(
      deltas.map(d => Number(d.deltaL.toFixed(2))),
      [0.04, 0.05, 0.02, 0.05, 0.08],
    )
    close(deltas[deltas.length - 1].cumulativeL, 0.24)
    close(x[x.length - 1] - x[0], -0.02)

    // S1 学生输入非负读数（cm），经 μ=+1 映射，dCm 与 xCar 严格区分
    const p = makeParams()
    const mapping = physics.deriveMapping(p)
    const student = tape.mapStudentReadings(
      [0, 4, 8, 12, 16].map((dCm, index) => ({
        index, dotIndex: index * 5, t: index * 0.10, dCm,
      })),
      p.x0,
      mapping,
    )
    assert.deepEqual(student.map(s => s.dM), [0, 0.04, 0.08, 0.12, 0.16])
    assert.deepEqual(student.map(s => Number(s.xCar.toFixed(2))), [0, 0.04, 0.08, 0.12, 0.16])
    student.forEach(s => assert.ok(s.dCm >= 0 && s.dM >= 0))
  })

  it('反向边界：理论层保留带符号材料坐标差 Δξ_n = Δx_car,n（不含 S1 折返交互）', () => {
    const p = makeParams({ v0: 0.60, a: -2.0, duration: 0.60 })
    const bundle = analysis.analyze({ params: p })
    const t = 0.50
    close(physics.signedCarDisplacementFromMaterial(p, t), 0.60 * t - t * t)
    close(physics.stateAt(p, t).xCar - p.x0, physics.signedMaterialDelta(p, t))
    // t=0.60 时回到起点，Δξ = 0；而区间路程不为 0
    close(physics.signedMaterialDelta(p, 0.60), 0, 1e-9)
    assert.ok(
      bundle.theory.distances.reduce((sum, d) => sum + d.deltaL, 0) > 0,
      '有折返时累计路程应大于零位移',
    )
  })
})

describe('9–11. 中间时刻速度估算、理论/学生分层与 v-t 拟合', () => {
  const baseParams = makeParams({ v0: 0.10, a: 0.50, duration: 0.60 })
  const baseReadings = [0, 1.25, 3.00, 5.25, 8.00, 11.25, 15.00].map((dCm, index) => ({
    index, dotIndex: index * 5, t: index * 0.10, dCm,
  }))

  it('中间时刻速度估算公式 v_est,j = (x_{j+1} − x_{j−1}) / (2Δt)', () => {
    const bundle = analysis.analyze({ params: baseParams, studentReadings: baseReadings })
    assert.deepEqual(
      bundle.student.estimates.map(e => Number(e.vEst.toFixed(3))),
      [0.150, 0.200, 0.250, 0.300, 0.350],
    )
    assert.ok(bundle.student.estimates.every(e => e.source === 'student-estimate'))
    assert.ok(bundle.vChart.theory.every(e => e.source === 'theory-instantaneous'))
    close(physics.midpointVelocityEstimate(0.0000, 0.0300, 0.10), 0.150, 1e-9, 'v_est,1')
    close(physics.midpointVelocityEstimate(0.0125, 0.0525, 0.10), 0.200, 1e-9, 'v_est,2')
  })

  it('理论层与学生测量层严格隔离、互不覆盖（V1.2 §5.4 偏差算例）', () => {
    const readings = baseReadings.map(r => (r.index === 4 ? { ...r, dCm: 8.60 } : r))
    const bundle = analysis.analyze({ params: baseParams, studentReadings: readings })
    // 理论层不变
    assert.deepEqual(
      bundle.vChart.theory.map(p => Number(p.vTrue.toFixed(3))),
      [0.100, 0.150, 0.200, 0.250, 0.300, 0.350, 0.400],
    )
    assert.deepEqual(
      bundle.theory.points.map(p => Number(p.xCar.toFixed(4))),
      [0.0000, 0.0125, 0.0300, 0.0525, 0.0800, 0.1125, 0.1500],
    )
    // 学生层反映 x₄ 多读 6.0 mm 的偏差
    close(bundle.student.points[4].xCar, 0.0860)
    assert.deepEqual(
      bundle.student.estimates.map(e => Number(e.vEst.toFixed(3))),
      [0.150, 0.200, 0.280, 0.300, 0.320],
    )
    assert.notEqual(bundle.vChart.theory.length, bundle.vChart.student.length)
    bundle.vChart.theory.forEach(p => assert.equal('vEst' in p, false))
    bundle.vChart.student.forEach(p => assert.equal('vTrue' in p, false))
  })

  it('v-t 最小二乘拟合：a_fit 为斜率、v_(0,fit) 为截距（V1.2 §5.4）', () => {
    const readings = baseReadings.map(r => (r.index === 4 ? { ...r, dCm: 8.60 } : r))
    const bundle = analysis.analyze({ params: baseParams, studentReadings: readings })
    const fit = bundle.vChart.studentFit
    assert.ok(fit)
    close(fit.aFit, 0.440, 1e-9, 'a_fit')
    close(fit.v0Fit, 0.118, 1e-9, 'v_(0,fit)')
    close(fit.aFit - 0.500, -0.060, 1e-9, '偏差')
    close(((fit.aFit - 0.500) / 0.500) * 100, -12, 1e-9, '相对偏差%')
    assert.equal(fit.pointCount, 5)
    const expectedResiduals = [0.150, 0.200, 0.280, 0.300, 0.320].map(
      (v, i) => v - (0.118 + 0.440 * (0.1 * (i + 1))),
    )
    fit.residuals.forEach((r, i) => close(r, expectedResiduals[i], 1e-9, `r${i}`))
  })

  it('异常数据只读标记「待核对」，不自动删点', () => {
    const readings = baseReadings.map(r => (r.index === 4 ? { ...r, dCm: 8.60 } : r))
    const withThreshold = analysis.analyze({
      params: baseParams, studentReadings: readings, residualThreshold: 0.02,
    })
    const fit = withThreshold.vChart.studentFit
    assert.equal(fit.pointCount, 5, '拟合点数不得因标记而减少')
    assert.deepEqual(fit.markedForCheck, [3], '仅 n=3 的残差超过 0.02 m/s')
    assert.equal(withThreshold.student.estimates.length, 5)
  })
})

describe('12. 边界输入与异常参数处理', () => {
  it('频率异常拒绝', () => {
    for (const f of [0, -50, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => physics.dotPeriod(f), RangeError)
    }
  })

  it('k 异常拒绝（须正整数）', () => {
    for (const k of [0, -5, 1.5, Number.NaN]) {
      assert.throws(() => physics.countDeltaT(k, 50), RangeError)
    }
  })

  it('解析参数与几何异常拒绝', () => {
    assert.throws(() => physics.assertParams(makeParams({ duration: -0.1 })), RangeError)
    assert.throws(() => physics.assertParams(makeParams({ v0: Number.NaN })), RangeError)
    assert.throws(() => physics.assertParams(makeParams({ a: Number.POSITIVE_INFINITY })), RangeError)
    assert.throws(() => physics.assertParams(makeParams({ timerPosX: 0 })), /X_car\(0\) > X_T/)
    assert.throws(() => physics.assertParams(makeParams({ carStartX: 0.5 })), /一致/)
    assert.throws(() => physics.stateAt(makeParams(), -0.01), RangeError)
  })

  it('学生读数与对齐异常拒绝', () => {
    const p = makeParams()
    const mapping = physics.deriveMapping(p)
    assert.throws(() => physics.cmToMeters(-1), RangeError)
    assert.throws(() => physics.cmToMeters(Number.NaN), RangeError)
    assert.throws(() => tape.mapStudentReadings(
      [{ index: 0, dotIndex: 0, t: 0, dCm: 1 }, { index: 2, dotIndex: 10, t: 0.2, dCm: 2 }],
      p.x0, mapping,
    ), /连续/)
    assert.throws(() => analysis.analyze({
      params: p,
      studentReadings: [{ index: 0, dotIndex: 0, t: 0, dCm: 0 }],
    }), /不一致/)
    assert.throws(() => analysis.analyze({
      params: p,
      studentReadings: [0, 4, 8, 12, 16].map((dCm, index) => ({
        index, dotIndex: index * 5, t: index * 0.10 + 0.001, dCm,
      })),
    }), /不对齐/)
  })

  it('拟合点数不足或时刻全相同时拒绝，超长打点量受上限保护', () => {
    assert.throws(() => physics.leastSquaresFit([{ index: 0, t: 0, vEst: 0.1 }]), RangeError)
    assert.throws(() => physics.leastSquaresFit([
      { index: 0, t: 0.1, vEst: 0.1 }, { index: 1, t: 0.1, vEst: 0.2 },
    ]), /时刻相同/)
    assert.throws(() => physics.leastSquaresFit([
      { index: 0, t: 0, vEst: 0.1 }, { index: 1, t: 0.1, vEst: 0.2 },
    ], -1), RangeError)
    assert.throws(() => sampling.generateDotTimes(makeParams({ duration: 100 }), 100), /超出上限/)
  })

  it('缺省学生读数时仅生成理论层，学生层为空且无拟合', () => {
    const bundle = analysis.analyze({ params: makeParams() })
    assert.equal(bundle.student, null)
    assert.equal(bundle.vChart.student.length, 0)
    assert.equal(bundle.vChart.studentFit, null)
    assert.ok(bundle.vChart.theory.length > 0)
  })
})

describe('专项核实一：单向运动条件由 v₀、a、duration 物理验证', () => {
  const cases = [
    // 手算过零时刻 tZero = −v₀/a；所有轨迹均满足 ℓ(t) ≥ 0
    { name: '正初速、零加速度', p: { v0: 0.40, a: 0, duration: 0.40 }, tZero: null, oneWay: true, mu: +1 },
    { name: '零初速、正加速度（t=0 起点速度为 0 不算过零变号）', p: { v0: 0, a: 0.50, duration: 0.40 }, tZero: null, oneWay: true, mu: +1 },
    { name: '正初速、负加速度但尚未过零（tZero=0.80 > 0.40）', p: { v0: 0.40, a: -0.50, duration: 0.40 }, tZero: null, oneWay: true, mu: +1 },
    { name: '正初速、负加速度恰好在终点过零（tZero=0.40）', p: { v0: 0.40, a: -1.00, duration: 0.40 }, tZero: 0.40, oneWay: false, mu: null },
    { name: '正初速、负加速度已反向（tZero=0.30 < 0.60）', p: { v0: 0.60, a: -2.00, duration: 0.60 }, tZero: 0.30, oneWay: false, mu: null },
    { name: '负初速、正加速度区间内反向（tZero=0.50）', p: { x0: 1.20, carStartX: 1.20, v0: -0.50, a: 1.00, duration: 1.00 }, tZero: 0.50, oneWay: false, mu: null },
  ]

  for (const c of cases) {
    it(`${c.name}：物理判定 oneWay=${c.oneWay}、μ=${c.mu}`, () => {
      // 全部显式声明 oneWay=true，验证程序不盲信标签
      const p = makeParams({ ...c.p, oneWay: true })
      const check = physics.checkDirectionChange(p)
      assert.equal(check.oneWay, c.oneWay)
      if (c.tZero === null) {
        assert.equal(check.zeroCrossingTime, null)
      } else {
        close(check.zeroCrossingTime, c.tZero, 1e-9, '过零时刻')
      }
      const mapping = physics.deriveMapping(p)
      assert.equal(mapping.oneWay, c.oneWay)
      assert.equal(mapping.declaredOneWay, true)
      assert.equal(mapping.mu, c.mu)
    })
  }

  it('速度过零或反向时，禁止用非负 d_n 恢复带符号位置（三条调用路径）', () => {
    const p = makeParams({ v0: 0.60, a: -2.00, duration: 0.60, oneWay: true })
    const mapping = physics.deriveMapping(p)
    const readings = [0, 4, 8, 12, 16, 20, 24]
      .map((dCm, index) => ({ index, dotIndex: index * 5, t: index * 0.10, dCm }))
    assert.throws(() => physics.distanceToCarPosition(0.08, p.x0, mapping.mu), /不能用于恢复可能反向运动/)
    assert.throws(() => tape.mapStudentReadings(readings, p.x0, mapping), /存在速度过零或可能反向/)
    assert.throws(() => analysis.analyze({ params: p, studentReadings: readings }), /存在速度过零或可能反向/)
  })

  it('反向轨迹的理论层带符号材料坐标差 Δξ_n 仍正确计算', () => {
    // v₀=0.6、a=−2：Δξ(t) = x(t) − x(0) = 0.6t − t²；t=0.3 为 0.09，t=0.6 为 0
    const p = makeParams({ v0: 0.60, a: -2.00, duration: 0.60, oneWay: true })
    close(physics.signedMaterialDelta(p, 0.30), 0.09)
    close(physics.signedMaterialDelta(p, 0.60), 0.00)
    close(physics.signedCarDisplacementFromMaterial(p, 0.10), 0.05)
    const bundle = analysis.analyze({ params: p })
    assert.equal(bundle.mapping.mu, null)
    assert.equal(bundle.student, null)
    close(bundle.theory.signedMaterialDeltas[3], 0.09) // t=0.30，j=3
    close(bundle.theory.signedMaterialDeltas[6], 0.00) // t=0.60，j=6

    // 负初速反向：ℓ(t) = 1.4 − 0.5t + 0.5t²，Δξ(0.5) = −0.125，Δξ(1.0) = 0
    const q = makeParams({ x0: 1.20, carStartX: 1.20, v0: -0.50, a: 1.00, duration: 1.00, oneWay: true })
    close(physics.signedMaterialDelta(q, 0.50), -0.125)
    close(physics.signedMaterialDelta(q, 1.00), 0.00)
  })
})

describe('专项核实二：全区间纸带材料坐标 ℓ(t) ≥ 0 有效性', () => {
  it('轨迹 1–3：远离、靠近但未到达、恰好到达打点位置边界均有效', () => {
    // 1 远离：ℓ(t) = 0.20 + 0.40t
    const away = makeParams({ v0: 0.40, a: 0, duration: 0.40 })
    close(physics.minTapeLength(away), 0.20)
    close(physics.materialPosition(away, 0.40), 0.36)
    assert.equal(physics.deriveMapping(away).mu, +1)

    // 2 靠近未到达：ℓ(t) = 0.20 − 0.20t，t=0.5 时 ℓ=0.10
    const approach = makeParams({ v0: -0.20, a: 0, duration: 0.50 })
    close(physics.minTapeLength(approach), 0.10)
    close(physics.materialPosition(approach, 0.50), 0.10)
    assert.equal(physics.deriveMapping(approach).mu, -1)

    // 3 恰好到达固定打点位置边界（端点 ℓ=0）：ℓ(t) = 0.20 − 0.40t，t=0.5 时 ℓ=0
    const boundary = makeParams({ v0: -0.40, a: 0, duration: 0.50 })
    close(physics.minTapeLength(boundary), 0.00)
    close(physics.materialPosition(boundary, 0.50), 0.00)
    assert.equal(physics.deriveMapping(boundary).mu, -1)
    assert.equal(analysis.analyze({ params: boundary }).theory.points.length, 6)
    // 超过边界时刻即使超出 duration，stateAt 也直接拒绝输出负 ℓ/ξ
    assert.throws(() => physics.materialPosition(boundary, 0.60), /ℓ\(t\).*< 0/)
  })

  it('轨迹 4：模拟期间越过计时器（终点 ℓ<0）被拒绝', () => {
    // ℓ(t) = 0.20 − 0.50t，t=0.5 时 ℓ=−0.05
    const cross = makeParams({ v0: -0.50, a: 0, duration: 0.50 })
    close(physics.minTapeLength(cross), -0.05)
    assert.throws(() => physics.assertParams(cross), /ℓ\(t\) 在区间内部变为负值/)
    assert.throws(() => physics.materialPosition(cross, 0.50), /ℓ\(t\) 在区间内部变为负值/)
    assert.throws(() => analysis.analyze({ params: cross }), /ℓ\(t\) 在区间内部变为负值/)
  })

  it('轨迹 5：两端点 ℓ>0 但区间内部 ℓ<0（内点极小值）被拒绝', () => {
    // ℓ(t) = 1.2 − 5.2t + 5.2t²，两端 ℓ(0)=ℓ(1)=1.2>0，内点 t=0.5 时 ℓ=−0.1
    const p = makeParams({ x0: 1.00, carStartX: 1.00, timerPosX: -0.20, v0: -5.20, a: 10.40, duration: 1.00 })
    close(physics.minTapeLength(p), -0.10)
    assert.throws(() => physics.assertParams(p), /ℓ\(t\) 在区间内部变为负值/)
    assert.throws(() => analysis.analyze({ params: p }), /ℓ\(t\) 在区间内部变为负值/)
  })

  it('轨迹 6：内点极小值恰好 ℓ=0（先远离再靠近后反向），纸带坐标有效但禁止单向映射', () => {
    // ℓ(t) = 1.2 − 4.8t + 4.8t²，两端 ℓ=1.2，t=0.5 时 ℓ=0（速度过零）
    const p = makeParams({ x0: 1.00, carStartX: 1.00, timerPosX: -0.20, v0: -4.80, a: 9.60, duration: 1.00, oneWay: true })
    close(physics.minTapeLength(p), 0.00)
    close(physics.materialPosition(p, 0.50), 0.00)
    close(physics.signedMaterialDelta(p, 0.50), -1.20) // ξ(0.5)=0, ξ(0)=1.2
    close(physics.signedMaterialDelta(p, 1.00), 0.00)
    const mapping = physics.deriveMapping(p)
    assert.equal(mapping.oneWay, false)
    assert.equal(mapping.mu, null)
    assert.equal(mapping.declaredOneWay, true)
    assert.ok(analysis.analyze({ params: p }).theory.points.length > 0)
  })
})

describe('12. 全程静止状态与 μ 双符号独立手算核实', () => {
  it('静止 v₀=0、a=0、duration>0：无过零但无运动方向，oneWay=false、travelDirectionSign=0、μ=null', () => {
    // 独立手算：x_car(t)=0，ℓ(t)=ξ(t)=0−(−0.20)=0.20，v(t)=0，d_n=|0.20−0.20|=0，Δξ_n=0
    const still = makeParams({ v0: 0, a: 0, duration: 0.40, oneWay: true })
    close(physics.stateAt(still, 0.20).xCar, 0)
    close(physics.stateAt(still, 0.20).v, 0)
    close(physics.materialPosition(still, 0.40), 0.20)
    close(physics.signedMaterialDelta(still, 0.40), 0)
    close(physics.tapeDistance(0.20, 0.20), 0)

    const check = physics.checkDirectionChange(still)
    assert.equal(check.zeroCrossingTime, null)
    assert.equal(check.oneWay, false)
    assert.equal(physics.travelDirectionSign(still), 0)

    for (const dir of ['away-from-timer', 'toward-timer']) {
      const p = { ...still, positiveDirection: dir }
      const mapping = physics.deriveMapping(p)
      assert.equal(mapping.oneWay, false)
      assert.equal(mapping.travelDirectionSign, 0)
      assert.equal(mapping.mu, null)
      assert.equal(mapping.declaredOneWay, true)
    }
  })

  it('静止状态禁止通过非负纸带距离恢复带符号小车坐标（distanceToCarPosition / mapStudentReadings / analyze）', () => {
    const still = makeParams({ v0: 0, a: 0, duration: 0.40, oneWay: true })
    const mapping = physics.deriveMapping(still)
    assert.throws(
      () => physics.distanceToCarPosition(0, 0, mapping.mu),
      /不能用于恢复可能反向运动/,
    )
    const readings = [0, 0, 0, 0, 0].map((dCm, index) => ({
      index, dotIndex: index * 5, t: index * 0.10, dCm,
    }))
    assert.throws(() => tape.mapStudentReadings(readings, 0, mapping), /无确定运动方向/)
    assert.throws(
      () => analysis.analyze({ params: still, studentReadings: readings }),
      /无确定运动方向/,
    )
    // 即使手工构造一个声称单向的 MappingRule，travelDirectionSign=0 仍被拒绝
    assert.throws(
      () => tape.mapStudentReadings(readings, 0, { ...mapping, oneWay: true, mu: +1 }),
      /无确定运动方向/,
    )
    // 理论层仍可正常生成（仅静态点迹，不赋予运动方向）
    const bundle = analysis.analyze({ params: still })
    assert.equal(bundle.countPoints.length, 5)
    assert.equal(bundle.student, null)
    assert.equal(bundle.mapping.mu, null)
    bundle.theory.points.forEach(p => {
      close(p.xCar, 0)
      close(p.xi, 0.20)
      close(p.dM, 0)
      close(p.deltaXi, 0)
      close(p.v, 0)
    })
  })

  it('情形 1：远离计时器为正 + 小车远离计时器，手算 μ=+1、Δx=+0.16 m', () => {
    // 独立手算：coordSign=+1，sEll=+1 ⇒ μ=(+1)(+1)=+1
    // t=0.40：x_car=0+0.40×0.40=0.16；ℓ=0.16−(−0.20)=0.36；d=|0.36−0.20|=0.16
    const p = makeParams({ v0: 0.40, a: 0, duration: 0.40, positiveDirection: 'away-from-timer' })
    const mapping = physics.deriveMapping(p)
    assert.equal(mapping.oneWay, true)
    assert.equal(mapping.travelDirectionSign, +1)
    assert.equal(mapping.mu, +1)
    close(physics.materialPosition(p, 0.40), 0.36)
    close(physics.tapeDistance(0.36, 0.20), 0.16)
    close(physics.distanceToCarPosition(0.16, 0, mapping.mu), +0.16)

    const readings = [0, 4, 8, 12, 16].map((dCm, index) => ({
      index, dotIndex: index * 5, t: index * 0.10, dCm,
    }))
    const bundle = analysis.analyze({ params: p, studentReadings: readings })
    close(bundle.student.points[4].xCar, +0.16)
  })

  it('情形 2：靠近计时器为正 + 小车仍远离计时器，手算 μ=−1、Δx=−0.16 m', () => {
    // 独立手算：coordSign=−1，sEll=+1 ⇒ μ=(−1)(+1)=−1
    // 物理轨迹与情形 1 相同：d=0.16，所选坐标轴下 Δx=μ·d=−0.16
    const p = makeParams({ v0: 0.40, a: 0, duration: 0.40, positiveDirection: 'toward-timer' })
    const mapping = physics.deriveMapping(p)
    assert.equal(mapping.oneWay, true)
    assert.equal(mapping.travelDirectionSign, +1)
    assert.equal(mapping.mu, -1)
    close(physics.materialPosition(p, 0.40), 0.36)
    close(physics.tapeDistance(0.36, 0.20), 0.16)
    close(physics.distanceToCarPosition(0.16, 0, mapping.mu), -0.16)

    const readings = [0, 4, 8, 12, 16].map((dCm, index) => ({
      index, dotIndex: index * 5, t: index * 0.10, dCm,
    }))
    const bundle = analysis.analyze({ params: p, studentReadings: readings })
    close(bundle.student.points[4].xCar, -0.16)
  })

  it('交叉核验：靠近计时器为正 + 单向靠近（未达计时器），手算 μ=+1，无重复坐标轴转换', () => {
    // 独立手算：x_car=1.00−0.40t，ℓ=1.20−0.40t≥1.04>0；coordSign=−1，sEll=−1 ⇒ μ=(−1)(−1)=+1
    // t=0.40：ℓ=1.04，ξ₀=1.20，d=|1.04−1.20|=0.16，所选坐标轴下 Δx=+0.16
    const p = makeParams({
      x0: 1.00, carStartX: 1.00, timerPosX: -0.20,
      v0: -0.40, a: 0, duration: 0.40,
      positiveDirection: 'toward-timer', oneWay: true,
    })
    const mapping = physics.deriveMapping(p)
    assert.equal(mapping.oneWay, true)
    assert.equal(mapping.travelDirectionSign, -1)
    assert.equal(mapping.mu, +1)
    close(physics.materialPosition(p, 0.40), 1.04)
    close(physics.tapeDistance(1.04, 1.20), 0.16)
    close(physics.distanceToCarPosition(0.16, 0, mapping.mu), +0.16)
  })
})
