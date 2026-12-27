/**
 * 双车追及与相遇 —— 阶段 B 物理核心自动化测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 物理源码。
 * 用法：node --test scripts/dual-car-physics.test.mjs
 *
 * 数值容差见 physics.ts 的 TOLERANCE：
 *   time = 1e-9 s（观察时段边界与根去重）
 *   position = 1e-7 m（重合判定与事件代回验算）
 *   velocity = 1e-9 m/s、acceleration = 1e-9 m/s²（方程退化判定）
 *   discriminantRelative = 1e-9（判别式重根判定）
 * 所有预期事件位置均由解析式独立验算，并逐条代回两车位置方程。
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let P

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  P = await server.ssrLoadModule(
    '/src/modules/kinematics/dual-car-chase/physics.ts',
  )
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-6, label = '') =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}（容差 ${eps}）`,
  )

const params = (carA, carB, duration) => ({ carA, carB, duration })

const assertEventConsistency = (p, result, label = '') => {
  for (const e of result.events) {
    assert.ok(e.t >= -P.TOLERANCE.time && e.t <= p.duration + P.TOLERANCE.time,
      `${label} 事件时间 ${e.t} 超出 [0, ${p.duration}]`)
    const xA = P.carPosition(p.carA, e.t, p.duration)
    const xB = P.carPosition(p.carB, e.t, p.duration)
    close(xA, xB, P.TOLERANCE.position, `${label} t=${e.t} 两车位置一致性`)
    close(e.x, xA, P.TOLERANCE.position, `${label} t=${e.t} 事件位置与 A 车一致性`)
    close(e.x, xB, P.TOLERANCE.position, `${label} t=${e.t} 事件位置与 B 车一致性`)
    close(P.stateAt(p, e.t).gap, 0, P.TOLERANCE.position, `${label} t=${e.t} 间距归零`)
  }
}

describe('单车解析函数与统一时间基准', () => {
  it('两车位置、速度、加速度支持正负与反向运动，且与观察时段无关', () => {
    const car = { x0: -4, v0: -3, a: 2 }
    close(P.carPosition(car, 0, 5), -4)
    close(P.carPosition(car, 2, 5), -4 - 6 + 4, 1e-9)
    close(P.carVelocity(car, 2, 5), 1, 1e-9)
    close(P.carVelocity(car, 4, 5), 5, 1e-9)
    close(P.carAcceleration(car, 5), 2, 1e-9)
    close(P.carTurningTime(car, 5), 1.5, 1e-9)
  })

  it('stateAt 截断时间并返回有符号相对位置与非负间距', () => {
    const p = params({ x0: 0, v0: 8, a: 0 }, { x0: 12, v0: 3, a: 0 }, 5)
    const s0 = P.stateAt(p, -2)
    close(s0.t, 0)
    close(s0.relativePosition, -12, 1e-9)
    close(s0.gap, 12, 1e-9)
    const sEnd = P.stateAt(p, 99)
    close(sEnd.t, 5)
    close(sEnd.carA.x, 40, 1e-9)
    close(sEnd.carB.x, 27, 1e-9)
    close(sEnd.relativePosition, 13, 1e-9)
    close(sEnd.gap, 13, 1e-9)
  })

  it('relativeStateAt 与 relativeCoefficients 一致', () => {
    const p = params({ x0: 0, v0: 2, a: 1.5 }, { x0: 10, v0: 4, a: 0 }, 6)
    assert.deepEqual(P.relativeCoefficients(p), { c0: -10, u0: -2, alpha: 1.5 })
    const r = P.relativeStateAt(p, 2)
    close(r.position, -10 - 4 + 3, 1e-9)
    close(r.velocity, 1, 1e-9)
    close(r.acceleration, 1.5, 1e-9)
    close(r.gap, 11, 1e-9)
    close(P.relativeTurningTime(p), 4 / 3, 1e-9)
  })
})

describe('匀速追及、无法追及与匀速相遇', () => {
  it('匀速追及：后车追上前车，唯一离散事件', () => {
    const p = params({ x0: 0, v0: 8, a: 0 }, { x0: 12, v0: 3, a: 0 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.alwaysCoincident, false)
    assert.equal(r.initiallyCoincident, false)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 2.4, 1e-9)
    close(r.events[0].x, 19.2, 1e-9)
    assert.equal(r.events[0].kind, 'discrete')
    assert.equal(r.events[0].tangent, false)
    assertEventConsistency(p, r, '匀速追及')
  })

  it('匀速无法追及：根在观察时段外，间距持续增大', () => {
    const p = params({ x0: 0, v0: 3, a: 0 }, { x0: 12, v0: 4, a: 0 }, 6)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 0)
    close(P.stateAt(p, 0).gap, 12, 1e-9)
    close(P.stateAt(p, 6).gap, 18, 1e-9)
  })

  it('匀速相向相遇：相遇后继续各自运动，后续无额外事件', () => {
    const p = params({ x0: 0, v0: 5, a: 0 }, { x0: 30, v0: -4, a: 0 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 30 / 9, 1e-9)
    close(r.events[0].x, 50 / 3, 1e-9)
    assert.equal(r.events[0].kind, 'discrete')
    assertEventConsistency(p, r, '匀速相遇')
    close(P.stateAt(p, 5).carA.x, 25, 1e-9)
    close(P.stateAt(p, 5).carB.x, 10, 1e-9)
  })

  it('相对加速度为零的一次方程求解（-2.4 s 之类负根被排除）', () => {
    const p = params({ x0: 0, v0: 2, a: 3 }, { x0: 10, v0: 5, a: 3 }, 6)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 0)
    const p2 = params({ x0: 0, v0: 5, a: -1 }, { x0: 10, v0: 2, a: -1 }, 6)
    const r2 = P.solveCoincidences(p2)
    assert.equal(r2.events.length, 1)
    close(r2.events[0].t, 10 / 3, 1e-9)
    assertEventConsistency(p2, r2, '相对加速度为零')
  })
})

describe('匀变速追及与相遇', () => {
  it('匀变速追及：仅正时间有效根', () => {
    const p = params({ x0: 0, v0: 2, a: 1.5 }, { x0: 10, v0: 4, a: 0 }, 6)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    const expected = (2 + Math.sqrt(34)) / 1.5
    close(r.events[0].t, expected, 1e-9)
    close(r.events[0].x, 10 + 4 * expected, 1e-9)
    assertEventConsistency(p, r, '匀变速追及')
  })

  it('匀变速相向相遇：各自独立初速度与加速度', () => {
    const p = params({ x0: 0, v0: 2, a: 1 }, { x0: 28, v0: -6, a: 0.5 }, 6)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    const expected = (-8 + Math.sqrt(92)) / 0.5
    close(r.events[0].t, expected, 1e-9)
    close(r.events[0].x, 2 * expected + 0.5 * expected * expected, 1e-9)
    assert.equal(r.events[0].tangent, false)
    assertEventConsistency(p, r, '匀变速相遇')
  })
})

describe('二次方程边界情形', () => {
  it('临界重根：位置重合但无穿越，标记 tangent', () => {
    const p = params({ x0: 0, v0: 12, a: -2 }, { x0: 16, v0: 4, a: 0 }, 8)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 4, 1e-9)
    close(r.events[0].x, 32, 1e-9)
    assert.equal(r.events[0].kind, 'discrete')
    assert.equal(r.events[0].tangent, true)
    // 重根两侧相对位置同号（均为负，A 始终在 B 后方），未发生穿越
    assert.ok(P.relativeStateAt(p, 3.5).position < 0)
    assert.ok(P.relativeStateAt(p, 4.5).position < 0)
    assertEventConsistency(p, r, '临界重根')
  })

  it('无实根：最小间距仍大于零', () => {
    const p = params({ x0: 0, v0: 10, a: -2 }, { x0: 30, v0: 0, a: 0 }, 10)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 0)
    close(P.relativeTurningTime(p), 5, 1e-9)
    close(P.stateAt(p, 5).gap, 5, 1e-9)
  })

  it('两个有效根：全部保留并按时间升序', () => {
    const p = params({ x0: 0, v0: 10, a: -2 }, { x0: 8, v0: 0, a: 0 }, 10)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 2)
    const t1 = 5 - Math.sqrt(17)
    const t2 = 5 + Math.sqrt(17)
    close(r.events[0].t, t1, 1e-9)
    close(r.events[1].t, t2, 1e-9)
    assert.ok(r.events[0].t < r.events[1].t)
    assert.equal(r.events[0].tangent, false)
    assert.equal(r.events[1].tangent, false)
    assertEventConsistency(p, r, '两个有效根')
  })

  it('速度变号后的位置重合仍被求解', () => {
    const p = params({ x0: 0, v0: 10, a: -4 }, { x0: 12, v0: -2, a: 0 }, 6)
    close(P.carTurningTime(p.carA, p.duration), 2.5, 1e-9)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 2)
    const t1 = 3 - Math.sqrt(3)
    const t2 = 3 + Math.sqrt(3)
    close(r.events[0].t, t1, 1e-9)
    close(r.events[1].t, t2, 1e-9)
    assert.ok(t2 > 2.5)
    assert.ok(P.carVelocity(p.carA, t2, p.duration) < 0)
    assert.equal(r.events[1].kind, 'discrete')
    assertEventConsistency(p, r, '速度变号')
  })
})

describe('初始重合、持续重合与恒定间距', () => {
  it('初始位置重合：标记 initial，与之后运动区分', () => {
    const p = params({ x0: 4, v0: 5, a: 0 }, { x0: 4, v0: 2, a: 0 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.alwaysCoincident, false)
    assert.equal(r.initiallyCoincident, true)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 0)
    close(r.events[0].x, 4)
    assert.equal(r.events[0].kind, 'initial')
    assert.equal(r.events[0].tangent, false)
    assertEventConsistency(p, r, '初始重合')
  })

  it('初始重合且立刻分离（相对加速度非零）：仍为 initial 且为临界接触', () => {
    const p = params({ x0: 0, v0: 0, a: 2 }, { x0: 0, v0: 0, a: 0 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.alwaysCoincident, false)
    assert.equal(r.initiallyCoincident, true)
    assert.equal(r.events.length, 1)
    assert.equal(r.events[0].kind, 'initial')
    assert.equal(r.events[0].tangent, true)
  })

  it('持续重合：全时段相对位置为零，仅一条 continuous 事件', () => {
    const p = params({ x0: 2, v0: 3, a: -1 }, { x0: 2, v0: 3, a: -1 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.alwaysCoincident, true)
    assert.equal(r.initiallyCoincident, true)
    assert.equal(r.events.length, 1)
    assert.equal(r.events[0].kind, 'continuous')
    close(r.events[0].t, 0)
    close(r.events[0].x, 2, 1e-9)
    close(P.stateAt(p, 3).gap, 0, P.TOLERANCE.position)
  })

  it('恒定间距：相对速度与相对加速度均为零但初始分离', () => {
    const p = params({ x0: 0, v0: 3, a: 2 }, { x0: 7, v0: 3, a: 2 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.alwaysCoincident, false)
    assert.equal(r.initiallyCoincident, false)
    assert.equal(r.events.length, 0)
    close(P.stateAt(p, 0).gap, 7, 1e-9)
    close(P.stateAt(p, 2.5).gap, 7, 1e-9)
    close(P.stateAt(p, 5).gap, 7, 1e-9)
  })
})

describe('负时间根与观察时段边界', () => {
  it('负时间根被排除', () => {
    const p = params({ x0: 0, v0: 2, a: 0 }, { x0: 10, v0: 5, a: 0 }, 5)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 0)
    assert.ok(P.relativeCoefficients(p).c0 / -P.relativeCoefficients(p).u0 < 0)
  })

  it('根恰好落在观察时段终点时有效', () => {
    const p = params({ x0: 0, v0: 5, a: 0 }, { x0: 10, v0: 0, a: 0 }, 2)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 2, 1e-9)
    close(r.events[0].x, 10, 1e-9)
    assertEventConsistency(p, r, '时段终点')
  })

  it('根略超出观察时段时排除，延长时段后重新出现', () => {
    const base = { x0: 0, v0: 5, a: 0 }
    const other = { x0: 10, v0: 0, a: 0 }
    assert.equal(P.solveCoincidences(params(base, other, 1.9)).events.length, 0)
    const r = P.solveCoincidences(params(base, other, 2.1))
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 2, 1e-9)
  })
})

describe('采样序列与参数变化后的重新计算', () => {
  it('采样序列两车与相对量同源，间距恒非负', () => {
    const p = params({ x0: 0, v0: 2, a: 1.5 }, { x0: 10, v0: 4, a: 0 }, 6)
    const s = P.sampleDualSeries(p, 60)
    assert.equal(s.t.length, 61)
    assert.equal(s.xA.length, s.t.length)
    assert.equal(s.xB.length, s.t.length)
    close(s.t[0], 0, 1e-9)
    close(s.t[60], 6, 1e-9)
    for (let i = 0; i <= 60; i++) {
      close(s.xA[i], P.carPosition(p.carA, s.t[i], 6), 1e-9)
      close(s.xB[i], P.carPosition(p.carB, s.t[i], 6), 1e-9)
      close(s.vA[i], P.carVelocity(p.carA, s.t[i], 6), 1e-9)
      close(s.aB[i], 0, 1e-9)
      close(s.relativePosition[i], s.xA[i] - s.xB[i], 1e-9)
      close(s.gap[i], Math.abs(s.relativePosition[i]), 1e-9)
    }
  })

  it('修改任一车参数后事件与状态同步重新计算', () => {
    const p = params({ x0: 0, v0: 5, a: 0 }, { x0: 10, v0: 0, a: 0 }, 5)
    close(P.solveCoincidences(p).events[0].t, 2, 1e-9)

    const p2 = params({ ...p.carA }, { x0: 20, v0: 0, a: 0 }, 5)
    close(P.solveCoincidences(p2).events[0].t, 4, 1e-9)

    const p3 = params({ x0: 0, v0: 0, a: 2 }, { x0: 10, v0: 0, a: 0 }, 5)
    const r3 = P.solveCoincidences(p3)
    assert.equal(r3.events.length, 1)
    close(r3.events[0].t, Math.sqrt(10), 1e-9)
    assertEventConsistency(p3, r3, '参数变化')
  })
})
