/**
 * 抛体运动统一物理核心 —— 阶段 A 专项测试
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码（零新增依赖）。
 * 用法：node --test scripts/projectile-motion.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let phys

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  phys = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/physics.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-8, label = '') =>
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}`,
  )

const params = (patch = {}) => ({ ...phys.DEFAULT_PARAMS, ...patch })

const assertFinitePlan = (plan) => {
  const numeric = [
    plan.thetaRad, plan.v0x, plan.v0y,
    plan.launch.x, plan.launch.y, plan.land.x, plan.land.y,
    plan.duration, plan.landingVx, plan.landingVy, plan.landingSpeed,
    plan.bounds.xMin, plan.bounds.xMax, plan.bounds.yMin, plan.bounds.yMax,
  ]
  for (const n of numeric) assert.ok(Number.isFinite(n), `计划中出现非有限数：${n}`)
  for (const key of ['landingTime', 'range', 'equalHeightRange']) {
    const v = plan[key]
    assert.ok(v === null || Number.isFinite(v), `${key} 非有限：${v}`)
  }
  if (plan.apex) {
    for (const n of [plan.apex.t, plan.apex.x, plan.apex.y, plan.apex.deltaY, plan.apex.vx, plan.apex.speed]) {
      assert.ok(Number.isFinite(n), `最高点出现非有限数：${n}`)
    }
    assert.equal(plan.apex.vy, 0)
  }
  assert.ok(plan.bounds.xMax > plan.bounds.xMin && plan.bounds.yMax > plan.bounds.yMin, '边界跨度须为正')
}

const assertFiniteState = (st) => {
  const numeric = [
    st.t, st.position.x, st.position.y, st.displacement.x, st.displacement.y,
    st.x, st.y, st.deltaY, st.vx, st.vy, st.speed,
    st.acceleration.x, st.acceleration.y,
  ]
  for (const n of numeric) assert.ok(Number.isFinite(n), `状态中出现非有限数：${n}`)
}

const assertFiniteSeries = (series) => {
  for (const key of ['t', 'x', 'y', 'deltaY', 'vx', 'vy', 'speed']) {
    assert.ok(Array.isArray(series[key]), `序列 ${key} 须为数组`)
    for (const n of series[key]) assert.ok(Number.isFinite(n), `序列 ${key} 出现非有限数：${n}`)
  }
}

describe('平抛运动基本公式', () => {
  it('x = v0t、y = h − gt²/2、vx = v0、vy = −gt、tLand = √(2h/g)、L = v0√(2h/g)', () => {
    const plan = phys.buildPlan(params({ mode: 'horizontal', v0: 20, angleDeg: 0, h: 45, g: 10 }))
    assert.equal(plan.valid, true)
    assert.deepEqual(plan.errors, [])
    assertFinitePlan(plan)
    close(plan.v0x, 20, 1e-12, 'v0x')
    close(plan.v0y, 0, 1e-12, 'v0y')
    close(plan.landingTime, 3, 1e-12, 'tLand')
    close(plan.range, 60, 1e-12, 'L')
    assert.equal(plan.apex, null, '平抛不存在高于发射点的最高点')
    close(plan.landingVx, 20, 1e-12, 'landingVx')
    close(plan.landingVy, -30, 1e-12, 'landingVy')
    close(plan.landingSpeed, Math.hypot(20, 30), 1e-12, 'landingSpeed')

    const st = phys.stateAt(plan, 1)
    assert.equal(st.phase, 'flight')
    assertFiniteState(st)
    close(st.x, 20, 1e-12, 'x(1)')
    close(st.y, 40, 1e-12, 'y(1)')
    close(st.deltaY, -5, 1e-12, 'Δy(1)')
    close(st.vx, 20, 1e-12, 'vx(1)')
    close(st.vy, -10, 1e-12, 'vy(1)')
    close(st.speed, Math.hypot(20, -10), 1e-12, 'v(1)')
    close(st.acceleration.y, -10, 1e-12, 'ay')
    close(phys.trajectoryYAtX(plan, 10), 43.75, 1e-12, 'y(x=10)')
  })

  it('平抛模式发射角非 0 时明确判为非法，不静默覆盖', () => {
    const plan = phys.buildPlan(params({ mode: 'horizontal', angleDeg: 30 }))
    assert.equal(plan.valid, false)
    assert.ok(plan.errors.some((e) => e.includes('平抛模式发射角')))
    assertFinitePlan(plan)
    assert.equal(phys.stateAt(plan, 1).phase, 'invalid')
  })
})

describe('斜抛运动基本公式与模式统一', () => {
  it('v0=20、θ=30°、h=0、g=10 的位置、速度、射程与最高点正确', () => {
    const plan = phys.buildPlan(params({ mode: 'oblique', v0: 20, angleDeg: 30, h: 0, g: 10 }))
    assert.equal(plan.valid, true)
    assertFinitePlan(plan)
    close(plan.v0x, 10 * Math.sqrt(3), 1e-12, 'v0x')
    close(plan.v0y, 10, 1e-12, 'v0y')
    close(plan.landingTime, 2, 1e-12, 'tLand')
    close(plan.range, 20 * Math.sqrt(3), 1e-12, 'L')

    const st = phys.stateAt(plan, 1)
    assertFiniteState(st)
    close(st.x, 10 * Math.sqrt(3), 1e-12, 'x(1)')
    close(st.y, 5, 1e-12, 'y(1)')
    close(st.deltaY, 5, 1e-12, 'Δy(1)')
    close(st.vy, 0, 1e-12, 'vy(1)')
    assert.ok(plan.apex !== null)
    close(plan.apex.t, 1, 1e-12, 'tApex')
    close(plan.apex.x, 10 * Math.sqrt(3), 1e-12, 'xApex')
    close(plan.apex.y, 5, 1e-12, 'yApex')
  })

  it('θ = 0° 斜抛与平抛逐字段一致（除 params.mode）', () => {
    const base = { v0: 18, angleDeg: 0, h: 12, g: 9.8 }
    const horizontal = phys.buildPlan({ mode: 'horizontal', ...base })
    const oblique = phys.buildPlan({ mode: 'oblique', ...base })
    assert.equal(horizontal.valid, true)
    assert.equal(oblique.valid, true)
    for (const key of Object.keys(horizontal)) {
      if (key === 'params') continue
      assert.deepEqual(horizontal[key], oblique[key], `字段 ${key} 应一致`)
    }
    for (const t of [0, 0.5, 1, horizontal.landingTime]) {
      assert.deepEqual(phys.stateAt(horizontal, t), phys.stateAt(oblique, t), `t=${t} 状态应一致`)
    }
  })
})

describe('θ = 90° 竖直上抛与最高点定义修正', () => {
  it('水平位移与水平速度严格为 0，解析轨迹方程返回 null', () => {
    const plan = phys.buildPlan(params({ mode: 'oblique', v0: 20, angleDeg: 90, h: 5, g: 10 }))
    assert.equal(plan.valid, true)
    assertFinitePlan(plan)
    assert.equal(plan.v0x, 0)
    assert.equal(plan.v0y, 20)
    assert.equal(plan.range, 0)
    assert.equal(plan.land.x, 0)
    assert.equal(phys.trajectoryYAtX(plan, 3), null)
    close(plan.landingTime, (20 + Math.sqrt(500)) / 10, 1e-12, 'tLand')
    for (const t of [0, 1, 2, 3, plan.landingTime]) {
      const st = phys.stateAt(plan, t)
      assertFiniteState(st)
      assert.equal(st.x, 0)
      assert.equal(st.vx, 0)
    }
  })

  it('θ = 90° 最高点存在，且 vx = 0、vy = 0、speed = 0', () => {
    const plan = phys.buildPlan(params({ mode: 'oblique', v0: 20, angleDeg: 90, h: 5, g: 10 }))
    assert.ok(plan.apex !== null, 'θ = 90° 必须生成 apex')
    close(plan.apex.t, 2, 1e-12, 'tApex')
    close(plan.apex.x, 0, 1e-12, 'xApex')
    close(plan.apex.y, 25, 1e-12, 'yApex')
    close(plan.apex.deltaY, 20, 1e-12, 'ΔyApex')
    assert.equal(plan.apex.vx, 0)
    assert.equal(plan.apex.vy, 0)
    assert.equal(plan.apex.speed, 0)
    const st = phys.stateAt(plan, plan.apex.t)
    assert.equal(st.vy, 0)
    assert.equal(st.vx, 0)
    assert.equal(st.speed, 0)
    close(st.y, 25, 1e-12, '最高点 y')
  })

  it('θ = 0° 时 apex = null；0° < θ < 90° 时 apex 存在且 vx ≠ 0、speed > 0', () => {
    const flat = phys.buildPlan(params({ mode: 'oblique', angleDeg: 0 }))
    assert.equal(flat.apex, null)
    for (const deg of [1, 30, 45, 60, 89]) {
      const plan = phys.buildPlan(params({ mode: 'oblique', angleDeg: deg }))
      assert.ok(plan.apex !== null, `θ=${deg}° 须有最高点`)
      assert.equal(plan.apex.vy, 0)
      assert.ok(plan.apex.vx > 0, `θ=${deg}° 最高点 vx 应大于 0`)
      assert.ok(plan.apex.speed > 0, `θ=${deg}° 最高点合速度不应为 0`)
      close(plan.apex.speed, plan.apex.vx, 1e-12, `θ=${deg}° 最高点合速度`)
      const st = phys.stateAt(plan, plan.apex.t)
      assert.equal(st.vy, 0)
      close(st.speed, plan.v0x, 1e-12, `θ=${deg}° 最高点状态合速度`)
    }
  })

  it('v0 = 0 时不存在高于发射点的最高点', () => {
    const plan = phys.buildPlan(params({ mode: 'oblique', v0: 0, angleDeg: 45, h: 10, g: 10 }))
    assert.equal(plan.valid, true)
    assert.equal(plan.apex, null)
  })
})

describe('落地时间正根、最高点与边界', () => {
  it('h ≠ 0 时落地时间取正根，而非等高抛射公式 2v0 sinθ / g', () => {
    const cases = [
      { v0: 20, angleDeg: 45, h: 20, g: 10 },
      { v0: 15, angleDeg: 30, h: 5, g: 9.8 },
      { v0: 12, angleDeg: 90, h: 3, g: 9.8 },
      { v0: 25, angleDeg: 0, h: 50, g: 9.8 },
    ]
    for (const c of cases) {
      const plan = phys.buildPlan(params(c))
      assert.equal(plan.valid, true)
      assertFinitePlan(plan)
      const th = (c.angleDeg * Math.PI) / 180
      const v0y = c.v0 * Math.sin(th)
      const expected = (v0y + Math.sqrt(v0y * v0y + 2 * c.g * c.h)) / c.g
      close(plan.landingTime, expected, 1e-10, `tLand(${c.angleDeg}°)`)
      const equalHeightT = (2 * v0y) / c.g
      assert.ok(Math.abs(plan.landingTime - equalHeightT) > 1e-3, '不得套用等高抛射时间')
      const landed = phys.stateAt(plan, plan.landingTime)
      assert.equal(landed.phase, 'landed')
      close(landed.y, 0, 1e-10, '落地 y')
      close(landed.x, plan.range, 1e-10, '落地 x')
      close(landed.deltaY, -c.h, 1e-10, '落地 Δy')
    }
  })

  it('不同发射角最高点解析结果与 vy = 0 判断正确', () => {
    const h = 8
    const g = 10
    const v0 = 20
    for (const deg of [15, 30, 45, 60, 75, 90]) {
      const plan = phys.buildPlan(params({ mode: 'oblique', v0, angleDeg: deg, h, g }))
      const th = (deg * Math.PI) / 180
      const v0x = v0 * Math.cos(th)
      const v0y = v0 * Math.sin(th)
      const expectedT = v0y / g
      assert.ok(plan.apex !== null)
      close(plan.apex.t, expectedT, 1e-10, `tApex(${deg}°)`)
      close(plan.apex.x, v0x * expectedT, 1e-10, `xApex(${deg}°)`)
      close(plan.apex.y, h + (v0y * v0y) / (2 * g), 1e-10, `yApex(${deg}°)`)
      close(plan.apex.deltaY, (v0y * v0y) / (2 * g), 1e-10, `ΔyApex(${deg}°)`)
      assert.ok(plan.apex.t < plan.landingTime, '最高点在落地前')
      const st = phys.stateAt(plan, plan.apex.t)
      assert.equal(st.vy, 0)
      close(st.vx, v0x, 1e-10, `最高点 vx(${deg}°)`)
      close(st.speed, Math.abs(v0x), 1e-10, `最高点 speed(${deg}°)`)
    }
  })

  it('显示 bounds 覆盖发射点、落地点与最高点且为等比例映射可用范围', () => {
    const plan = phys.buildPlan(params({ v0: 25, angleDeg: 60, h: 12, g: 9.8 }))
    assertFinitePlan(plan)
    const { bounds } = plan
    assert.ok(bounds.xMin < 0 && bounds.xMax > plan.range)
    assert.ok(bounds.yMin < 0 && bounds.yMax > plan.apex.y)
    assert.ok(bounds.yMax > plan.params.h)
  })
})

describe('等高射程严格条件 h === 0', () => {
  it('h === 0 时 equalHeightRange = v0²sin(2θ)/g，30° 与 60° 相等', () => {
    const r30 = phys.buildPlan(params({ v0: 20, angleDeg: 30, h: 0, g: 10 }))
    const r45 = phys.buildPlan(params({ v0: 20, angleDeg: 45, h: 0, g: 10 }))
    const r60 = phys.buildPlan(params({ v0: 20, angleDeg: 60, h: 0, g: 10 }))
    for (const [deg, plan] of [[30, r30], [45, r45], [60, r60]]) {
      assert.equal(plan.equalHeightApplicable, true)
      assertFinitePlan(plan)
      close(plan.equalHeightRange, (400 * Math.sin((2 * deg * Math.PI) / 180)) / 10, 1e-10, `R(${deg}°)`)
      close(plan.range, plan.equalHeightRange, 1e-10, `L == R(${deg}°)`)
    }
    close(r30.equalHeightRange, r60.equalHeightRange, 1e-10, '30° 与 60° 等高射程')
    assert.equal(r45.equalHeightRange, 40)
  })

  it('h = 1e-12 等任意 h > 0 时 equalHeightRange 必须为 null', () => {
    for (const h of [1e-12, 1e-9, 0.001, 0.5, 20]) {
      const plan = phys.buildPlan(params({ v0: 20, angleDeg: 45, h, g: 10 }))
      assert.equal(plan.valid, true)
      assert.equal(plan.equalHeightApplicable, false, `h=${h} 不得视为等高`)
      assert.equal(plan.equalHeightRange, null, `h=${h} 时 equalHeightRange 须为 null`)
      assert.ok(plan.range > 40, `h=${h} 时射程应大于等高射程 40`)
    }
  })
})

describe('落地前、落地时与落地后状态处理', () => {
  it('时间限幅在 [0, duration]，落地后不穿地、不反弹且状态一致', () => {
    const plan = phys.buildPlan(params({ v0: 20, angleDeg: 30, h: 45, g: 10 }))
    const before = phys.stateAt(plan, 1)
    assert.equal(before.phase, 'flight')
    assert.equal(before.finished, false)
    assert.ok(before.y > 0)

    const at = phys.stateAt(plan, plan.landingTime)
    assert.equal(at.phase, 'landed')
    assert.equal(at.finished, true)
    assert.equal(at.t, plan.duration)
    close(at.y, 0, 1e-12, '落地 y')
    close(at.x, plan.range, 1e-12, '落地 x')
    assert.ok(at.vy < 0, '落地前竖直速度为负')

    for (const t of [plan.landingTime + 0.1, plan.landingTime + 10, 1e9]) {
      const afterLand = phys.stateAt(plan, t)
      assertFiniteState(afterLand)
      assert.equal(afterLand.phase, 'landed')
      assert.equal(afterLand.finished, true)
      assert.equal(afterLand.t, plan.duration)
      close(afterLand.y, 0, 1e-12, '落地后 y')
      close(afterLand.x, at.x, 1e-12, '落地后 x')
      assert.equal(afterLand.vy, at.vy)
    }
    assert.equal(phys.stateAt(plan, -5).t, 0, '负时间限幅到 0')
    for (const badT of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const safe = phys.stateAt(plan, badT)
      assertFiniteState(safe, `非有限时间 ${badT}`)
      assert.equal(safe.t, 0, '非有限时间安全回退到 t = 0')
    }
  })
})

describe('h = 0 特殊情况', () => {
  it('h = 0、θ = 0 时 landedAtStart = true、duration = 0、时钟冻结', () => {
    const plan = phys.buildPlan(params({ mode: 'oblique', v0: 20, angleDeg: 0, h: 0, g: 10 }))
    assert.equal(plan.valid, true)
    assert.equal(plan.landedAtStart, true)
    assert.equal(plan.landingTime, 0)
    assert.equal(plan.duration, 0)
    assert.equal(plan.range, 0)
    assert.equal(plan.apex, null)
    const st = phys.stateAt(plan, 3)
    assert.equal(st.phase, 'landed')
    assert.equal(st.t, 0)
    assert.equal(st.finished, true)
    assert.equal(st.y, 0)
    assertFinitePlan(plan)
    assertFiniteState(st)
  })

  it('h = 0、θ = 45° 从地面出发并落回地面，等高射程有效', () => {
    const plan = phys.buildPlan(params({ v0: 20, angleDeg: 45, h: 0, g: 10 }))
    close(plan.landingTime, 2 * Math.sqrt(2), 1e-10, 'tLand')
    close(plan.range, 40, 1e-10, 'L')
    close(plan.equalHeightRange, 40, 1e-10, 'R')
    close(phys.stateAt(plan, 0).y, 0, 1e-12, '起点 y')
    close(phys.stateAt(plan, plan.landingTime).y, 0, 1e-12, '落地 y')
  })
})

describe('非法参数与超大有限输入溢出防护', () => {
  it('非法参数返回 valid=false 与明确原因，全部输出有限且不抛异常', () => {
    const invalidCases = [
      { patch: { g: 0 }, keyword: '重力加速度' },
      { patch: { g: -9.8 }, keyword: '重力加速度' },
      { patch: { g: Number.NaN }, keyword: '重力加速度' },
      { patch: { g: Number.POSITIVE_INFINITY }, keyword: '重力加速度' },
      { patch: { h: -1 }, keyword: '初始高度' },
      { patch: { h: Number.NaN }, keyword: '初始高度' },
      { patch: { v0: -5 }, keyword: '初速度' },
      { patch: { v0: Number.POSITIVE_INFINITY }, keyword: '初速度' },
      { patch: { angleDeg: -1 }, keyword: '发射角' },
      { patch: { angleDeg: 91 }, keyword: '发射角' },
      { patch: { angleDeg: Number.NaN }, keyword: '发射角' },
      { patch: { mode: 'invalid' }, keyword: '模式' },
    ]
    for (const { patch, keyword } of invalidCases) {
      const plan = phys.buildPlan(params(patch))
      assert.equal(plan.valid, false, `patch=${JSON.stringify(patch)} 应非法`)
      assert.ok(plan.errors.some((e) => e.includes(keyword)), `错误信息应包含 ${keyword}`)
      assertFinitePlan(plan)
      assert.equal(plan.landingTime, null)
      assert.equal(plan.range, null)
      assert.equal(plan.equalHeightRange, null)
      assert.equal(plan.apex, null)
      assert.equal(plan.duration, 0)
      const st = phys.stateAt(plan, 2)
      assert.equal(st.phase, 'invalid')
      assert.equal(st.finished, true)
      assertFiniteState(st)
      const series = phys.sampleSeries(plan)
      assert.equal(series.t.length, 0)
      assertFiniteSeries(series)
      assert.equal(phys.trajectoryYAtX(plan, 1), null)
    }
  })

  it('超大有限输入导致判别式、射程或最高点中间溢出时安全降级', () => {
    const overflowCases = [
      { v0: 1e200, angleDeg: 45, h: 1e200, g: 9.8, label: 'v0y² 与判别式溢出' },
      { v0: 1e308, angleDeg: 0, h: 1e308, g: 1e-308, label: '水平射程 L 溢出' },
      { v0: 1e150, angleDeg: 90, h: 0, g: 1e-150, label: '最高点 Δy 溢出' },
      { v0: 1e308, angleDeg: 90, h: 1e308, g: 1e-308, label: '落地时间与速度组合溢出' },
    ]
    for (const c of overflowCases) {
      const plan = phys.buildPlan(params(c))
      assert.equal(plan.valid, false, `${c.label} 应判为非法`)
      assert.ok(plan.errors.length > 0 && plan.errors[0].includes('溢出'), `${c.label} 需说明溢出原因`)
      assertFinitePlan(plan)
      assert.equal(plan.landingTime, null)
      assert.equal(plan.range, null)
      assert.equal(plan.apex, null)
      const st = phys.stateAt(plan, 1)
      assert.equal(st.phase, 'invalid')
      assertFiniteState(st)
      assertFiniteSeries(phys.sampleSeries(plan))
      assert.equal(phys.trajectoryYAtX(plan, 1), null)
    }
  })

  it('极端但仍可计算的有限输入保持全部结果有限', () => {
    for (const c of [
      { v0: 1e6, angleDeg: 45, h: 1e6, g: 1e-6 },
      { v0: 1e-12, angleDeg: 45, h: 1e-12, g: 20 },
      { v0: 0, angleDeg: 90, h: 0, g: 9.8 },
    ]) {
      const plan = phys.buildPlan(params(c))
      assert.equal(plan.valid, true, JSON.stringify(c))
      assertFinitePlan(plan)
      for (const t of [0, plan.duration * 0.5, plan.duration, plan.duration + 100]) {
        assertFiniteState(phys.stateAt(plan, t))
      }
      const series = phys.sampleSeries(plan, 10)
      assertFiniteSeries(series)
      assert.ok(series.t.length > 0)
    }
  })
})

describe('轨迹采样与解析轨迹一致性', () => {
  it('采样单调、含最高点与落地时刻，且每点与 stateAt 严格一致', () => {
    const plan = phys.buildPlan(params({ v0: 20, angleDeg: 45, h: 10, g: 10 }))
    const series = phys.sampleSeries(plan, 60)
    assertFiniteSeries(series)
    assert.equal(series.plan, plan)
    assert.ok(series.t.length >= 24)
    for (let i = 1; i < series.t.length; i++) {
      assert.ok(series.t[i] > series.t[i - 1], '采样时间须严格单调递增')
    }
    assert.ok(series.t.some((t) => Math.abs(t - plan.apex.t) < 1e-6), '包含最高点时刻')
    assert.ok(series.t.some((t) => Math.abs(t - plan.landingTime) < 1e-6), '包含落地时刻')
    for (let i = 0; i < series.t.length; i++) {
      const st = phys.stateAt(plan, series.t[i])
      close(series.x[i], st.x, 1e-10, `x[${i}]`)
      close(series.y[i], st.y, 1e-10, `y[${i}]`)
      close(series.deltaY[i], st.deltaY, 1e-10, `Δy[${i}]`)
      close(series.vx[i], st.vx, 1e-10, `vx[${i}]`)
      close(series.vy[i], st.vy, 1e-10, `vy[${i}]`)
      close(series.speed[i], st.speed, 1e-10, `speed[${i}]`)
      close(series.deltaY[i], series.y[i] - plan.params.h, 1e-10, `Δy = y − h [${i}]`)
    }
  })

  it('trajectoryYAtX 与参数式轨迹一致，且在 θ = 90° / 非法 x 时返回 null', () => {
    const plan = phys.buildPlan(params({ v0: 20, angleDeg: 30, h: 5, g: 10 }))
    for (const t of [0, 0.4, 1, 2, plan.landingTime * 0.9]) {
      const st = phys.stateAt(plan, t)
      close(phys.trajectoryYAtX(plan, st.x), st.y, 1e-9, `轨迹方程 y(x) @ t=${t}`)
    }
    assert.equal(phys.trajectoryYAtX(plan, Number.NaN), null)
    assert.equal(phys.trajectoryYAtX(plan, Number.POSITIVE_INFINITY), null)
    const vertical = phys.buildPlan(params({ angleDeg: 90 }))
    assert.equal(phys.trajectoryYAtX(vertical, 1), null)
  })
})

describe('全链路数值安全扫描', () => {
  it('多组参数组合下 plan / state / series / bounds / trajectory 均无 NaN 或 Infinity', () => {
    const v0s = [0, 1, 20, 1e6, 1e200]
    const angles = [0, 30, 45, 90]
    const hs = [0, 1e-12, 20, 1e200]
    const gs = [1e-200, 9.8, 1e200]
    for (const v0 of v0s) {
      for (const angleDeg of angles) {
        for (const h of hs) {
          for (const g of gs) {
            const plan = phys.buildPlan(params({ mode: 'oblique', v0, angleDeg, h, g }))
            assertFinitePlan(plan)
            const st = phys.stateAt(plan, plan.duration * 0.37)
            assertFiniteState(st)
            const series = phys.sampleSeries(plan, 10)
            assertFiniteSeries(series)
            const yAtX = phys.trajectoryYAtX(plan, Math.min(plan.range, 3))
            assert.ok(yAtX === null || Number.isFinite(yAtX), 'trajectoryYAtX 不得外泄非有限值')
          }
        }
      }
    }
  })
})
