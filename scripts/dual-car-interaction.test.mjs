/**
 * 双车追及与相遇 —— 阶段 C 参数、场景与时间控制联动测试（零新增依赖）
 *
 * 通过 Vite SSR 加载阶段 B/C 源码，验证六个预设、独立参数、统一时钟、
 * 事件展示分类与场景/读数一致性。DOM 级交互由浏览器专项验收覆盖。
 * 用法：node --test scripts/dual-car-interaction.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let P // physics.ts
let S // scenes.ts
let SIM // simulation.ts

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const base = '/src/modules/kinematics/dual-car-chase'
  P = await server.ssrLoadModule(`${base}/physics.ts`)
  S = await server.ssrLoadModule(`${base}/scenes.ts`)
  SIM = await server.ssrLoadModule(`${base}/simulation.ts`)
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-6, label = '') =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}（容差 ${eps}）`,
  )

const sceneById = (id) => {
  const s = S.DUAL_CAR_SCENES.find((x) => x.id === id)
  assert.ok(s, `缺少情景 ${id}`)
  return s
}

describe('六个典型情景真实参数与事件结果', () => {
  const expected = [
    { id: 'chase-uniform', name: '匀速追及', count: 1, t: 2.4, tangent: false },
    { id: 'chase-no', name: '匀速无法追及', count: 0, t: null, tangent: false },
    { id: 'chase-accel', name: '加速追及', count: 1, t: (2 + Math.sqrt(34)) / 1.5, tangent: false },
    { id: 'chase-critical', name: '减速追及临界', count: 1, t: 4, tangent: true },
    { id: 'meet-uniform', name: '匀速相向相遇', count: 1, t: 30 / 9, tangent: false },
    { id: 'meet-accel', name: '匀变速相向相遇', count: 1, t: (-8 + Math.sqrt(92)) / 0.5, tangent: false },
  ]

  it('预设数量与名称齐全，且不携带示例交点结果', () => {
    assert.equal(S.DUAL_CAR_SCENES.length, 6)
    assert.equal(S.DEFAULT_DUAL_SCENE.id, 'chase-uniform')
    for (const s of S.DUAL_CAR_SCENES) {
      assert.equal('sampleEvent' in s, false)
      assert.equal('sampleEvent' in s.params, false)
      assert.ok(s.params.duration >= 1)
    }
  })

  for (const exp of expected) {
    it(`${exp.name}：加载真实参数后事件求解正确`, () => {
      const s = sceneById(exp.id)
      assert.equal(s.name, exp.name)
      const r = P.solveCoincidences(s.params)
      assert.equal(r.events.length, exp.count, `${exp.id} 事件数`)
      if (exp.count > 0) {
        close(r.events[0].t, exp.t, 1e-6, `${exp.id} 事件时间`)
        assert.equal(r.events[0].tangent, exp.tangent)
        close(P.carPosition(s.params.carA, r.events[0].t, s.params.duration),
          P.carPosition(s.params.carB, r.events[0].t, s.params.duration),
          P.TOLERANCE.position, `${exp.id} 位置一致`)
      }
    })
  }
})

describe('A / B 参数独立修改与事件重算', () => {
  it('仅修改 A 车初速度，B 车参数保持不变并重新求解事件', () => {
    const base = S.cloneParams(sceneById('chase-uniform').params)
    const r0 = P.solveCoincidences(base)
    close(r0.events[0].t, 2.4)

    const next = S.cloneParams(base)
    next.carA.v0 = 6
    assert.deepEqual(next.carB, base.carB)
    const r1 = P.solveCoincidences(next)
    assert.equal(r1.events.length, 1)
    close(r1.events[0].t, 12 / 3, 1e-6)
    close(P.stateAt(next, 0).carB.x, base.carB.x0)
  })

  it('仅修改 B 车初始位置，A 车参数保持不变并重新求解事件', () => {
    const base = S.cloneParams(sceneById('chase-uniform').params)
    const next = S.cloneParams(base)
    next.carB.x0 = 30
    assert.deepEqual(next.carA, base.carA)
    const r = P.solveCoincidences(next)
    assert.equal(r.events.length, 0)
    close(P.stateAt(next, 0).gap, 30)
  })

  it('duration 变化后观察时段边界上的事件随之改变', () => {
    const base = S.cloneParams(sceneById('chase-uniform').params)
    assert.equal(P.solveCoincidences({ ...base, duration: 2 }).events.length, 0)
    assert.equal(P.solveCoincidences({ ...base, duration: 2.4 }).events.length, 1)
  })
})

describe('统一仿真时钟、播放、暂停、单步、倍速与跳转', () => {
  it('播放时按倍速推进，暂停后时间冻结，重置回到起点', () => {
    const sim = SIM.createSim(S.cloneParams(sceneById('chase-uniform').params))
    SIM.setPlaying(sim, true)
    SIM.advance(sim, 1000) // 首帧仅记录 lastTs
    close(sim.t, 0)
    SIM.advance(sim, 1100) // 0.1 s × 1×
    close(sim.t, 0.1, 1e-9)
    SIM.setPlaying(sim, false)
    SIM.advance(sim, 5000)
    close(sim.t, 0.1, 1e-9)

    sim.speed = 2
    SIM.setPlaying(sim, true)
    SIM.advance(sim, 5100)
    SIM.advance(sim, 5200) // 0.1 s × 2×
    close(sim.t, 0.3, 1e-9)

    sim.speed = 0.5
    SIM.advance(sim, 5300)
    SIM.advance(sim, 5400) // 连续两帧 0.05 s × 0.5×
    close(sim.t, 0.4, 1e-9)

    sim.speed = 1
    SIM.seek(sim, 0)
    close(sim.t, 0)
  })

  it('追上事件不中断播放，到达观察时段终点后按原模型规则结束', () => {
    const p = S.cloneParams(sceneById('chase-uniform').params)
    const sim = SIM.createSim(p)
    SIM.setPlaying(sim, true)
    SIM.advance(sim, 0)
    let finished = false
    for (let i = 1; i <= 110; i++) {
      if (SIM.advance(sim, i * 50)) {
        finished = true
        break
      }
      if (sim.t > 2.4 && sim.t < p.duration) {
        assert.equal(sim.playing, true, '追上后不应中断播放')
      }
    }
    assert.equal(finished, true)
    close(sim.t, p.duration, 1e-9)
    assert.equal(sim.playing, false)
  })

  it('单步与时间跳转在 [0, duration] 内截断且共用同一 sim.t', () => {
    const p = S.cloneParams(sceneById('meet-uniform').params)
    const sim = SIM.createSim(p)
    SIM.seek(sim, 1)
    SIM.stepBy(sim, 0.1)
    close(sim.t, 1.1, 1e-9)
    SIM.stepBy(sim, -0.1)
    close(sim.t, 1, 1e-9)
    SIM.stepBy(sim, -99)
    close(sim.t, 0)
    SIM.stepBy(sim, 99)
    close(sim.t, p.duration)
    SIM.stepBy(sim, 0.1)
    close(sim.t, p.duration)
  })
})

describe('场景与读数同源、事件展示分类与观察时段边界', () => {
  it('六个情景的 stateAt 读数与 carPosition / relativeStateAt 完全一致', () => {
    for (const scene of S.DUAL_CAR_SCENES) {
      const p = scene.params
      for (let i = 0; i <= 20; i++) {
        const t = (p.duration * i) / 20
        const st = P.stateAt(p, t)
        close(st.t, t, 1e-9)
        close(st.carA.x, P.carPosition(p.carA, t, p.duration), 1e-9)
        close(st.carB.x, P.carPosition(p.carB, t, p.duration), 1e-9)
        close(st.carA.v, P.carVelocity(p.carA, t, p.duration), 1e-9)
        close(st.carB.v, P.carVelocity(p.carB, t, p.duration), 1e-9)
        close(st.relativePosition, st.carA.x - st.carB.x, 1e-9)
        close(st.gap, Math.abs(st.relativePosition), 1e-9)
        assert.equal(P.isCoincidentAt(p, t), st.gap <= P.TOLERANCE.position)
      }
    }
  })

  it('六类事件展示文案区分无事件、初始重合、追及、临界、多事件与持续重合', () => {
    assert.match(
      S.formatCoincidenceEvents(P.solveCoincidences(sceneById('chase-no').params)),
      /观察时段内未发生位置重合/,
    )
    assert.match(
      S.formatCoincidenceEvents(P.solveCoincidences(sceneById('chase-uniform').params)),
      /追上 \/ 相遇：t = 2\.40 s，x = 19\.20 m/,
    )
    assert.match(
      S.formatCoincidenceEvents(P.solveCoincidences(sceneById('chase-critical').params)),
      /临界接触（未穿越）：t = 4\.00 s，x = 32\.00 m/,
    )

    const initial = { carA: { x0: 4, v0: 5, a: 0 }, carB: { x0: 4, v0: 2, a: 0 }, duration: 5 }
    assert.match(S.formatCoincidenceEvents(P.solveCoincidences(initial)), /初始重合：t = 0\.00 s/)

    const multiple = { carA: { x0: 0, v0: 10, a: -2 }, carB: { x0: 8, v0: 0, a: 0 }, duration: 10 }
    const multiText = S.formatCoincidenceEvents(P.solveCoincidences(multiple))
    assert.match(multiText, /1\. 追上 \/ 相遇/)
    assert.match(multiText, /2\. 追上 \/ 相遇/)

    const continuous = { carA: { x0: 2, v0: 3, a: -1 }, carB: { x0: 2, v0: 3, a: -1 }, duration: 5 }
    assert.match(
      S.formatCoincidenceEvents(P.solveCoincidences(continuous)),
      /两车在整个观察时段内持续重合/,
    )
    assert.equal(P.solveCoincidences(continuous).events.length, 1)
  })

  it('速度与间距极值分析文本来自 carTurningTime / relativeTurningTime', () => {
    const p = { carA: { x0: 0, v0: 10, a: -4 }, carB: { x0: 12, v0: -2, a: 0 }, duration: 6 }
    const lines = S.formatMotionInsight(
      p,
      P.carTurningTime,
      P.relativeTurningTime,
      (q, t) => P.relativeStateAt(q, t).gap,
    )
    assert.ok(lines.some((l) => /A 车在 t = 2\.50 s/.test(l)))
    assert.ok(lines.some((l) => /两车间距在 t = 3\.00 s/.test(l)))
  })

  it('目标标尺范围覆盖两车全轨迹与全部有效事件位置', () => {
    for (const scene of S.DUAL_CAR_SCENES) {
      const p = scene.params
      const range = S.dualTargetRange(p)
      const r = P.solveCoincidences(p)
      for (const ev of r.events) {
        assert.ok(ev.x >= range.min && ev.x <= range.max)
      }
      for (let i = 0; i <= 40; i++) {
        const t = (p.duration * i) / 40
        assert.ok(P.carPosition(p.carA, t, p.duration) >= range.min)
        assert.ok(P.carPosition(p.carA, t, p.duration) <= range.max)
        assert.ok(P.carPosition(p.carB, t, p.duration) >= range.min)
        assert.ok(P.carPosition(p.carB, t, p.duration) <= range.max)
      }
    }
  })
})
