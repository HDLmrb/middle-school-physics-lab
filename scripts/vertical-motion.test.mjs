/**
 * 竖直运动统一物理核心 —— 解析物理专项测试
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码（零新增依赖）。
 * 用法：node --test scripts/vertical-motion.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let vm

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  vm = await server.ssrLoadModule('/src/modules/kinematics/vertical-motion/physics.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-8, label = '') =>
  assert.ok(Math.abs(actual - expected) <= eps, `${label} 期望 ${expected}，实际 ${actual}`)

const planOf = (scenario, patch = {}) => {
  const base = vm.SCENARIOS.find((s) => s.id === scenario).params
  return vm.buildPlan({ ...base, ...patch })
}

describe('向上为正方向的统一方程与三情景默认值', () => {
  it('三情景共用同一核心且符合 v0 符号约定', () => {
    const p = vm.SCENARIOS.map((s) => s.params)
    close(p[0].v0, 0, 1e-12, '自由落体 v0')
    assert.ok(p[1].v0 > 0, '竖直上抛 v0 > 0')
    assert.ok(p[2].v0 < 0, '竖直下抛 v0 < 0')
    assert.equal(p[0].g, 9.8)
    assert.equal(p[1].g, 9.8)
    assert.equal(p[2].g, 9.8)
    assert.equal(vm.validateParams(p[0]).length, 0)
    assert.equal(vm.validateParams(p[1]).length, 0)
    assert.equal(vm.validateParams(p[2]).length, 0)
  })

  it('自由落体：h0=20 m、g=9.8 时落地时间与速度正确', () => {
    const plan = planOf('free-fall')
    close(plan.tLand, Math.sqrt(40 / 9.8), 1e-9, '落地时间')
    close(plan.vLand, -Math.sqrt(2 * 9.8 * 20), 1e-8, '落地前速度')
    close(plan.duration, plan.tLand, 1e-12, '仿真时长')
    assert.equal(plan.tApex, null)
    assert.equal(plan.hApex, null)
    close(vm.stateAt(plan, 1).h, 20 - 4.9, 1e-9, 't=1 s 高度')
    close(vm.stateAt(plan, 1).v, -9.8, 1e-9, 't=1 s 速度')
  })

  it('竖直上抛：h0=0、v0=20 m/s 时最高点与完整落地过程正确', () => {
    const plan = planOf('upward')
    close(plan.tApex, 20 / 9.8, 1e-9, '最高点时间')
    close(plan.hApex, 400 / 19.6, 1e-8, '最高点高度')
    close(plan.tLand, 40 / 9.8, 1e-9, '总飞行时间')
    close(plan.vLand, -20, 1e-8, '落地前速度')
    const apex = vm.stateAt(plan, plan.tApex)
    close(apex.v, 0, 1e-8, '最高点速度为零')
    close(apex.a, -9.8, 1e-9, '最高点加速度仍为 -g')
    close(apex.h, plan.hApex, 1e-8, '最高点高度')
    assert.ok(vm.stateAt(plan, 1).v > 0, '上升段速度为正')
    assert.ok(vm.stateAt(plan, plan.tApex + 0.5).v < 0, '下降段速度为负')
  })

  it('竖直下抛：h0=20 m、v0=-8 m/s 时落地时间、速度与单调加速正确', () => {
    const plan = planOf('downward')
    const exact = (-8 + Math.sqrt(64 + 2 * 9.8 * 20)) / 9.8
    close(plan.tLand, exact, 1e-9, '落地时间')
    close(plan.vLand, -Math.sqrt(64 + 2 * 9.8 * 20), 1e-8, '落地前速度')
    assert.equal(plan.tApex, null)
    const mid = vm.stateAt(plan, 0.5)
    assert.ok(mid.v < -8 && mid.v > plan.vLand, '速度向下且大小递增')
    close(mid.a, -9.8, 1e-9, '加速度恒为 -g')
  })
})

describe('位移与高度区分、落地停止与边界条件', () => {
  it('位移 s 与高度 h 明确区分：s = h - h0', () => {
    const plan = planOf('downward')
    for (const t of [0, 0.4, 0.8, 1.2]) {
      const st = vm.stateAt(plan, t)
      close(st.s, st.h - plan.params.h0, 1e-9, `t=${t} 位移`)
    }
    close(vm.stateAt(plan, 0).s, 0, 1e-9, '初始位移为零')
    close(vm.stateAt(plan, plan.tLand).s, -plan.params.h0, 1e-9, '落地位移')
  })

  it('落地时 h=0，之后不再推进、不穿地、不反弹', () => {
    for (const scenario of ['free-fall', 'upward', 'downward']) {
      const plan = planOf(scenario)
      const atLand = vm.stateAt(plan, plan.tLand)
      const afterLand = vm.stateAt(plan, plan.tLand + 10)
      close(atLand.h, 0, 1e-9, `${scenario} 落地高度`)
      close(afterLand.h, 0, 1e-9, `${scenario} 落地后高度`)
      close(afterLand.s, -plan.params.h0, 1e-9, `${scenario} 落地后位移`)
      close(afterLand.v, plan.vLand, 1e-9, `${scenario} 落地后速度`)
      assert.ok(plan.vLand <= 0, `${scenario} 落地速度非正`)
      const series = vm.sampleSeries(plan)
      for (let i = 0; i < series.h.length; i++) {
        assert.ok(series.h[i] >= -1e-9, `${scenario} 采样高度不为负`)
      }
      for (let i = 1; i < series.v.length; i++) {
        assert.ok(series.v[i] <= series.v[i - 1] + 1e-9, `${scenario} 速度单调不增（无反弹）`)
      }
    }
  })

  it('飞行阶段加速度恒为 -g', () => {
    for (const scenario of ['free-fall', 'upward', 'downward']) {
      const plan = planOf(scenario)
      const series = vm.sampleSeries(plan)
      for (let i = 0; i < series.a.length; i++) {
        close(series.a[i], -plan.params.g, 1e-9, `${scenario} a-t`)
      }
    }
  })

  it('h0=0 且 v0=0 时静止在地面，tLand=0 不除零', () => {
    const plan = planOf('free-fall', { h0: 0, v0: 0 })
    assert.equal(plan.landedAtStart, true)
    close(plan.tLand, 0, 1e-12)
    close(plan.vLand, 0, 1e-12)
    assert.equal(plan.duration, 0)
    const st = vm.stateAt(plan, 5)
    assert.equal(st.phase, 'landed')
    close(st.h, 0, 1e-12)
    close(st.v, 0, 1e-12)
    close(st.a, -plan.params.g, 1e-12)
  })

  it('初始即在地面且初速度向下时立即结束，无负高度无负速度', () => {
    const plan = planOf('downward', { h0: 0, v0: -5 })
    assert.equal(plan.landedAtStart, true)
    close(plan.tLand, 0, 1e-12)
    const st = vm.stateAt(plan, 0)
    close(st.h, 0, 1e-12)
    close(st.v, 0, 1e-12)
  })
})

describe('参数联动、采样一致性与参数校验', () => {
  it('初始高度增大时落地时间增加，重力加速度增大时落地时间减小', () => {
    const base = planOf('free-fall', { h0: 10 })
    const higher = planOf('free-fall', { h0: 30 })
    const stronger = planOf('free-fall', { h0: 10, g: 15 })
    assert.ok(higher.tLand > base.tLand)
    assert.ok(stronger.tLand < base.tLand)
    assert.ok(higher.vLand < base.vLand)
  })

  it('上抛初速度增大时最高点更高、总飞行时间更长', () => {
    const slow = planOf('upward', { v0: 10 })
    const fast = planOf('upward', { v0: 25 })
    assert.ok(fast.hApex > slow.hApex)
    assert.ok(fast.tApex > slow.tApex)
    assert.ok(fast.tLand > slow.tLand)
  })

  it('采样序列与解析状态一致，并包含最高点与落地关键时刻', () => {
    const plan = planOf('upward')
    const series = vm.sampleSeries(plan)
    assert.ok(series.t.some((t) => Math.abs(t - plan.tApex) < 1e-9))
    assert.ok(series.t.some((t) => Math.abs(t - plan.tLand) < 1e-9))
    for (let i = 0; i < series.t.length; i++) {
      const st = vm.stateAt(plan, series.t[i])
      close(series.h[i], st.h, 1e-8, `采样 h @${series.t[i]}`)
      close(series.s[i], st.s, 1e-8, `采样 s @${series.t[i]}`)
      close(series.v[i], st.v, 1e-8, `采样 v @${series.t[i]}`)
      close(series.a[i], st.a, 1e-8, `采样 a @${series.t[i]}`)
    }
  })

  it('视图高度上界覆盖初始高度与最高点', () => {
    const plan = planOf('upward')
    assert.ok(vm.viewMaxHeight(plan) > plan.hApex)
    const ground = planOf('free-fall', { h0: 0 })
    assert.ok(vm.viewMaxHeight(ground) >= 5)
  })

  it('参数范围与情景符号约束阻止非法输入', () => {
    assert.ok(vm.validateParams({ scenario: 'free-fall', h0: -1, v0: 0, g: 9.8 }).length > 0)
    assert.ok(vm.validateParams({ scenario: 'free-fall', h0: 20, v0: 0, g: 0 }).length > 0)
    assert.ok(vm.validateParams({ scenario: 'free-fall', h0: 20, v0: 5, g: 9.8 }).length > 0)
    assert.ok(vm.validateParams({ scenario: 'upward', h0: 0, v0: -5, g: 9.8 }).length > 0)
    assert.ok(vm.validateParams({ scenario: 'downward', h0: 20, v0: 5, g: 9.8 }).length > 0)
  })
})
