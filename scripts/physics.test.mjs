/**
 * 分阶段变加速直线运动 —— 解析计算单元测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite 的 SSR 加载能力执行 TypeScript 物理源码。
 * 用法：node --test scripts/physics.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let physics

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  physics = await server.ssrLoadModule(
    '/src/modules/kinematics/piecewise-acceleration/physics.ts',
  )
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= eps, `期望 ${expected}，实际 ${actual}`)

describe('默认参数验算基准（任务书第五节）', () => {
  let plan
  before(() => {
    plan = physics.buildPlan(physics.DEFAULT_PARAMS)
  })

  const cases = [
    { t: 3, s: 9, v: 6, a: -1, stage: 1 },
    { t: 4, s: 14.5, v: 5, a: -1, stage: 1 },
    { t: 6, s: 22.5, v: 3, a: -2, stage: 2 },
    { t: 7.5, s: 24.75, v: 0, a: -2, stage: 2 },
    { t: 9, s: 22.5, v: -3, a: -2, stage: 2 },
  ]

  for (const c of cases) {
    it(`t = ${c.t} s 时 s / v / a / 阶段归属正确`, () => {
      const st = physics.stateAt(plan, c.t)
      close(st.s, c.s, 1e-9)
      close(st.v, c.v, 1e-9)
      close(st.a, c.a, 1e-9)
      assert.equal(st.stageIndex, c.stage)
      close(st.t, c.t, 1e-9)
    })
  }

  it('总时长与边界正确', () => {
    close(plan.duration, 9, 1e-9)
    assert.deepEqual(plan.boundaries, [3, 6])
  })

  it('区间内部速度过零极值纳入 s-t 范围（24.75 m）', () => {
    assert.ok(plan.sMax >= 24.75 - 1e-9, `sMax=${plan.sMax} 未包含内部极值`)
    close(plan.sMax, 24.75, 1e-6)
    close(plan.sMin, 0, 1e-9)
    assert.deepEqual(plan.turningTimes, [7.5])
  })

  it('累计路程先增后减位移时仍单调不减', () => {
    let prev = 0
    for (let t = 0; t <= 9; t += 0.05) {
      const st = physics.stateAt(plan, t)
      assert.ok(st.path + 1e-9 >= prev, `t=${t} 路程回退`)
      prev = st.path
    }
    // 到 7.5 s 走了 24.75 m，再折返到 22.5 m，总路程 24.75 + 2.25 = 27 m
    close(physics.stateAt(plan, 9).path, 27, 1e-9)
  })
})

describe('阶段衔接与边界归属', () => {
  let plan
  before(() => {
    plan = physics.buildPlan({
    s0: 2,
    v0: 1,
    stages: [
      { a: 2, duration: 2 },
      { a: 0, duration: 2 },
      { a: -3, duration: 3 },
      { a: 1.5, duration: 1 },
    ],
    })
  })

  for (const tb of [2, 4, 7]) {
    it(`边界 t = ${tb} s 处 s / v 连续、a 跳变归属新阶段`, () => {
      const before = physics.stateAt(plan, tb - 1e-6)
      const at = physics.stateAt(plan, tb)
      assert.equal(at.stageIndex, before.stageIndex + 1)
      close(at.s, before.s, 1e-4)
      close(at.v, before.v, 1e-4)
      assert.equal(at.a, plan.stages[at.stageIndex].a)
      assert.notEqual(at.a, before.a)
    })
  }

  it('t = 0 与总结束时刻归属首末阶段', () => {
    assert.equal(physics.stateAt(plan, 0).stageIndex, 0)
    const end = physics.stateAt(plan, plan.duration)
    assert.equal(end.stageIndex, plan.stages.length - 1)
    assert.equal(end.a, plan.stages.at(-1).a)
  })

  it('解析计算与播放顺序无关（先跳终点再回读中间值一致）', () => {
    physics.stateAt(plan, plan.duration)
    physics.stateAt(plan, 1.3)
    const now = physics.stateAt(plan, 4.2)
    const fresh = physics.stateAt(physics.buildPlan(plan.params), 4.2)
    close(now.s, fresh.s, 1e-12)
    close(now.v, fresh.v, 1e-12)
    close(now.path, fresh.path, 1e-12)
  })
})

describe('阶段数量与参数组合', () => {
  for (const count of [2, 3, 4, 5]) {
    it(`${count} 个阶段均可配置、预计算与解析运行`, () => {
      const params = {
        s0: -5,
        v0: -1,
        stages: Array.from({ length: count }, (_, i) => ({ a: i % 2 === 0 ? 1.5 : -2, duration: 2 })),
      }
      const plan = physics.buildPlan(params)
      assert.equal(plan.stages.length, count)
      close(plan.duration, count * 2, 1e-9)
      assert.equal(plan.boundaries.length, count - 1)
      for (const t of [0, 1, count * 2 - 0.5, count * 2]) {
        const st = physics.stateAt(plan, t)
        assert.ok(Number.isFinite(st.s) && Number.isFinite(st.v) && Number.isFinite(st.a))
      }
    })
  }

  it('a = 0 且 v = 0 时保持静止，s-t 范围含零点', () => {
    const plan = physics.buildPlan({
      s0: 0,
      v0: 0,
      stages: [
        { a: 0, duration: 2 },
        { a: 0, duration: 2 },
      ],
    })
    const st = physics.stateAt(plan, 3)
    close(st.s, 0)
    close(st.v, 0)
    close(st.a, 0)
    close(st.path, 0)
  })

  it('负初始位置与反向运动不丢失范围', () => {
    const plan = physics.buildPlan({
      s0: -12,
      v0: 4,
      stages: [
        { a: -1, duration: 4 },
        { a: 2, duration: 3 },
        { a: 0, duration: 2 },
      ],
    })
    assert.ok(plan.sMin <= -12)
    assert.ok(plan.sMax > 0)
    assert.ok(plan.turningTimes.length >= 1)
    assert.ok(plan.sMax >= physics.stateAt(plan, 4).s - 1e-9)
    for (let t = 0; t <= plan.duration; t += 0.1) {
      const st = physics.stateAt(plan, t)
      assert.ok(st.s >= plan.sMin - 1e-9 && st.s <= plan.sMax + 1e-9)
      assert.ok(st.v >= plan.vMin - 1e-9 && st.v <= plan.vMax + 1e-9)
    }
  })

  it('采样序列覆盖边界阶跃且位置速度连续', () => {
    const plan = physics.buildPlan(physics.DEFAULT_PARAMS)
    const series = physics.sampleSeries(plan)
    assert.equal(series.t[0], 0)
    assert.equal(series.t.at(-1), 9)
    assert.equal(series.a.at(-1), -2)
    for (const tb of plan.boundaries) {
      const idx = series.t.findIndex((v) => Math.abs(v - tb) < 1e-9)
      assert.ok(idx > 0, `采样未命中边界 ${tb}`)
      close(series.a[idx], plan.stages[plan.boundaries.indexOf(tb)].a, 1e-9)
      close(series.a[idx + 1], plan.stages[plan.boundaries.indexOf(tb) + 1].a, 1e-9)
      close(series.s[idx], series.s[idx + 1], 1e-6)
      close(series.v[idx], series.v[idx + 1], 1e-6)
    }
  })
})

describe('非法参数防护', () => {
  it('越界、NaN、阶段数错误均被识别', () => {
    assert.ok(physics.validateParams({ s0: NaN, v0: 0, stages: [{ a: 1, duration: 2 }, { a: 1, duration: 2 }] }).length > 0)
    assert.ok(physics.validateParams({ s0: 0, v0: 20, stages: [{ a: 1, duration: 2 }, { a: 1, duration: 2 }] }).length > 0)
    assert.ok(physics.validateParams({ s0: 0, v0: 0, stages: [{ a: 9, duration: 2 }, { a: 1, duration: 2 }] }).length > 0)
    assert.ok(physics.validateParams({ s0: 0, v0: 0, stages: [{ a: 1, duration: 0 }, { a: 1, duration: 2 }] }).length > 0)
    assert.ok(physics.validateParams({ s0: 0, v0: 0, stages: [{ a: 1, duration: 2 }] }).length > 0)
    assert.ok(physics.validateParams({ s0: 0, v0: 0, stages: Array(6).fill({ a: 1, duration: 2 }) }).length > 0)
  })

  it('buildPlan 对非法参数抛错而不产生 NaN', () => {
    assert.throws(
      () => physics.buildPlan({ s0: 0, v0: 0, stages: [{ a: Number.NaN, duration: 2 }, { a: 1, duration: 2 }] }),
      /参数非法/,
    )
  })

  it('stateAt 对越界时刻做钳制', () => {
    const plan = physics.buildPlan(physics.DEFAULT_PARAMS)
    close(physics.stateAt(plan, -10).t, 0)
    close(physics.stateAt(plan, 999).t, 9)
  })
})
