/**
 * 匀强磁场中的带电粒子三维运动（最小测试版）—— 物理计算专项测试。
 *
 * 用法：node --test scripts/charged-particle-3d.test.mjs
 */
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: 'vite.config.ts',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
const phys = await server.ssrLoadModule(
  '/src/modules/electromagnetism/charged-particle-3d/physics.ts',
)

after(async () => {
  await server.close()
})

const close = (a, b, eps = 1e-8) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= eps, `${a} 应接近 ${b}`)
const allFinite = (arr) => arr.every((v) => Number.isFinite(v))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a) => Math.hypot(a[0], a[1], a[2])

describe('匀强磁场带电粒子 · 参数与基础运算', () => {
  it('默认参数与螺旋预设均通过校验', () => {
    assert.equal(phys.validateParticleParams(phys.DEFAULT_PARAMS).valid, true)
    assert.equal(phys.validateParticleParams(phys.HELICAL_PRESET).valid, true)
  })

  it('非法与非有限参数返回中文错误且不抛异常', () => {
    const bad = phys.validateParticleParams({ speed: 99, angleDeg: Number.NaN, magneticField: 0 })
    assert.equal(bad.valid, false)
    assert.ok(bad.errors.length >= 3)
    assert.throws(() => phys.buildPlan({ speed: 99, angleDeg: 90, magneticField: 1.5 }), /参数非法/)
  })

  it('叉乘遵循右手系：X × Y = Z、Y × Z = X、Z × X = Y', () => {
    assert.deepEqual(phys.crossProduct([1, 0, 0], [0, 1, 0]), [0, 0, 1])
    assert.deepEqual(phys.crossProduct([0, 1, 0], [0, 0, 1]), [1, 0, 0])
    assert.deepEqual(phys.crossProduct([0, 0, 1], [1, 0, 0]), [0, 1, 0])
  })
})

describe('匀强磁场带电粒子 · 圆周运动（v ⊥ B）', () => {
  const plan = phys.buildPlan(phys.DEFAULT_PARAMS)

  it('ω = qB/m、R = v0/ω、T = 2π/ω 与模拟 2 周期', () => {
    close(plan.omega, 1.5)
    close(plan.vPerp, 3)
    close(plan.vPar, 0)
    close(plan.radius, 2)
    close(plan.period, (2 * Math.PI) / 1.5)
    close(plan.duration, 2 * plan.period)
    close(plan.startY, 0)
  })

  it('全程位于 XZ 平面且到回旋轴距离恒为 R', () => {
    for (let i = 0; i <= 40; i++) {
      const s = phys.stateAt(plan, (i / 40) * plan.duration)
      assert.ok(allFinite(s.position) && allFinite(s.velocity) && allFinite(s.force))
      close(s.position[1], 0, 1e-10)
      close(s.radialDistance, plan.radius, 1e-9)
    }
  })

  it('两个完整周期后回到出发点与初速度', () => {
    const s0 = phys.stateAt(plan, 0)
    const sT = phys.stateAt(plan, plan.duration)
    for (let k = 0; k < 3; k++) {
      close(sT.position[k], s0.position[k], 1e-8)
      close(sT.velocity[k], s0.velocity[k], 1e-8)
    }
  })

  it('t = 0 时洛伦兹力指向 +Z 且 F = q(v × B)', () => {
    const s = phys.stateAt(plan, 0)
    close(s.force[0], 0)
    close(s.force[1], 0)
    close(s.force[2], 4.5) // q * vPerp * B
    const expected = phys.crossProduct(s.velocity, [0, plan.params.magneticField, 0])
    close(s.force[2], expected[2])
  })
})

describe('匀强磁场带电粒子 · 螺旋运动（v 具有平行分量）', () => {
  const plan = phys.buildPlan(phys.HELICAL_PRESET)

  it('平行分量 v∥ > 0，螺距 = v∥ T，轨迹关于 y = 0 居中', () => {
    assert.ok(plan.vPar > 0)
    assert.ok(plan.vPerp > 0)
    close(plan.pitch, plan.vPar * plan.period)
    const mid = phys.stateAt(plan, plan.duration / 2)
    close(mid.position[1], 0, 1e-9)
    close(phys.stateAt(plan, 0).position[1], -plan.pitch, 1e-9)
    close(phys.stateAt(plan, plan.duration).position[1], plan.pitch, 1e-9)
  })

  it('径向半径恒定，y 随时间线性增长', () => {
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * plan.duration
      const s = phys.stateAt(plan, t)
      close(s.radialDistance, plan.radius, 1e-9)
      close(s.position[1], plan.startY + plan.vPar * t, 1e-9)
      close(s.velocity[1], plan.vPar, 1e-9)
    }
  })
})

describe('匀强磁场带电粒子 · 物理守恒与轨迹生成', () => {
  const samples = [phys.DEFAULT_PARAMS, phys.HELICAL_PRESET, { speed: 4, angleDeg: 75, magneticField: 1 }]

  it('F = q(v × B) 在全轨迹逐点成立', () => {
    for (const params of samples) {
      const plan = phys.buildPlan(params)
      for (let i = 0; i <= 30; i++) {
        const s = phys.stateAt(plan, (i / 30) * plan.duration)
        const f = phys.crossProduct(s.velocity, [0, params.magneticField, 0])
        for (let k = 0; k < 3; k++) close(s.force[k], phys.CHARGE * f[k], 1e-9)
      }
    }
  })

  it('磁场力始终垂直速度，不做功', () => {
    for (const params of samples) {
      const plan = phys.buildPlan(params)
      for (let i = 0; i <= 30; i++) {
        const s = phys.stateAt(plan, (i / 30) * plan.duration)
        assert.ok(Math.abs(dot(s.force, s.velocity)) < 1e-8)
      }
    }
  })

  it('速率守恒，恒等于初速度大小 v0', () => {
    for (const params of samples) {
      const plan = phys.buildPlan(params)
      for (let i = 0; i <= 30; i++) {
        const s = phys.stateAt(plan, (i / 30) * plan.duration)
        close(s.speed, params.speed, 1e-9)
        close(norm(s.velocity), params.speed, 1e-9)
      }
    }
  })

  it('轨迹点全部来自物理方程，非固定螺旋线绘制', () => {
    for (const params of samples) {
      const plan = phys.buildPlan(params)
      const pts = phys.sampleTrajectory(plan, 121)
      assert.equal(pts.length, 121)
      for (let i = 0; i < pts.length; i++) {
        const expected = phys.stateAt(plan, (i / 120) * plan.duration).position
        for (let k = 0; k < 3; k++) close(pts[i][k], expected[k], 1e-9)
      }
    }
  })

  it('参数变化后物理轨迹同步更新', () => {
    const p1 = phys.buildPlan({ speed: 3, angleDeg: 90, magneticField: 1.5 })
    const p2 = phys.buildPlan({ speed: 4, angleDeg: 90, magneticField: 1.5 })
    const p3 = phys.buildPlan({ speed: 3, angleDeg: 90, magneticField: 2.5 })
    const p4 = phys.buildPlan(phys.HELICAL_PRESET)
    assert.ok(p2.radius > p1.radius)
    assert.ok(p3.radius < p1.radius && p3.period < p1.period)
    assert.ok(p4.vPar > 0 && p1.vPar === 0)
    assert.notDeepEqual(phys.sampleTrajectory(p4, 20), phys.sampleTrajectory(p1, 20))
  })

  it('展示包围盒建议距离有限且覆盖轨迹范围', () => {
    for (const params of samples) {
      const plan = phys.buildPlan(params)
      const b = phys.computeDisplayBounds(plan)
      assert.ok(allFinite(b.min) && allFinite(b.max) && Number.isFinite(b.suggestedDistance))
      assert.ok(b.max[0] >= plan.radius && b.max[2] >= 2 * plan.radius)
    }
  })

  it('非有限时间与异常输入不产生 NaN / Infinity', () => {
    const plan = phys.buildPlan(phys.DEFAULT_PARAMS)
    for (const t of [Number.NaN, Number.POSITIVE_INFINITY, -5, null, undefined]) {
      const s = phys.stateAt(plan, t)
      assert.ok(allFinite(s.position) && allFinite(s.velocity) && allFinite(s.force))
      assert.ok(Number.isFinite(s.speed) && Number.isFinite(s.radialDistance))
    }
  })
})
