/**
 * 双车追及与相遇 —— 阶段 E 最终联调专项测试（零新增依赖）
 *
 * 覆盖时间跳转草稿同步、输入编辑保护、时长合法范围、窄屏标签避让与
 * 「标签优化不改变真实物理坐标」等回归项。
 * 用法：node --test scripts/dual-car-final.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let P // physics.ts
let M // draw/chartModel.ts
let C // draw/charts.ts
let L // draw/chartLabels.ts
let J // jumpDraft.ts
let S // scenes.ts
let SIM // simulation.ts

const BASE = '/src/modules/kinematics/dual-car-chase'

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  P = await server.ssrLoadModule(`${BASE}/physics.ts`)
  M = await server.ssrLoadModule(`${BASE}/draw/chartModel.ts`)
  C = await server.ssrLoadModule(`${BASE}/draw/charts.ts`)
  L = await server.ssrLoadModule(`${BASE}/draw/chartLabels.ts`)
  J = await server.ssrLoadModule(`${BASE}/jumpDraft.ts`)
  S = await server.ssrLoadModule(`${BASE}/scenes.ts`)
  SIM = await server.ssrLoadModule(`${BASE}/simulation.ts`)
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-6, label = '') =>
  assert.ok(Math.abs(actual - expected) <= eps, `${label} 期望 ${expected}，实际 ${actual}`)

const dataOf = (p, samples = 240) => {
  const result = P.solveCoincidences(p)
  return { result, data: M.buildChartData(p, result, samples) }
}

function createMockCtx() {
  const rec = { texts: [], moves: [], lines: [], arcs: [], rects: [], fills: 0 }
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    clearRect() {},
    setTransform() {},
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo(x, y) { rec.moves.push([x, y]) },
    lineTo(x, y) { rec.lines.push([x, y]) },
    arc(x, y, r) { rec.arcs.push([x, y, r]) },
    arcTo() {},
    stroke() {},
    fill() { rec.fills++ },
    setLineDash() {},
    measureText(t) { return { width: String(t).length * 6.2 } },
    fillText(text, x, y) { rec.texts.push({ text: String(text), x, y }) },
  }
  return { ctx, rec }
}

const drawOne = (data, t, kind, width, height = 220) => {
  const mock = createMockCtx()
  C.drawDualChart(mock.ctx, width, height, data, P.stateAt(data.params, t), kind)
  return mock.rec
}

const allText = (rec) => rec.texts.map((i) => i.text).join(' | ')

describe('时间跳转草稿与仿真时钟解耦', () => {
  it('E01 初始草稿与 t=0 一致且无校验错误', () => {
    const d = J.createJumpDraft()
    assert.equal(d.text, '0.00')
    assert.equal(d.error, null)
    assert.equal(d.editing, false)
  })

  it('E02 参数修改：跳转后再改车辆参数，仿真归零且草稿同步归零', () => {
    const sim = SIM.createSim(S.cloneParams(S.DEFAULT_DUAL_SCENE.params))
    let draft = J.createJumpDraft()
    SIM.setPlaying(sim, true)
    SIM.advance(sim, 1000)
    SIM.seek(sim, 3.2)
    draft = J.syncJumpDraft(draft, sim.t)
    assert.equal(draft.text, '3.20')
    assert.equal(sim.t, 3.2)

    // 模拟 updateCar('A', { v0: ... }) 的 applyParams
    sim.params = S.cloneParams({ ...sim.params, carA: { ...sim.params.carA, v0: 12 } })
    sim.t = 0
    SIM.setPlaying(sim, false)
    draft = J.createJumpDraft(sim.t)
    assert.equal(sim.t, 0)
    assert.equal(draft.text, '0.00')
    assert.equal(draft.error, null)
  })

  it('E03 六个典型情景切换后草稿均为 0.00 且事件重算', () => {
    for (const scene of S.DUAL_CAR_SCENES) {
      const sim = SIM.createSim(S.cloneParams(scene.params))
      SIM.seek(sim, 4)
      let draft = J.syncJumpDraft(J.createJumpDraft(), sim.t)
      assert.equal(draft.text, '4.00')
      sim.params = S.cloneParams(scene.params)
      sim.t = 0
      SIM.setPlaying(sim, false)
      draft = J.createJumpDraft(sim.t)
      assert.equal(draft.text, '0.00', scene.id)
      const r = P.solveCoincidences(sim.params)
      assert.equal(r.alwaysCoincident, false)
    }
  })

  it('E04 实验时长修改后合法时间范围同步变化，旧时间越界被提示', () => {
    let duration = 5
    let draft = J.createJumpDraft()
    SIM.seek(SIM.createSim(S.cloneParams({ ...S.DEFAULT_DUAL_SCENE.params, duration })), 4.5)
    draft = J.syncJumpDraft(draft, 4.5)
    assert.deepEqual(J.parseJumpTime(draft.text, duration), { time: 4.5 })

    duration = 3
    draft = J.createJumpDraft(0)
    assert.deepEqual(J.parseJumpTime('4.50', duration), { error: '时间范围 0 ~ 3 s' })
    assert.deepEqual(J.parseJumpTime('2.50', duration), { time: 2.5 })
    assert.deepEqual(J.parseJumpTime('3', duration), { time: 3 })
    assert.deepEqual(J.parseJumpTime('3.01', duration), { error: '时间范围 0 ~ 3 s' })
  })

  it('E05 用户正在输入时，每帧渲染与非强制同步均不覆盖草稿', () => {
    const sim = SIM.createSim(S.cloneParams(S.DEFAULT_DUAL_SCENE.params))
    let draft = J.editJumpDraft(J.createJumpDraft(), '3.')
    assert.equal(draft.editing, true)
    SIM.setPlaying(sim, true)
    for (let i = 1; i <= 12; i++) {
      SIM.advance(sim, i * 50)
      draft = J.keepJumpDraftOnFrame(draft)
      draft = J.syncJumpDraft(draft, sim.t)
      assert.equal(draft.text, '3.', `第 ${i} 帧覆盖了用户输入`)
    }
    assert.ok(sim.t > 0.5)
    // 失焦后显式操作才同步
    draft = J.setJumpEditing(draft, false)
    draft = J.syncJumpDraft(draft, sim.t)
    assert.equal(draft.text, sim.t.toFixed(2))
  })

  it('E06 单步、拖动、跳转与事件定位后草稿反映当前仿真时间', () => {
    const sim = SIM.createSim(S.cloneParams(S.DEFAULT_DUAL_SCENE.params))
    let draft = J.createJumpDraft()
    SIM.stepBy(sim, 0.1)
    draft = J.syncJumpDraft(draft, sim.t)
    assert.equal(draft.text, '0.10')
    SIM.seek(sim, 2.45)
    draft = J.syncJumpDraft(draft, sim.t)
    assert.equal(draft.text, '2.45')
    const r = P.solveCoincidences(sim.params)
    assert.ok(r.events.length > 0)
    const ev = r.events[0]
    SIM.seek(sim, ev.t)
    draft = J.createJumpDraft(sim.t) // 事件定位按钮强制同步
    assert.equal(draft.text, ev.t.toFixed(2))
    close(P.stateAt(sim.params, sim.t).gap, 0, 1e-7, '事件定位间距')
  })

  it('E07 非法输入校验与错误清除保持原有行为', () => {
    for (const bad of ['', 'abc', '1.2.3', '-1', '99']) {
      const res = J.parseJumpTime(bad, 6)
      assert.ok('error' in res, bad)
    }
    let draft = { ...J.createJumpDraft(), text: '99', error: '时间范围 0 ~ 6 s' }
    draft = J.editJumpDraft(draft, '2.5')
    assert.equal(draft.error, null)
    assert.deepEqual(J.parseJumpTime(draft.text, 6), { time: 2.5 })
  })
})

describe('窄屏标签避让与真实物理坐标保护', () => {
  it('E08 LabelPlacer 保证标签位于绘图区内且不与预留区重叠', () => {
    const placer = new L.LabelPlacer(318, 195)
    placer.reserve({ x: 0, y: 0, w: 318, h: 34 })
    placer.reserve({ x: 100, y: 80, w: 70, h: 18 })
    const p = placer.place(60, 18, [
      { x: 120, y: 86, align: 'left' }, // 与预留重叠
      { x: 40, y: 50, align: 'left' }, // 无重叠
    ])
    assert.equal(p.crowded, false)
    assert.ok(p.x >= M.CHART_PAD.left && p.x + p.w <= 318 - M.CHART_PAD.right)
    assert.ok(p.y >= M.CHART_PAD.top + 2 && p.y + p.h <= 195 - M.CHART_PAD.bottom - 2)
    assert.equal(placer.overlapArea(p), p.w * p.h)
  })

  it('E09 全部候选均冲突时如实标记 crowded，不隐藏标签', () => {
    const placer = new L.LabelPlacer(318, 195)
    placer.reserve({ x: M.CHART_PAD.left, y: M.CHART_PAD.top, w: 260, h: 130 })
    const p = placer.place(60, 18, [{ x: 100, y: 80, align: 'left' }])
    assert.equal(p.crowded, true)
    assert.ok(p.w > 0 && p.h > 0)
  })

  it('E10 窄屏文案简化但保留临界 / 初始 / 编号 / 反向 / 加速度相同等关键含义', () => {
    assert.equal(L.compactEventTag('#1 临界接触', 4, true), '临界接触 4.00s')
    assert.equal(L.compactEventTag('初始重合', 0, true), '初始重合 0.00s')
    assert.equal(L.compactEventTag('#2 相遇', 6.125, true), '#2 6.13s')
    assert.ok(L.compactEventTag('#1 相遇', 3.33, false).includes('相遇'))
    assert.ok(L.compactCoincidenceVelocityTag(1, 3.33, false, 8, 12).includes('A 8.0'))
    assert.ok(!L.compactCoincidenceVelocityTag(1, 3.33, true, 8, 12).includes('A 8.0'))
    assert.equal(L.compactSameAccelTag(true), 'aA = aB')
    assert.ok(L.compactSameAccelTag(false).includes('实线 / 虚线'))
    assert.equal(L.compactAlwaysCoincidentTag(true), '持续重合')
    assert.equal(L.VELOCITY_EQUAL_TAG, '速度相等 ≠ 位置相遇')
  })

  it('E11 四种视口画布宽度下标签坐标有限且不越界', () => {
    const p = { carA: { x0: 0, v0: 10, a: 0 }, carB: { x0: 18, v0: 2, a: 2 }, duration: 8 }
    const { data } = dataOf(p)
    for (const [width, height] of [[318, 195], [308, 220], [670, 220], [373, 220]]) {
      for (const kind of ['x', 'v', 'a']) {
        const rec = drawOne(data, 2.5, kind, width, height)
        for (const item of rec.texts) {
          assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y))
          assert.ok(item.x >= 0 && item.x <= width)
          assert.ok(item.y >= 0 && item.y <= height)
          // 辅助标签（pill）必须位于绘图区内；标题与轴标题在绘图区外侧单独允许
          const isPill =
            item.text !== 'A 车' &&
            item.text !== 'B 车' &&
            /^(A |B |#\d|临界|初始|重合|持续|aA =|速度相等|速度|位置)/.test(item.text)
          if (isPill) {
            assert.ok(item.x >= M.CHART_PAD.left - 1, `${kind}@${width} pill x=${item.x} text=${item.text}`)
            assert.ok(item.y >= M.CHART_PAD.top + 1, `${kind}@${width} pill y=${item.y} text=${item.text}`)
            assert.ok(item.y <= height - M.CHART_PAD.bottom, `${kind}@${width} pill y=${item.y} text=${item.text}`)
          }
        }
        for (const [x, y, r] of rec.arcs) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r))
        }
      }
    }
  })

  it('E12 临界接触 / 两个事件 / 持续重合 / 负速度 / 相同加速度标记不回退', () => {
    // 临界接触
    const crit = { carA: { x0: 0, v0: 8, a: -2 }, carB: { x0: 16, v0: 0, a: 0 }, duration: 8 }
    const cData = dataOf(crit).data
    assert.equal(cData.coincidenceMarkers.length, 1)
    assert.equal(cData.coincidenceMarkers[0].tangent, true)
    assert.ok(allText(drawOne(cData, 4, 'x', 318, 195)).includes('临界接触'))

    // 两个有效事件
    const two = { carA: { x0: 0, v0: 8, a: -2 }, carB: { x0: 12, v0: 0, a: 0 }, duration: 8 }
    const tData = dataOf(two).data
    assert.equal(tData.coincidenceMarkers.length, 2)
    const tText = allText(drawOne(tData, tData.coincidenceMarkers[0].t, 'x', 318, 195))
    assert.ok(tText.includes('#1') && tText.includes('#2'))
    assert.ok(allText(drawOne(tData, 1, 'v', 318, 195)).includes('速度相等 ≠ 位置相遇'))

    // 持续重合
    const cont = { carA: { x0: 5, v0: 3, a: 1 }, carB: { x0: 5, v0: 3, a: 1 }, duration: 6 }
    const coData = dataOf(cont).data
    assert.equal(coData.result.alwaysCoincident, true)
    assert.equal(coData.coincidenceMarkers.length, 0)
    assert.ok(allText(drawOne(coData, 2, 'x', 318, 195)).includes('持续重合'))
    assert.ok(allText(drawOne(coData, 2, 'a', 318, 195)).includes('aA = aB'))

    // 负速度与反向
    const rev = { carA: { x0: 0, v0: 8, a: -4 }, carB: { x0: 30, v0: -2, a: 0 }, duration: 6 }
    const rData = dataOf(rev).data
    assert.ok(rData.turningPoints.length >= 1)
    const vText = allText(drawOne(rData, 3, 'v', 318, 195))
    assert.ok(vText.includes('反向'))
    assert.ok(allText(drawOne(rData, 3, 'a', 318, 195)).includes('A -4.00'))
  })

  it('E13 标签优化不改变真实事件与追踪点坐标映射', () => {
    const p = { carA: { x0: 0, v0: 10, a: 0 }, carB: { x0: 14, v0: 3, a: 0 }, duration: 5 }
    const { result, data } = dataOf(p)
    const width = 318
    const height = 195
    const t = 1.4
    const rec = drawOne(data, t, 'x', width, height)
    const ex = M.chartTimeToX(result.events[0].t, p.duration, width)
    const ey = M.chartValueToY(result.events[0].x, data.ranges.x, height)
    const hasEventDot = rec.arcs.some(([x, y, r]) => Math.abs(x - ex) < 1e-6 && Math.abs(y - ey) < 1e-6 && Math.abs(r - 5.5) < 1e-6)
    assert.ok(hasEventDot, 'x-t 真实交点圆点坐标发生偏移')
    const st = P.stateAt(p, t)
    const curX = M.chartTimeToX(t, p.duration, width)
    const yA = M.chartValueToY(st.carA.x, data.ranges.x, height)
    const yB = M.chartValueToY(st.carB.x, data.ranges.x, height)
    assert.ok(rec.arcs.some(([x, y]) => Math.abs(x - curX) < 1e-6 && Math.abs(y - yA) < 1e-6))
    assert.ok(rec.arcs.some(([x, y]) => Math.abs(x - curX) < 1e-6 && Math.abs(y - yB) < 1e-6))
    assert.ok(rec.texts.some((i) => i.text === `A ${st.carA.x.toFixed(2)}`))
    assert.ok(rec.texts.some((i) => i.text === `B ${st.carB.x.toFixed(2)}`))
  })

  it('E14 六个预设与 t=0 / t=T 边界事件绘制完整', () => {
    for (const scene of S.DUAL_CAR_SCENES) {
      const p = S.cloneParams(scene.params)
      const { data } = dataOf(p)
      for (const kind of ['x', 'v', 'a']) {
        const rec = drawOne(data, p.duration, kind, 318, 195)
        assert.ok(rec.lines.length > 100, `${scene.id} ${kind} 曲线缺失`)
      }
    }
    const boundary = { carA: { x0: 0, v0: 4, a: 0 }, carB: { x0: 0, v0: 1, a: 0 }, duration: 6 }
    const { result, data } = dataOf(boundary)
    assert.equal(result.events[0].t, 0)
    assert.ok(allText(drawOne(data, 0, 'x', 318, 195)).includes('初始重合'))
    const endHit = { carA: { x0: 0, v0: 4, a: 0 }, carB: { x0: 12, v0: 2, a: 0 }, duration: 6 }
    const eData = dataOf(endHit)
    assert.equal(eData.result.events[0].t, 6)
    assert.ok(allText(drawOne(eData.data, 6, 'x', 318, 195)).includes('6.00s'))
  })

  it('E15 标签优化未改变既有物理核心与仿真时钟行为', () => {
    const p = S.cloneParams(S.DEFAULT_DUAL_SCENE.params)
    const sim = SIM.createSim(p)
    assert.equal(sim.t, 0)
    SIM.setPlaying(sim, true)
    SIM.advance(sim, 0)
    for (let i = 1; i <= 10; i++) SIM.advance(sim, i * 100)
    close(sim.t, 1, 1e-9, '1× 播放 1 秒')
    SIM.stepBy(sim, 0.1)
    close(sim.t, 1.1, 1e-9, '单步')
    SIM.seek(sim, 2.4)
    const r = P.solveCoincidences(p)
    assert.equal(r.events.length, 1)
    close(r.events[0].t, 2.4, 1e-9, '匀速追及事件时刻')
    close(P.stateAt(p, 2.4).gap, 0, 1e-7, '匀速追及间距')
  })
})
