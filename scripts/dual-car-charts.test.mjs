/**
 * 双车追及与相遇 —— 阶段 D 三张物理图像联动专项测试（零新增依赖）
 *
 * 通过 Vite SSR 加载 chartModel.ts / charts.ts / physics.ts / prototypeData.ts，
 * 验证真实采样数据、坐标映射、精确追踪点、事件标记、边界保护与实际绘制输出。
 * 用法：node --test scripts/dual-car-charts.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let P // physics.ts
let M // draw/chartModel.ts
let C // draw/charts.ts
let D // prototypeData.ts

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
  D = await server.ssrLoadModule(`${BASE}/prototypeData.ts`)
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-6, label = '') =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}（容差 ${eps}）`,
  )

const params = (carA, carB, duration = 6) => ({
  carA: { x0: 0, v0: 0, a: 0, ...carA },
  carB: { x0: 10, v0: 0, a: 0, ...carB },
  duration,
})

const dataOf = (p, samples = 240) => {
  const result = P.solveCoincidences(p)
  return { result, data: M.buildChartData(p, result, samples) }
}

function createMockCtx() {
  const rec = {
    texts: [],
    moves: [],
    lines: [],
    arcs: [],
    dashes: [],
    strokes: 0,
    fills: 0,
  }
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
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
    stroke() { rec.strokes++ },
    fill() { rec.fills++ },
    setLineDash(d) { rec.dashes.push([...d]) },
    measureText(t) { return { width: String(t).length * 6.2 } },
    fillText(text, x, y) { rec.texts.push({ text: String(text), x, y }) },
  }
  return { ctx, rec }
}

const drawAll = (data, t, width = 360, height = 220) => {
  const state = P.stateAt(data.params, t)
  const out = {}
  for (const kind of ['x', 'v', 'a']) {
    const mock = createMockCtx()
    C.drawDualChart(mock.ctx, width, height, data, state, kind)
    for (const [x, y] of [...mock.rec.moves, ...mock.rec.lines]) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `${kind} 出现非有限路径坐标`)
    }
    for (const [x, y, r] of mock.rec.arcs) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r), `${kind} 出现非有限圆弧`)
    }
    for (const item of mock.rec.texts) {
      assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y), `${kind} 出现非有限文字坐标`)
    }
    out[kind] = mock
  }
  return out
}

const allText = (mock) => mock.rec.texts.map((i) => i.text).join(' | ')

describe('三图共享真实双车数据与统一坐标', () => {
  it('D01 三图曲线与纵轴范围来自真实 sampleDualSeries / solveCoincidences', () => {
    const p = params({ x0: 0, v0: 8, a: 0 }, { x0: 12, v0: 3, a: 0 }, 5)
    const { data } = dataOf(p, 120)
    const series = P.sampleDualSeries(p, 120)
    assert.deepEqual(data.series, series)
    assert.equal(data.coincidenceMarkers.length, 1)
    close(data.coincidenceMarkers[0].t, 2.4, 1e-9, '事件时间')
    for (const kind of ['x', 'v', 'a']) {
      const vals = M.chartSeriesValues(data, kind)
      assert.equal(vals.a.length, 121)
      assert.equal(vals.b.length, 121)
      const r = M.chartRangeFor(data, kind)
      assert.ok(Number.isFinite(r.min) && Number.isFinite(r.max) && r.max > r.min)
    }
  })

  it('D02 当前追踪点与 stateAt 精确结果一致（非最近采样点）', () => {
    const p = params({ x0: 0, v0: 2, a: 1.5 }, { x0: 10, v0: 4, a: 0 }, 6)
    const { data } = dataOf(p)
    const t = 1.37 // 非 240 采样网格点（网格步长 0.025）
    const state = P.stateAt(p, t)
    for (const kind of ['x', 'v', 'a']) {
      const cur = M.chartCurrentValues(state, kind)
      const expected =
        kind === 'x'
          ? { a: state.carA.x, b: state.carB.x }
          : kind === 'v'
            ? { a: state.carA.v, b: state.carB.v }
            : { a: state.carA.a, b: state.carB.a }
      assert.deepEqual(cur, expected)
    }
    const mock = drawAll(data, t).x
    assert.ok(allText(mock).includes(`A ${state.carA.x.toFixed(2)}`))
    assert.ok(allText(mock).includes(`B ${state.carB.x.toFixed(2)}`))
  })

  it('D03 三图横轴时间范围一致，均为 0 ~ T', () => {
    const p = params({ v0: 3 }, { v0: -2 }, 7)
    const { data } = dataOf(p)
    const width = 340
    for (const kind of ['x', 'v', 'a']) {
      close(M.chartTimeToX(0, data.duration, width), M.CHART_PAD.left, 1e-9, `${kind} t=0`)
      close(
        M.chartTimeToX(data.duration, data.duration, width),
        width - M.CHART_PAD.right,
        1e-9,
        `${kind} t=T`,
      )
    }
  })

  it('D04 参数变化后曲线、范围与事件同步更新', () => {
    const p1 = params({ v0: 8 }, { x0: 12, v0: 3 }, 5)
    const p2 = params({ v0: 2, a: 1.5 }, { x0: 10, v0: 4 }, 6)
    const d1 = dataOf(p1).data
    const d2 = dataOf(p2).data
    assert.notDeepEqual(d1.series.xA, d2.series.xA)
    assert.notEqual(d1.duration, d2.duration)
    assert.notEqual(d1.ranges.v.max, d2.ranges.v.max)
    assert.notEqual(d1.coincidenceMarkers[0].t, d2.coincidenceMarkers[0].t)
  })

  it('D05 时间变化后三图追踪点与追踪线同步更新', () => {
    const p = params({ v0: 6, a: -0.5 }, { x0: 14, v0: 2 }, 6)
    const { data } = dataOf(p)
    const m0 = drawAll(data, 0)
    const m3 = drawAll(data, 3)
    const s0 = P.stateAt(p, 0)
    const s3 = P.stateAt(p, 3)
    assert.ok(allText(m0.x).includes(`A ${s0.carA.x.toFixed(2)}`))
    assert.ok(allText(m3.x).includes(`A ${s3.carA.x.toFixed(2)}`))
    assert.notEqual(s0.carA.x, s3.carA.x)
    close(
      M.chartTimeToX(3, 6, 360) - M.chartTimeToX(0, 6, 360),
      (360 - M.CHART_PAD.left - M.CHART_PAD.right) / 2,
      1e-9,
    )
  })
})

describe('x-t 真实事件标记', () => {
  it('D06 匀速追及真实交点与事件求解、stateAt 完全一致', () => {
    const p = params({ v0: 8 }, { x0: 12, v0: 3 }, 5)
    const { data } = dataOf(p)
    assert.equal(data.coincidenceMarkers.length, 1)
    const ev = data.coincidenceMarkers[0]
    const st = P.stateAt(p, ev.t)
    close(ev.x, st.carA.x, 1e-7)
    close(ev.x, st.carB.x, 1e-7)
    const ex = M.chartTimeToX(ev.t, data.duration, 360)
    const ey = M.chartValueToY(ev.x, data.ranges.x, 220)
    const mock = drawAll(data, 0).x
    assert.ok(mock.rec.arcs.some(([x, y]) => Math.abs(x - ex) < 1e-6 && Math.abs(y - ey) < 1e-6))
    assert.ok(allText(mock).includes('相遇 t=2.40s'))
  })

  it('D07 临界相切标记「临界接触」且不误标为穿越', () => {
    const p = params({ v0: 12, a: -2 }, { x0: 16, v0: 4 }, 8)
    const { result, data } = dataOf(p)
    assert.equal(result.events.length, 1)
    assert.equal(result.events[0].tangent, true)
    assert.equal(data.coincidenceMarkers.length, 1)
    assert.ok(data.coincidenceMarkers[0].label.includes('临界接触'))
    assert.ok(!data.coincidenceMarkers[0].label.includes('穿越'))
    assert.ok(allText(drawAll(data, 4).x).includes('临界接触'))
  })

  it('D08 两个有效事件分别标记且编号不同，真实坐标不偏移', () => {
    const p = params({ x0: 0, v0: 0, a: 4 }, { x0: -3, v0: 10, a: 0 }, 6)
    const { result, data } = dataOf(p)
    assert.equal(result.events.length, 2)
    assert.equal(data.coincidenceMarkers.length, 2)
    const [e1, e2] = data.coincidenceMarkers
    assert.ok(e1.t < e2.t)
    assert.equal(e1.index, 1)
    assert.equal(e2.index, 2)
    const txt = allText(drawAll(data, 0).x)
    assert.ok(txt.includes(`#1 相遇 t=${e1.t.toFixed(2)}s`))
    assert.ok(txt.includes(`#2 相遇 t=${e2.t.toFixed(2)}s`))
    const ex1 = M.chartTimeToX(e1.t, 6, 360)
    const ex2 = M.chartTimeToX(e2.t, 6, 360)
    assert.ok(ex1 < ex2)
  })

  it('D09 无有效事件时不绘制虚假交点', () => {
    const p = params({ v0: 3 }, { x0: 12, v0: 4 }, 6)
    const { result, data } = dataOf(p)
    assert.equal(result.events.length, 0)
    assert.equal(data.coincidenceMarkers.length, 0)
    const txt = allText(drawAll(data, 2).x)
    assert.ok(!txt.includes('相遇'))
    assert.ok(!txt.includes('临界接触'))
  })

  it('D10 初始重合在 t=0 正确标记，不重复生成事件', () => {
    const p = params({ x0: 5, v0: 2 }, { x0: 5, v0: 6 }, 5)
    const { result, data } = dataOf(p)
    assert.equal(result.events.length, 1)
    assert.equal(result.events[0].kind, 'initial')
    assert.equal(data.coincidenceMarkers.length, 1)
    close(data.coincidenceMarkers[0].t, 0, 1e-9)
    assert.ok(allText(drawAll(data, 0).x).includes('初始重合'))
  })

  it('D11 持续重合显示持续状态，不生成无限离散事件', () => {
    const p = params({ x0: 5, v0: 2, a: 1 }, { x0: 5, v0: 2, a: 1 }, 5)
    const { result, data } = dataOf(p)
    assert.equal(result.alwaysCoincident, true)
    assert.equal(data.coincidenceMarkers.length, 0)
    assert.equal(data.curvesOverlapX, true)
    const { x, v, a } = drawAll(data, 1.5)
    assert.ok(allText(x).includes('两车持续重合'))
    assert.ok(!allText(x).includes('相遇'))
    assert.ok(allText(v).includes('速度相等 ≠ 位置相遇'))
    assert.ok(allText(a).includes('aA = aB'))
  })

  it('D18 位于 t=0 与 t=T 的边界事件不遗漏，时段外事件不入图', () => {
    const atEnd = params({ x0: 2, v0: 2 }, { x0: 8, v0: 2 }, 3) // 恒距无事件
    assert.equal(dataOf(atEnd).data.coincidenceMarkers.length, 0)

    const endEvent = params({ x0: 0, v0: 5 }, { x0: 15, v0: 2 }, 5) // t=5 到达终点
    const dEnd = dataOf(endEvent).data
    assert.equal(dEnd.coincidenceMarkers.length, 1)
    close(dEnd.coincidenceMarkers[0].t, 5, 1e-9)
    close(
      M.chartTimeToX(dEnd.coincidenceMarkers[0].t, 5, 360),
      360 - M.CHART_PAD.right,
      1e-9,
    )

    const outside = params({ x0: 0, v0: 5 }, { x0: 30, v0: 2 }, 5) // 根 t=10 > T
    assert.equal(dataOf(outside).data.coincidenceMarkers.length, 0)
  })
})

describe('负量、速度反向与加速度重合', () => {
  it('D12 负位置正确显示且零线在可视范围内', () => {
    const p = params({ x0: -10, v0: -2, a: -0.5 }, { x0: -3, v0: 1, a: 0 }, 5)
    const { data } = dataOf(p)
    const r = data.ranges.x
    assert.ok(r.min < -10)
    assert.ok(r.min < 0 && r.max > 0)
    const zeroY = M.chartValueToY(0, r, 220)
    assert.ok(zeroY > M.CHART_PAD.top && zeroY < 220 - M.CHART_PAD.bottom)
    assert.ok(data.series.xA.every((x) => x <= -10))
  })

  it('D13 负速度正确显示', () => {
    const p = params({ v0: 5 }, { x0: 30, v0: -4 }, 5)
    const { data } = dataOf(p)
    assert.ok(data.ranges.v.min < 0)
    assert.ok(data.series.vB.every((v) => v < 0))
    const zeroY = M.chartValueToY(0, data.ranges.v, 220)
    assert.ok(zeroY > M.CHART_PAD.top && zeroY < 220 - M.CHART_PAD.bottom)
  })

  it('D14 速度过零并反向正确标记；端点为零与无反向不误标', () => {
    const reverse = params({ v0: 6, a: -2 }, { x0: 20, v0: 1, a: 0 }, 6) // A 在 t=3 反向
    const dr = dataOf(reverse).data
    assert.equal(dr.turningPoints.length, 1)
    assert.equal(dr.turningPoints[0].car, 'A')
    close(dr.turningPoints[0].t, 3, 1e-9)
    assert.ok(allText(drawAll(dr, 3).v).includes('A 反向 3.00s'))

    const endpointZero = params({ v0: 4, a: -1 }, { x0: 10, v0: 2, a: 0 }, 4) // vA(T)=0
    assert.equal(dataOf(endpointZero).data.turningPoints.length, 0)

    const noReverse = params({ v0: 0, a: 0 }, { x0: 10, v0: 0, a: 0 }, 5)
    assert.equal(dataOf(noReverse).data.turningPoints.length, 0)
  })

  it('D15 两车加速度相等时以实线/虚线区分，数值不偏移', () => {
    const p = params({ v0: 2, a: -1.5 }, { x0: 18, v0: -3, a: -1.5 }, 5)
    const { data } = dataOf(p)
    assert.equal(data.sameAccel, true)
    assert.deepEqual(data.series.aA, data.series.aB)
    const mock = drawAll(data, 1).a
    assert.ok(mock.rec.dashes.some((d) => d.length === 2 && d[0] === 7 && d[1] === 5))
    assert.ok(allText(mock).includes('aA = aB'))
  })

  it('D16 两车加速度全为零时纵轴稳定且曲线可读', () => {
    const p = params({ v0: 6 }, { x0: 12, v0: 3 }, 5)
    const { data } = dataOf(p)
    const r = data.ranges.a
    assert.ok(Number.isFinite(r.min) && Number.isFinite(r.max))
    assert.ok(r.max - r.min >= M.MIN_AXIS_SPAN)
    assert.ok(r.min < 0 && r.max > 0)
    const mock = drawAll(data, 2).a
    assert.ok(mock.rec.strokes > 0)
    assert.ok(allText(mock).includes('aA = aB'))
  })

  it('D17 极小或零跨度坐标范围具备保护，无 NaN / Infinity', () => {
    const r0 = M.computeYRange([0, 0, 0, 0])
    assert.ok(r0.max - r0.min >= M.MIN_AXIS_SPAN)
    assert.ok(Number.isFinite(M.chartValueToY(0, r0, 220)))
    const rEmpty = M.computeYRange([])
    assert.ok(Number.isFinite(rEmpty.min) && Number.isFinite(rEmpty.max))
    const rTiny = M.computeYRange([1e-12, -1e-12])
    assert.ok(rTiny.max - rTiny.min >= M.MIN_AXIS_SPAN)
    const rDegenerate = { min: 5, max: 5 }
    assert.ok(Number.isFinite(M.chartValueToY(5, rDegenerate, 220)))
    assert.ok(Number.isFinite(M.chartValueToY(5, { min: NaN, max: NaN }, 220)))
  })
})

describe('速度相等与位置重合区分 / 静态示例清理', () => {
  it('K 两车速度相等但位置不同：v-t 标明速度相等 ≠ 位置相遇，x-t 无交点', () => {
    const p = params({ x0: 0, v0: 0, a: 2 }, { x0: 12, v0: -4, a: 2 }, 5)
    // 相对速度恒为 4 m/s（不相等）；改用同加速度同初速度但初始分离
    const pEqual = params({ x0: 0, v0: 3, a: 1 }, { x0: 12, v0: 3, a: 1 }, 5)
    const { result, data } = dataOf(pEqual)
    assert.equal(result.events.length, 0)
    assert.equal(data.velocityAlwaysEqual, true)
    assert.equal(data.coincidenceMarkers.length, 0)
    const { x, v } = drawAll(data, 2)
    assert.ok(!allText(x).includes('相遇'))
    assert.ok(allText(v).includes('速度相等 ≠ 位置相遇'))
    void p
  })

  it('D19 绘制输出与原型数据不再包含静态示例帧或阶段 D 待接入提示', async () => {
    assert.deepEqual(Object.keys(D).sort(), ['CAR_COLORS'])
    const p = params({ v0: 8 }, { x0: 12, v0: 3 }, 5)
    const { data } = dataOf(p)
    const rendered = Object.values(drawAll(data, 1)).map(allText).join(' | ')
    for (const forbidden of ['阶段 D 待接入', '静态示例', '示例交点', '示例临界']) {
      assert.ok(!rendered.includes(forbidden), `绘制文本仍含 ${forbidden}`)
    }
    const fs = await import('node:fs/promises')
    const chartsSrc = await fs.readFile('src/modules/kinematics/dual-car-chase/draw/charts.ts', 'utf8')
    for (const forbidden of ['阶段 D 待接入', '静态示例', 'previewFrameAt', 'PROTOTYPE_']) {
      assert.ok(!chartsSrc.includes(forbidden), `charts.ts 仍依赖 ${forbidden}`)
    }
  })
})
