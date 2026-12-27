/**
 * 二维运动基础与小船渡河物理核心 —— 阶段 A 专项测试
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码（零新增依赖）。
 * 用法：node --test scripts/motion-composition.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let vec
let map
let phys
let scenes

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  vec = await server.ssrLoadModule('/src/core/kinematics2d/vector.ts')
  map = await server.ssrLoadModule('/src/core/kinematics2d/mapping.ts')
  phys = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/physics.ts')
  scenes = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/scenes.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-8, label = '') =>
  assert.ok(Math.abs(actual - expected) <= eps, `${label} 期望 ${expected}，实际 ${actual}`)

const params = (patch = {}) => ({ ...phys.DEFAULT_PARAMS, ...patch })

const assertFinitePlan = (plan) => {
  const numeric = [
    plan.thetaRad, plan.vx, plan.vy, plan.resultantSpeed,
    plan.vBoat.x, plan.vBoat.y, plan.vCurrent.x, plan.vCurrent.y,
    plan.vResultant.x, plan.vResultant.y, plan.headingUnit.x, plan.headingUnit.y,
    plan.bounds.xMin, plan.bounds.xMax, plan.bounds.yMin, plan.bounds.yMax,
  ]
  for (const n of numeric) assert.ok(Number.isFinite(n), `计划中出现非有限数：${n}`)
  for (const key of ['duration', 'crossingTime', 'downstreamOffset', 'pathLength']) {
    const v = plan[key]
    assert.ok(v === null || Number.isFinite(v), `${key} 非法：${v}`)
  }
  for (const key of ['duration', 'crossingTime', 'pathLength']) {
    if (plan[key] !== null) assert.ok(plan[key] >= 0, `${key} 不得为负：${plan[key]}`)
  }
  for (const v of [plan.resultantDirectionRad, plan.trackAngleDeg]) {
    if (v !== null) assert.ok(Number.isFinite(v))
  }
}

const assertFiniteState = (st, D) => {
  const numeric = [
    st.t, st.position.x, st.position.y, st.displacementX, st.displacementY,
    st.resultantSpeed, st.headingAngleDeg,
    st.vBoat.x, st.vBoat.y, st.vCurrent.x, st.vCurrent.y,
    st.vResultant.x, st.vResultant.y,
  ]
  for (const n of numeric) assert.ok(Number.isFinite(n), `状态中出现非有限数：${n}`)
  assert.ok(st.position.y <= D + 1e-8, `位置越过对岸：y=${st.position.y} > D=${D}`)
  for (const v of [st.resultantDirectionRad, st.trackAngleDeg]) {
    if (v !== null) assert.ok(Number.isFinite(v))
  }
}

describe('二维公共向量运算与合成关系', () => {
  it('加减、数乘、模长、点积、单位化与角度正确', () => {
    const a = { x: 3, y: 4 }
    const b = { x: -1, y: 2 }
    assert.deepEqual(vec.add(a, b), { x: 2, y: 6 })
    assert.deepEqual(vec.sub(a, b), { x: 4, y: 2 })
    assert.deepEqual(vec.scale(a, 2), { x: 6, y: 8 })
    close(vec.length(a), 5, 1e-12, '|a|')
    close(vec.lengthSq(a), 25, 1e-12, '|a|²')
    close(vec.dot(a, b), 5, 1e-12, 'a·b')
    close(vec.angleOf(a), Math.atan2(4, 3), 1e-12, 'angleOf')
    close(vec.unitOf(a).x, 0.6, 1e-12, 'unit.x')
    close(vec.unitOf(a).y, 0.8, 1e-12, 'unit.y')
    assert.equal(vec.unitOf(vec.ZERO), null)
    assert.equal(vec.angleOf(vec.ZERO), null)
    assert.equal(vec.isZero(vec.ZERO), true)
  })

  it('fromPolar / fromBearing / decompose / compose 与正交分解正确', () => {
    const p = vec.fromPolar(2, Math.PI / 3)
    close(p.x, 1, 1e-12)
    close(p.y, Math.sqrt(3), 1e-12)
    const b = vec.fromBearing(5, Math.PI / 6) // θ=30°，相对 +y 偏向下游
    close(b.x, 2.5, 1e-12)
    close(b.y, (5 * Math.sqrt(3)) / 2, 1e-12)
    assert.deepEqual(vec.decompose({ x: 2, y: -3 }), { x: { x: 2, y: 0 }, y: { x: 0, y: -3 } })
    assert.deepEqual(vec.compose(2, -3), { x: 2, y: -3 })
    assert.equal(vec.equals(vec.add(vec.decompose(b).x, vec.decompose(b).y), b), true)
  })

  it('cleanZero 消除 cos(90°) 浮点残差，避免虚假渡河时间', () => {
    const residual = Math.cos(Math.PI / 2)
    assert.ok(residual > 0)
    assert.equal(vec.cleanZero(residual), 0)
    assert.equal(vec.cleanZero(-3e-16), 0)
    assert.equal(vec.cleanZero(1e-4), 1e-4)
    const b = vec.fromBearing(5, Math.PI / 2)
    assert.equal(b.y, 0)
  })

  it('合速度矢量恒等于船速矢量与水流速度矢量之和', () => {
    const cases = [
      params(),
      params({ headingAngleDeg: -30 }),
      params({ headingAngleDeg: 60 }),
      params({ headingAngleDeg: 90 }),
      params({ headingAngleDeg: -90 }),
      params({ boatSpeed: 0, currentSpeed: 0 }),
      params({ boatSpeed: 2, currentSpeed: 8, headingAngleDeg: -45 }),
      params({ boatSpeed: 8, currentSpeed: 5, headingAngleDeg: -38.682187 }),
    ]
    for (const p of cases) {
      const plan = phys.buildPlan(p)
      assert.equal(vec.equals(vec.add(plan.vBoat, plan.vCurrent), plan.vResultant), true, `合成关系失败：${JSON.stringify(p)}`)
      assert.equal(vec.equals(vec.compose(plan.vx, plan.vy), plan.vResultant), true)
      assert.equal(vec.equals(vec.add(vec.decompose(plan.vBoat).x, vec.decompose(plan.vBoat).y), plan.vBoat), true)
    }
  })
})

describe('等比例二维坐标映射', () => {
  it('横纵共享唯一比例尺且物理 y 向上对应屏幕 y 减小', () => {
    const viewport = { width: 1000, height: 500 }
    const bounds = { xMin: -20, xMax: 80, yMin: -10, yMax: 70 }
    const m = map.createPlaneMapping(viewport, bounds, 20)
    assert.ok(m.scale > 0)
    close(m.scale, Math.min(960 / 100, 460 / 80), 1e-12, 'scale')
    const o = m.toScreen({ x: 0, y: 0 })
    assert.deepEqual(o, m.origin)
    const up = m.toScreen({ x: 0, y: 10 })
    const right = m.toScreen({ x: 10, y: 0 })
    close(o.y - up.y, 10 * m.scale, 1e-9, 'y 方向像素增量')
    close(right.x - o.x, 10 * m.scale, 1e-9, 'x 方向像素增量')
    close(o.y - up.y, right.x - o.x, 1e-9, '等比例不失真')
  })

  it('toScreen 与 toPhysical 互为逆映射，且保持物理边界在视口内', () => {
    const m = map.createPlaneMapping({ width: 800, height: 600 }, { xMin: -10, xMax: 90, yMin: -5, yMax: 65 }, { left: 30, right: 20, top: 25, bottom: 15 })
    for (const p of [{ x: 0, y: 0 }, { x: 36, y: 60 }, { x: -8, y: -4 }, { x: 85, y: 64 }]) {
      const back = m.toPhysical(m.toScreen(p))
      close(back.x, p.x, 1e-9, 'x 逆映射')
      close(back.y, p.y, 1e-9, 'y 逆映射')
    }
    const topLeft = m.toScreen({ x: m.bounds.xMin, y: m.bounds.yMax })
    assert.ok(topLeft.x >= 30 - 1e-9 && topLeft.y >= 25 - 1e-9)
    const bottomRight = m.toScreen({ x: m.bounds.xMax, y: m.bounds.yMin })
    assert.ok(bottomRight.x <= 800 - 20 + 1e-9 && bottomRight.y <= 600 - 15 + 1e-9)
  })

  it('非法视口或边界被拒绝', () => {
    assert.throws(() => map.createPlaneMapping({ width: 0, height: 500 }, { xMin: 0, xMax: 10, yMin: 0, yMax: 10 }), RangeError)
    assert.throws(() => map.createPlaneMapping({ width: 500, height: 500 }, { xMin: 10, xMax: 10, yMin: 0, yMax: 10 }), RangeError)
    assert.throws(() => map.createPlaneMapping({ width: 500, height: 500 }, { xMin: 0, xMax: 10, yMin: 0, yMax: NaN }), RangeError)
    assert.throws(() => map.createPlaneMapping({ width: 500, height: 500 }, { xMin: 0, xMax: 10, yMin: 0, yMax: 10 }, 300), RangeError)
  })
})

describe('三个预设的物理逻辑', () => {
  it('预设数量为 3，前两个锁定船头角度', () => {
    assert.deepEqual(scenes.PRESETS.map((p) => p.id), ['shortest-time', 'direct-opposite', 'free'])
    assert.equal(scenes.getPreset('shortest-time').locksHeading, true)
    assert.equal(scenes.getPreset('direct-opposite').locksHeading, true)
    assert.equal(scenes.getPreset('free').locksHeading, false)
  })

  it('预设一：垂直渡河即最短时间 Tmin = D / v，存在下游偏移', () => {
    const base = params()
    const { params: p, reason } = scenes.applyPreset('shortest-time', base)
    assert.equal(reason, null)
    assert.equal(p.headingAngleDeg, 0)
    assert.equal(base.headingAngleDeg, 0)
    const plan = phys.buildPlan(p)
    close(plan.crossingTime, base.width / base.boatSpeed, 1e-12, 'Tmin')
    close(plan.downstreamOffset, (base.currentSpeed * base.width) / base.boatSpeed, 1e-10, 'Δx')
    close(plan.vx, base.currentSpeed, 1e-12, 'vx')
    close(plan.vy, base.boatSpeed, 1e-12, 'vy')
    assert.equal(plan.reachesDirectOpposite, false)
  })

  it('预设二：v > u 时自动求得 θ* = -arcsin(u/v)，正对岸可达', () => {
    const base = params({ boatSpeed: 5, currentSpeed: 3, width: 60 })
    const { params: p, reason } = scenes.applyPreset('direct-opposite', base)
    assert.equal(reason, null)
    close(p.headingAngleDeg, (-Math.asin(3 / 5) * 180) / Math.PI, 1e-9, 'θ*')
    const plan = phys.buildPlan(p)
    close(plan.vx, 0, 1e-9, '正对岸 vx')
    close(plan.crossingTime, 60 / Math.sqrt(25 - 9), 1e-9, 'T*')
    close(plan.downstreamOffset, 0, 1e-9, 'Δx')
    close(plan.pathLength, 60, 1e-9, 'L')
    assert.equal(plan.reachesDirectOpposite, true)
    assert.ok(plan.crossingTime > 60 / 5, '正对岸时间应长于最短时间')
  })

  it('预设二：u = 0 时 θ* = 0，静水正对岸', () => {
    const { params: p, reason } = scenes.applyPreset('direct-opposite', params({ currentSpeed: 0 }))
    assert.equal(reason, null)
    assert.equal(p.headingAngleDeg, 0)
    const plan = phys.buildPlan(p)
    assert.equal(plan.reachesDirectOpposite, true)
    close(plan.downstreamOffset, 0, 1e-12)
  })

  it('预设二：v = u 不可达，返回明确原因且不生成虚假航向', () => {
    const base = params({ boatSpeed: 4, currentSpeed: 4, headingAngleDeg: 20 })
    assert.equal(phys.resolveDirectOppositeHeadingDeg(4, 4), null)
    assert.match(phys.resolveDirectOppositeReason(4, 4), /船速等于水流速度/)
    const { params: p, reason } = scenes.applyPreset('direct-opposite', base)
    assert.equal(p, null)
    assert.match(reason, /vy = 0/)
  })

  it('预设二：v < u 不可达，返回明确原因且不生成虚假结果', () => {
    const base = params({ boatSpeed: 3, currentSpeed: 8, headingAngleDeg: 15 })
    assert.equal(phys.resolveDirectOppositeHeadingDeg(3, 8), null)
    assert.match(phys.resolveDirectOppositeReason(3, 8), /船速小于水流速度/)
    const { params: p, reason } = scenes.applyPreset('direct-opposite', base)
    assert.equal(p, null)
    assert.match(reason, /无法抵消水流/)
  })

  it('预设三：自由调节不静默覆盖角度或任何参数', () => {
    const base = params({ width: 80, boatSpeed: 6, currentSpeed: 2, headingAngleDeg: -25 })
    const { params: p, reason } = scenes.applyPreset('free', base)
    assert.equal(reason, null)
    assert.deepEqual(p, base)
    assert.notEqual(p, base)
  })
})

describe('小船渡河物理核心与边界条件', () => {
  it('典型参数解析结果正确（D=60, v=5, u=3, θ=0）', () => {
    const plan = phys.buildPlan(params())
    assert.equal(plan.valid, true)
    assert.equal(plan.reachable, true)
    close(plan.vx, 3, 1e-12, 'vx')
    close(plan.vy, 5, 1e-12, 'vy')
    close(plan.crossingTime, 12, 1e-12, 'T')
    close(plan.downstreamOffset, 36, 1e-12, 'Δx')
    close(plan.pathLength, Math.hypot(3, 5) * 12, 1e-10, 'L')
    close(plan.trackAngleDeg, (Math.atan2(3, 5) * 180) / Math.PI, 1e-10, '实际航迹偏角')
    close(plan.params.headingAngleDeg, 0, 1e-12, '船头偏角')
    assert.notEqual(plan.params.headingAngleDeg, plan.trackAngleDeg)
    assertFinitePlan(plan)
  })

  it('水流速度为零：θ=0 时直达正对岸，Δx=0、L=D', () => {
    const plan = phys.buildPlan(params({ currentSpeed: 0, headingAngleDeg: 0 }))
    assert.equal(plan.reachable, true)
    assert.equal(plan.reachesDirectOpposite, true)
    assert.equal(plan.vCurrent.x, 0)
    assert.equal(plan.resultantDirectionUnit.y, 1)
    close(plan.downstreamOffset, 0, 1e-12)
    close(plan.pathLength, plan.params.width, 1e-12)
  })

  it('船速为零：合速度等于水流速度或无水流时为零矢量，均不可达', () => {
    const drifting = phys.buildPlan(params({ boatSpeed: 0, currentSpeed: 3 }))
    assert.equal(drifting.valid, true)
    assert.equal(drifting.reachable, false)
    assert.equal(drifting.duration, null)
    assert.equal(drifting.unreachableCode, 'no-cross-river-speed')
    assert.deepEqual(drifting.vBoat, { x: 0, y: 0 })
    assert.deepEqual(drifting.vResultant, { x: 3, y: 0 })
    assert.equal(drifting.resultantDirectionUnit.x, 1)
    assert.match(drifting.unreachableReason, /船速为零/)

    const still = phys.buildPlan(params({ boatSpeed: 0, currentSpeed: 0 }))
    assert.equal(still.reachable, false)
    assert.equal(still.resultantSpeed, 0)
    assert.equal(still.resultantDirectionRad, null)
    assert.equal(still.resultantDirectionUnit, null)
    assert.equal(still.trackAngleDeg, null)
    assertFinitePlan(still)
  })

  it('船速大于/等于/小于水流速度时 θ=0 均可渡河，只有 v>u 可正对岸', () => {
    for (const [v, u] of [[8, 3], [4, 4], [2, 7]]) {
      const plan = phys.buildPlan(params({ boatSpeed: v, currentSpeed: u, headingAngleDeg: 0 }))
      assert.equal(plan.reachable, true, `v=${v}, u=${u} 应可渡河`)
      close(plan.crossingTime, 60 / v, 1e-12)
      close(plan.downstreamOffset, (u * 60) / v, 1e-10)
      assert.equal(plan.reachesDirectOpposite, u === 0)
    }
    const direct = phys.buildPlan(params({ boatSpeed: 8, currentSpeed: 3, headingAngleDeg: phys.resolveDirectOppositeHeadingDeg(8, 3) }))
    assert.equal(direct.reachesDirectOpposite, true)
  })

  it('船头偏向上游可产生负下游偏移（在上游一侧登陆）', () => {
    const plan = phys.buildPlan(params({ boatSpeed: 5, currentSpeed: 3, headingAngleDeg: -60 }))
    assert.equal(plan.reachable, true)
    assert.ok(plan.vx < 0, 'vx 应为负')
    assert.ok(plan.downstreamOffset < 0, 'Δx 应为负')
    close(plan.vx, 3 - 5 * Math.sqrt(3) / 2, 1e-10)
    close(plan.pathLength, Math.hypot(plan.vx, plan.vy) * plan.crossingTime, 1e-10)
    assert.ok(plan.pathLength > 0, '航程须为正标量')
    assertFinitePlan(plan)
  })

  it('船头偏向下游时下游偏移与时间均增大', () => {
    const base = phys.buildPlan(params())
    const down = phys.buildPlan(params({ headingAngleDeg: 30 }))
    assert.ok(down.crossingTime > base.crossingTime)
    assert.ok(down.downstreamOffset > base.downstreamOffset)
  })

  it('角度端点 ±90° 精确给出 vy=0，不产生虚假超长渡河时间', () => {
    for (const deg of [-90, 90]) {
      const plan = phys.buildPlan(params({ headingAngleDeg: deg }))
      assert.equal(plan.vy, 0, `θ=${deg}° 时 vy 须精确为 0`)
      assert.equal(plan.reachable, false)
      assert.equal(plan.duration, null)
      assert.equal(plan.crossingTime, null)
      assert.equal(plan.downstreamOffset, null)
      assert.equal(plan.pathLength, null)
      assert.equal(plan.unreachableCode, 'no-cross-river-speed')
      assertFinitePlan(plan)
    }
  })

  it('合速度某分量为零时正常处理（vx=0 可达，vy=0 不可达）', () => {
    const angle = phys.resolveDirectOppositeHeadingDeg(5, 3)
    const direct = phys.buildPlan(params({ headingAngleDeg: angle }))
    assert.equal(direct.vx, 0)
    assert.equal(direct.reachable, true)
    assert.equal(direct.downstreamOffset, 0)
    const parallel = phys.buildPlan(params({ headingAngleDeg: -90 }))
    assert.equal(parallel.vy, 0)
    assert.equal(parallel.reachable, false)
  })

  it('非法河宽与非法参数被拒绝且结果全部有限，不出现 NaN/Infinity', () => {
    const bad = [
      { width: 0 }, { width: -10 }, { width: Number.NaN }, { width: Number.POSITIVE_INFINITY },
      { boatSpeed: -1 }, { boatSpeed: Number.NaN },
      { currentSpeed: -0.5 }, { currentSpeed: Number.POSITIVE_INFINITY },
      { headingAngleDeg: -91 }, { headingAngleDeg: 90.1 }, { headingAngleDeg: Number.NaN },
    ]
    for (const patch of bad) {
      const plan = phys.buildPlan(params(patch))
      assert.equal(plan.valid, false, `应判为非法：${JSON.stringify(patch)}`)
      assert.equal(plan.reachable, false)
      assert.equal(plan.unreachableCode, 'invalid-params')
      assert.equal(plan.duration, null)
      assert.equal(plan.crossingTime, null)
      assert.ok(plan.errors.length > 0)
      assertFinitePlan(plan)
      const st = phys.stateAt(plan, 5)
      assertFiniteState(st, Number.isFinite(patch.width) && patch.width > 0 ? patch.width : phys.DEFAULT_PARAMS.width)
      assert.equal(st.finished, true)
      assert.equal(st.t, 0)
    }
  })
})

describe('任意时刻采样、同步与精确停止', () => {
  it('可达时 x(t)=vx·t、y(t)=vy·t，与 plan 读数同步', () => {
    const plan = phys.buildPlan(params({ width: 60, boatSpeed: 5, currentSpeed: 3, headingAngleDeg: -20 }))
    const rad = (-20 * Math.PI) / 180
    const vx = 3 + 5 * Math.sin(rad)
    const vy = 5 * Math.cos(rad)
    for (const t of [0, 0.5, 3, 7.25, plan.duration - 0.001]) {
      const st = phys.stateAt(plan, t)
      assert.equal(st.t, t)
      assert.equal(st.finished, false)
      close(st.position.x, vx * t, 1e-9, `x(${t})`)
      close(st.position.y, vy * t, 1e-9, `y(${t})`)
      close(st.displacementX, st.position.x, 1e-12)
      close(st.displacementY, st.position.y, 1e-12)
      assert.equal(vec.equals(vec.add(st.vBoat, st.vCurrent), st.vResultant), true)
      assert.equal(st.crossingTime, plan.crossingTime)
      assert.equal(st.downstreamOffset, plan.downstreamOffset)
      assert.equal(st.pathLength, plan.pathLength)
      assert.equal(st.reachable, true)
      assert.equal(st.reachesDirectOpposite, plan.reachesDirectOpposite)
    }
  })

  it('到达对岸时精确停止于 (Δx, D)，不越过河岸', () => {
    const plan = phys.buildPlan(params())
    const atEnd = phys.stateAt(plan, plan.duration)
    assert.equal(atEnd.finished, true)
    assert.equal(atEnd.t, 12)
    close(atEnd.position.y, 60, 1e-12, '终点 y')
    close(atEnd.position.x, 36, 1e-12, '终点 x')
    const beyond = phys.stateAt(plan, 1000)
    assert.equal(beyond.finished, true)
    assert.deepEqual(beyond.position, atEnd.position)
    assert.equal(beyond.t, atEnd.t)
    const negative = phys.stateAt(plan, -50)
    assert.equal(negative.t, 0)
    assert.deepEqual(negative.position, { x: 0, y: 0 })
    const nanTime = phys.stateAt(plan, Number.NaN)
    assert.equal(nanTime.t, 0)
    assert.equal(nanTime.finished, false)
  })

  it('不可达计划的时间采样恒为 0，不生成虚假位移或渡河结果', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: -90 }))
    for (const t of [0, 1, 100, Number.POSITIVE_INFINITY]) {
      const st = phys.stateAt(plan, t)
      assert.equal(st.t, 0)
      assert.equal(st.finished, true)
      assert.deepEqual(st.position, { x: 0, y: 0 })
      assert.equal(st.crossingTime, null)
      assert.equal(st.downstreamOffset, null)
      assert.equal(st.pathLength, null)
      assertFiniteState(st, plan.params.width)
    }
  })

  it('船头朝向与实际航迹方向明确分离且各自一致', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: 0, currentSpeed: 4, boatSpeed: 5 }))
    const st = phys.stateAt(plan, 2)
    assert.equal(st.headingAngleDeg, 0)
    close(st.headingUnit.x, 0, 1e-12, '船头朝上游分量为 0')
    close(st.headingUnit.y, 1, 1e-12, '船头指向正对岸')
    close(st.trackAngleDeg, (Math.atan2(4, 5) * 180) / Math.PI, 1e-10, '实际航迹方向')
    close(st.resultantDirectionRad, Math.atan2(5, 4), 1e-12, '合速度数学角')
    assert.ok(st.trackAngleDeg > 30, '船头与实际方向须明显区分')
  })

  it('全参数组合扫描：无 NaN/Infinity、无越岸、合速度恒等于分速度之和', () => {
    let checked = 0
    for (const width of [10, 60, 200]) {
      for (const boatSpeed of [0, 3, 5, 10]) {
        for (const currentSpeed of [0, 3, 5, 10, 15]) {
          for (const headingAngleDeg of [-90, -85, -45, -30, 0, 30, 85, 90]) {
            const plan = phys.buildPlan(params({ width, boatSpeed, currentSpeed, headingAngleDeg }))
            assertFinitePlan(plan)
            assert.equal(vec.equals(vec.add(plan.vBoat, plan.vCurrent), plan.vResultant), true)
            if (plan.reachable) {
              assert.ok(plan.crossingTime > 0 && Number.isFinite(plan.crossingTime))
              assert.ok(plan.duration === plan.crossingTime)
              assert.ok(plan.pathLength > 0 && Number.isFinite(plan.pathLength))
              assert.ok(plan.bounds.xMin <= 0 && plan.bounds.xMax >= (plan.downstreamOffset ?? 0))
              assert.ok(plan.bounds.yMax >= width)
              for (const frac of [0, 0.25, 0.6, 0.999, 1, 1.5]) {
                const st = phys.stateAt(plan, plan.duration * frac)
                assertFiniteState(st, width)
                assert.equal(vec.equals(vec.add(st.vBoat, st.vCurrent), st.vResultant), true)
                checked++
              }
              assert.equal(phys.stateAt(plan, plan.duration).finished, true)
              assert.equal(phys.stateAt(plan, plan.duration).position.y, width)
            } else {
              assert.equal(plan.duration, null)
              assert.ok(plan.unreachableReason && plan.unreachableReason.length > 0)
              assertFiniteState(phys.stateAt(plan, 10), width)
            }
          }
        }
      }
    }
    assert.ok(checked > 1000, `采样检查数不足：${checked}`)
  })
})
