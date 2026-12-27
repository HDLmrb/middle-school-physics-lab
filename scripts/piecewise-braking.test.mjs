/**
 * 分阶段变加速直线运动 · 汽车刹车典型情景 —— 解析物理专项测试
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码（零新增依赖）。
 * 用法：node --test scripts/piecewise-braking.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let brake
let general
let defaultPlan

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  brake = await server.ssrLoadModule('/src/modules/kinematics/piecewise-acceleration/braking.ts')
  general = await server.ssrLoadModule('/src/modules/kinematics/piecewise-acceleration/physics.ts')
  defaultPlan = make()
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9, label = '') =>
  assert.ok(Math.abs(actual - expected) <= eps, `${label} 期望 ${expected}，实际 ${actual}`)

const make = (patch = {}) =>
  brake.buildBrakePlan({ ...brake.DEFAULT_BRAKE_PARAMS, ...patch })

describe('默认参数（72 km/h、1 s、5 m/s²）', () => {
  let plan
  before(() => {
    plan = defaultPlan
  })

  it('单位换算：72 km/h = 20 m/s', () => {
    close(plan.v0, 20, 1e-12)
    close(brake.kmhToMs(72), 20, 1e-12)
    close(brake.msToKmh(20), 72, 1e-12)
  })

  it('阶段量：反应 20 m、制动 4 s、制动 40 m、总停车 5 s / 60 m', () => {
    close(plan.sr, 20, 1e-9, '反应距离')
    close(plan.tb, 4, 1e-9, '制动时间')
    close(plan.sb, 40, 1e-9, '制动距离')
    close(plan.tStop, 5, 1e-9, '总停车时间')
    close(plan.sStop, 60, 1e-9, '总停车距离')
    assert.deepEqual(plan.boundaries, [1, 5])
  })

  it('阶段一：反应阶段匀速前进 a=0、v=v₀、s=v₀·t', () => {
    const st = brake.brakeStateAt(plan, 0.5)
    close(st.v, 20, 1e-9)
    close(st.a, 0, 1e-9)
    close(st.s, 10, 1e-9)
    assert.equal(st.stageIndex, 0)
    assert.equal(st.phase, 'reaction')
    const end = brake.brakeStateAt(plan, 1)
    close(end.s, 20, 1e-9)
    close(end.v, 20, 1e-9)
  })

  it('阶段二：制动阶段 a=−b，速度均匀减小至零', () => {
    const st = brake.brakeStateAt(plan, 3)
    close(st.a, -5, 1e-9)
    close(st.v, 10, 1e-9)
    close(st.s, 50, 1e-9)
    assert.equal(st.stageIndex, 1)
    assert.equal(st.phase, 'braking')
  })

  it('阶段三：停车后速度为零、加速度为零、位置保持 60 m', () => {
    for (const t of [5, 5.5, 6.5, 7]) {
      const st = brake.brakeStateAt(plan, t)
      close(st.s, 60, 1e-9, `t=${t} 位置`)
      close(st.v, 0, 1e-9, `t=${t} 速度`)
      close(st.a, 0, 1e-9, `t=${t} 加速度`)
      assert.equal(st.stageIndex, 2)
      assert.equal(st.phase, 'stopped')
    }
  })

  it('三图采样序列：时间单调、边界精确、与解析状态一致', () => {
    const series = brake.sampleBrakeSeries(plan)
    assert.equal(series.duration, plan.duration)
    assert.deepEqual(series.boundaries, [1, 5])
    for (let i = 1; i < series.t.length; i++) {
      assert.ok(series.t[i] >= series.t[i - 1] - 1e-12, '采样时间不递减')
    }
    for (let i = 0; i < series.t.length; i++) {
      const st = brake.brakeStateAt(plan, series.t[i])
      close(series.s[i], st.s, 1e-9, `t=${series.t[i]} s 序列位置`)
      close(series.v[i], st.v, 1e-9, `t=${series.t[i]} v 序列速度`)
      assert.ok([0, -plan.b, st.a].some((a) => Math.abs(series.a[i] - a) < 1e-9),
        `t=${series.t[i]} a 序列加速度 ${series.a[i]} 非法`)
    }
    // a-t 在 t=1 与 t=5 处有阶跃双点
    const aAt = (t) => series.a.filter((_, idx) => Math.abs(series.t[idx] - t) < 1e-9)
    assert.ok(aAt(1).includes(0) && aAt(1).includes(-5), 't=1 处存在 0 → −5 阶跃')
    assert.ok(aAt(5).includes(-5) && aAt(5).includes(0), 't=5 处存在 −5 → 0 阶跃')
  })

  it('全程无负速度、无倒车、位置单调不减', () => {
    const series = brake.sampleBrakeSeries(plan, 40)
    let prevS = -Infinity
    for (let i = 0; i < series.t.length; i++) {
      assert.ok(series.v[i] >= -1e-12, `t=${series.t[i]} 出现负速度 ${series.v[i]}`)
      assert.ok(series.s[i] >= prevS - 1e-9, `t=${series.t[i]} 位置倒退`)
      assert.ok(series.s[i] <= plan.sStop + 1e-9, `t=${series.t[i]} 越过停车位置`)
      prevS = series.s[i]
    }
  })
})

describe('参数变化联动', () => {
  it('初速度变化：90 km/h、tr=1、b=5 → tb=5 s、sb=62.5 m、总停车 6 s / 87.5 m', () => {
    const plan = make({ v0Kmh: 90 })
    close(plan.v0, 25, 1e-12)
    close(plan.tb, 5, 1e-9)
    close(plan.sr, 25, 1e-9)
    close(plan.sb, 62.5, 1e-9)
    close(plan.tStop, 6, 1e-9)
    close(plan.sStop, 87.5, 1e-9)
  })

  it('反应时间变化：仅改变反应距离与总停车时间，制动时间与制动距离不变', () => {
    const p1 = make({ tr: 1 })
    const p2 = make({ tr: 2 })
    close(p2.tb, p1.tb, 1e-9)
    close(p2.sb, p1.sb, 1e-9)
    close(p2.sr, 40, 1e-9)
    close(p2.tStop, 6, 1e-9)
    close(p2.sStop, 80, 1e-9)
    const st = brake.brakeStateAt(p2, 2.5)
    close(st.s, 49.375, 1e-9)
    close(st.v, 17.5, 1e-9)
  })

  it('制动加速度变化：b=10 → 制动 2 s / 20 m，总停车 3 s / 40 m', () => {
    const plan = make({ b: 10 })
    close(plan.tb, 2, 1e-9)
    close(plan.sb, 20, 1e-9)
    close(plan.tStop, 3, 1e-9)
    close(plan.sStop, 40, 1e-9)
    const mid = brake.brakeStateAt(plan, 2)
    close(mid.v, 10, 1e-9)
    close(mid.s, 35, 1e-9)
    const st = brake.brakeStateAt(plan, 3)
    close(st.v, 0, 1e-9)
    close(st.s, 40, 1e-9)
  })

  it('反应时间为零：t=0 直接进入制动阶段，无反应边界与反应距离', () => {
    const plan = make({ tr: 0 })
    close(plan.sr, 0, 1e-9)
    close(plan.tStop, 4, 1e-9)
    close(plan.sStop, 40, 1e-9)
    assert.deepEqual(plan.boundaries, [4])
    assert.equal(plan.hasReaction, false)
    const st = brake.brakeStateAt(plan, 0)
    assert.equal(st.stageIndex, 1)
    assert.equal(st.phase, 'braking')
    close(st.a, -5, 1e-9)
    close(st.s, 0, 1e-9)
    close(st.v, 20, 1e-9)
  })

  it('初速度为零：全程静止，无负速度或位移', () => {
    for (const tr of [0, 1]) {
      const plan = make({ v0Kmh: 0, tr })
      close(plan.tStop, tr, 1e-9)
      close(plan.sStop, 0, 1e-9)
      const series = brake.sampleBrakeSeries(plan, 20)
      for (let i = 0; i < series.t.length; i++) {
        close(series.s[i], 0, 1e-9)
        close(series.v[i], 0, 1e-9)
        close(series.a[i], 0, 1e-9)
      }
      if (tr === 0) assert.equal(brake.brakeStateAt(plan, 0).stageIndex, 2)
      else assert.equal(brake.brakeStateAt(plan, 0).stageIndex, 0)
    }
  })

  it('参数边界与异常防御：b=0 / 越界 / NaN 均拒绝，避免除零', () => {
    assert.ok(brake.validateBrakeParams({ v0Kmh: 72, tr: 1, b: 0 }).length > 0)
    assert.ok(brake.validateBrakeParams({ v0Kmh: -1, tr: 1, b: 5 }).length > 0)
    assert.ok(brake.validateBrakeParams({ v0Kmh: 72, tr: -0.1, b: 5 }).length > 0)
    assert.ok(brake.validateBrakeParams({ v0Kmh: 72, tr: 1, b: Number.NaN }).length > 0)
    assert.throws(() => brake.buildBrakePlan({ v0Kmh: 72, tr: 1, b: 0 }))
  })

  it('显示范围包含起点 0 与最终停车位置', () => {
    const plan = make({ v0Kmh: 108 })
    const range = brake.brakeViewRange(plan)
    assert.ok(range.min <= 0 && range.max >= plan.sStop, '显示范围应完整覆盖停车全过程')
  })
})

describe('与通用分阶段模型隔离', () => {
  it('通用模型默认参数与预设未受影响', () => {
    const plan = general.buildPlan(general.DEFAULT_PARAMS)
    close(plan.duration, 9, 1e-9)
    assert.equal(general.PRESETS.length, 3)
    assert.deepEqual(general.PRESETS.map((p) => p.id), ['default', 'reverse', 'negative-position'])
  })
})
