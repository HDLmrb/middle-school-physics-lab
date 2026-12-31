/**
 * 阶段 2C：force2d 绘图原语与纯数值标签布局专项测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/force2d-stage2c.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let P
let L
let S

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  P = await server.ssrLoadModule('/src/core/force2d/primitives.ts')
  L = await server.ssrLoadModule('/src/core/force2d/labels.ts')
  S = await server.ssrLoadModule('/src/core/force2d/surface.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= eps, `期望 ${expected}，实际 ${actual}`)
const closeVec = (actual, expected, eps = 1e-9) => {
  close(actual.x, expected.x, eps)
  close(actual.y, expected.y, eps)
}
const allFinite = (...values) => values.every(Number.isFinite)

function makeCtx(initial = {}) {
  const state = {
    strokeStyle: initial.strokeStyle ?? '#123456',
    fillStyle: initial.fillStyle ?? '#654321',
    lineWidth: initial.lineWidth ?? 7,
    lineCap: initial.lineCap ?? 'butt',
    lineJoin: initial.lineJoin ?? 'miter',
    globalAlpha: initial.globalAlpha ?? 0.8,
    font: initial.font ?? 'italic 9px serif',
    textAlign: initial.textAlign ?? 'center',
    textBaseline: initial.textBaseline ?? 'alphabetic',
  }
  let dash = initial.dash ? [...initial.dash] : [1, 2]
  const stack = []
  const ops = []
  const snapshot = () => ({ ...state, dash: [...dash] })
  const initialState = snapshot()
  const ctx = {
    setTransform(...args) { ops.push({ op: 'setTransform', args }) },
    clearRect(...args) { ops.push({ op: 'clearRect', args }) },
    scale(...args) { ops.push({ op: 'scale', args }) },
    translate(...args) { ops.push({ op: 'translate', args }) },
    rotate(...args) { ops.push({ op: 'rotate', args }) },
    setLineDash(values) { dash = [...values]; ops.push({ op: 'setLineDash', args: [[...values]] }) },
    getLineDash() { return [...dash] },
    save() { stack.push(snapshot()); ops.push({ op: 'save' }) },
    restore() {
      const prev = stack.pop()
      if (prev) {
        Object.assign(state, {
          strokeStyle: prev.strokeStyle, fillStyle: prev.fillStyle, lineWidth: prev.lineWidth,
          lineCap: prev.lineCap, lineJoin: prev.lineJoin, globalAlpha: prev.globalAlpha,
          font: prev.font, textAlign: prev.textAlign, textBaseline: prev.textBaseline,
        })
        dash = [...prev.dash]
      }
      ops.push({ op: 'restore' })
    },
    beginPath() { ops.push({ op: 'beginPath' }) },
    moveTo(x, y) { ops.push({ op: 'moveTo', args: [x, y] }) },
    lineTo(x, y) { ops.push({ op: 'lineTo', args: [x, y] }) },
    arc(...args) { ops.push({ op: 'arc', args }) },
    closePath() { ops.push({ op: 'closePath' }) },
    stroke() { ops.push({ op: 'stroke', style: snapshot() }) },
    fill() { ops.push({ op: 'fill', style: snapshot() }) },
    fillText(text, x, y) { ops.push({ op: 'fillText', args: [text, x, y], style: snapshot() }) },
  }
  for (const key of Object.keys(state)) {
    Object.defineProperty(ctx, key, {
      get: () => state[key],
      set: (v) => { state[key] = v; ops.push({ op: 'set:' + key, value: v }) },
    })
  }
  return { ctx, ops, initial: () => ({ ...initialState, dash: [...initialState.dash] }), snapshot, stackDepth: () => stack.length }
}

const transformOps = (ops) => ops.filter((o) => ['setTransform', 'scale', 'translate', 'rotate'].includes(o.op))
const pathOps = (ops) => {
  const start = ops.map((o, i) => (o.op === 'beginPath' ? i : -1)).filter((i) => i >= 0).pop() ?? 0
  return ops.slice(start).filter((o) => ['moveTo', 'lineTo', 'arc', 'closePath'].includes(o.op))
}
/** 取第 occurrence 次 drawOp 所属路径（从最近一次 beginPath 到该绘制调用） */
const pathFor = (ops, drawOp, occurrence = 0) => {
  const indices = ops.map((o, i) => (o.op === drawOp ? i : -1)).filter((i) => i >= 0)
  const idx = indices[occurrence]
  assert.notEqual(idx, undefined, `未找到第 ${occurrence} 次 ${drawOp}`)
  let begin = idx
  while (begin > 0 && ops[begin].op !== 'beginPath') begin -= 1
  return ops.slice(begin, idx + 1).filter((o) => ['moveTo', 'lineTo', 'arc', 'closePath'].includes(o.op))
}
const surfaceOf = (overrides = {}) => ({
  width: 400, height: 300, dpr: 2, deviceWidth: 800, deviceHeight: 600, ...overrides,
})
const intersectionArea = (a, b) => {
  const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return ox > 0 && oy > 0 ? ox * oy : 0
}
const totalOverlap = (rect, rects) => rects.reduce((sum, r) => sum + intersectionArea(rect, r), 0)

describe('A. primitives（通用 Canvas 2D 绘图原语）', () => {
  it('A01 普通线段起点与终点正确，且不修改 Canvas 变换', () => {
    const { ctx, ops, initial, snapshot } = makeCtx()
    P.drawLine(ctx, { x: 12, y: 34 }, { x: 90, y: 56 }, { color: '#abcdef', lineWidth: 3 })
    const path = pathOps(ops)
    assert.deepEqual(path.map((o) => [o.op, ...o.args]), [['moveTo', 12, 34], ['lineTo', 90, 56]])
    assert.equal(ops.filter((o) => o.op === 'stroke').length, 1)
    assert.equal(ops.find((o) => o.op === 'stroke').style.strokeStyle, '#abcdef')
    assert.equal(ops.find((o) => o.op === 'stroke').style.lineWidth, 3)
    assert.deepEqual(transformOps(ops), [])
    assert.deepEqual(snapshot(), initial())
  })

  it('A02 虚线参数正确（默认与自定义）', () => {
    const a = makeCtx()
    P.drawDashedLine(a.ctx, { x: 0, y: 0 }, { x: 100, y: 0 })
    assert.deepEqual(a.ops.find((o) => o.op === 'stroke').style.dash, [6, 5])
    assert.deepEqual(pathOps(a.ops).map((o) => o.op), ['moveTo', 'lineTo'])

    const b = makeCtx()
    P.drawDashedLine(b.ctx, { x: 0, y: 0 }, { x: 100, y: 0 }, { dash: [3, 2, 1, 2] })
    assert.deepEqual(b.ops.find((o) => o.op === 'stroke').style.dash, [3, 2, 1, 2])
    assert.deepEqual(b.snapshot(), b.initial())

    const c = makeCtx()
    P.drawLine(c.ctx, { x: 0, y: 0 }, { x: 10, y: 0 })
    assert.deepEqual(c.ops.find((o) => o.op === 'stroke').style.dash, [])
  })

  it('A03 水平向右箭头方向、箭尖与箭头翼几何正确', () => {
    const { ctx, ops, snapshot, initial } = makeCtx()
    P.drawArrow(ctx, { x: 10, y: 50 }, { x: 110, y: 50 }, { head: 10 })
    const shaft = pathFor(ops, 'stroke', 0)
    assert.deepEqual(shaft.map((o) => [o.op, ...o.args]), [['moveTo', 10, 50], ['lineTo', 100, 50]])
    const headPath = pathFor(ops, 'fill', 0)
    assert.deepEqual(headPath.map((o) => o.op), ['moveTo', 'lineTo', 'lineTo', 'closePath'])
    closeVec({ x: headPath[0].args[0], y: headPath[0].args[1] }, { x: 110, y: 50 })
    closeVec({ x: headPath[1].args[0], y: headPath[1].args[1] }, { x: 100, y: 54.5 })
    closeVec({ x: headPath[2].args[0], y: headPath[2].args[1] }, { x: 100, y: 45.5 })
    assert.deepEqual(transformOps(ops), [])
    assert.deepEqual(snapshot(), initial())
  })

  it('A04 水平向左、垂直上下与斜向箭头方向正确', () => {
    const cases = [
      { from: { x: 110, y: 50 }, to: { x: 10, y: 50 }, ux: -1, uy: 0 },
      { from: { x: 50, y: 110 }, to: { x: 50, y: 10 }, ux: 0, uy: -1 },
      { from: { x: 50, y: 10 }, to: { x: 50, y: 110 }, ux: 0, uy: 1 },
      { from: { x: 0, y: 0 }, to: { x: 100, y: 100 }, ux: Math.SQRT1_2, uy: Math.SQRT1_2 },
    ]
    for (const { from, to, ux, uy } of cases) {
      const { ctx, ops, snapshot, initial } = makeCtx()
      P.drawArrow(ctx, from, to, { head: 10 })
      const shaft = pathFor(ops, 'stroke', 0)
      const head = pathFor(ops, 'fill', 0)
      const len = Math.hypot(to.x - from.x, to.y - from.y)
      closeVec({ x: shaft[1].args[0], y: shaft[1].args[1] }, { x: to.x - ux * 10, y: to.y - uy * 10 })
      closeVec({ x: head[0].args[0], y: head[0].args[1] }, to)
      // 两翼关于主轴对称，且位于箭尖后方
      const w1 = { x: head[1].args[0], y: head[1].args[1] }
      const w2 = { x: head[2].args[0], y: head[2].args[1] }
      close((w1.x + w2.x) / 2, to.x - ux * 10)
      close((w1.y + w2.y) / 2, to.y - uy * 10)
      close(Math.hypot(w1.x - w2.x, w1.y - w2.y), 10 * 0.9)
      assert.ok(allFinite(...shaft.flatMap((o) => o.args ?? []), ...head.flatMap((o) => o.args ?? []), len))
      assert.deepEqual(snapshot(), initial())
    }
  })

  it('A05 零长度线段与零长度箭头不产生 NaN/Infinity，也不绘制虚假箭头', () => {
    for (const p of [{ x: 20, y: 30 }, { x: NaN, y: 30 }, { x: Infinity, y: 0 }]) {
      const a = makeCtx()
      P.drawLine(a.ctx, p, p)
      const b = makeCtx()
      P.drawArrow(b.ctx, p, p)
      const c = makeCtx()
      P.drawArrow(c.ctx, { x: 0, y: 0 }, { x: Infinity, y: 0 })
      for (const { ops, snapshot, initial } of [a, b, c]) {
        assert.equal(ops.filter((o) => o.op === 'stroke' || o.op === 'fill').length, 0)
        assert.deepEqual(transformOps(ops), [])
        assert.deepEqual(snapshot(), initial())
        for (const o of ops) for (const arg of o.args ?? []) assert.ok(!Number.isNaN(arg))
      }
    }
  })

  it('A06 圆弧角度、半径与方向正确', () => {
    const cw = makeCtx()
    P.drawArc(cw.ctx, { x: 100, y: 100 }, 25, 0, Math.PI / 2, { color: '#112233', lineWidth: 1.5 })
    const arc1 = cw.ops.find((o) => o.op === 'arc')
    assert.deepEqual(arc1.args, [100, 100, 25, 0, Math.PI / 2, false])
    assert.equal(cw.ops.find((o) => o.op === 'stroke').style.strokeStyle, '#112233')

    const ccw = makeCtx()
    P.drawArc(ccw.ctx, { x: 100, y: 100 }, 25, 0, Math.PI / 2, { anticlockwise: true })
    assert.deepEqual(ccw.ops.find((o) => o.op === 'arc').args, [100, 100, 25, 0, Math.PI / 2, true])
    assert.deepEqual(ccw.snapshot(), ccw.initial())

    const bad = makeCtx()
    P.drawArc(bad.ctx, { x: 100, y: 100 }, -5, 0, 1)
    assert.equal(bad.ops.filter((o) => o.op === 'stroke').length, 0)
  })

  it('A07 角度弧最短扫掠方向、射线与非法输入处理', () => {
    const a = makeCtx()
    const g1 = P.drawAngleArc(a.ctx, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: -50 }, { radius: 30 })
    close(g1.startAngle, 0)
    close(g1.endAngle, -Math.PI / 2)
    assert.equal(g1.anticlockwise, true)
    assert.deepEqual(a.ops.find((o) => o.op === 'arc').args, [0, 0, 30, 0, -Math.PI / 2, true])

    const b = makeCtx()
    const g2 = P.drawAngleArc(b.ctx, { x: 0, y: 0 }, { x: -50, y: 0 }, { x: 0, y: -50 }, { radius: 30 })
    close(g2.startAngle, Math.PI)
    close(g2.endAngle, Math.PI * 1.5)
    assert.equal(g2.anticlockwise, false)

    const c = makeCtx()
    const g3 = P.drawAngleArc(c.ctx, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: -50 }, { radius: 30, rays: true })
    assert.ok(g3)
    assert.equal(c.ops.filter((o) => o.op === 'stroke').length, 3)
    assert.equal(P.drawAngleArc(c.ctx, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }), null)
    assert.deepEqual(c.snapshot(), c.initial())
  })

  it('A08 DPR=1、2、3 时清屏后 CSS px 绘制尺寸语义一致', () => {
    const signatures = []
    for (const dpr of [1, 2, 3]) {
      const { ctx, ops, snapshot } = makeCtx()
      const metrics = surfaceOf({ dpr, deviceWidth: 400 * dpr, deviceHeight: 300 * dpr })
      S.clearSurface(ctx, metrics)
      const transforms = transformOps(ops).map((o) => o.args)
      assert.deepEqual(transforms, [[1, 0, 0, 1, 0, 0], [dpr, 0, 0, dpr, 0, 0]])
      assert.deepEqual(ops.find((o) => o.op === 'clearRect').args, [0, 0, 400 * dpr, 300 * dpr])
      P.drawArrow(ctx, { x: 20, y: 40 }, { x: 120, y: 40 }, { head: 10, lineWidth: 3 })
      P.drawText(ctx, 'F', 30, 60, { font: '600 12px sans-serif' })
      assert.equal(transformOps(ops).length, 2) // 原语未再修改变换
      signatures.push(JSON.stringify(ops.filter((o) => ['moveTo', 'lineTo', 'arc', 'fillText', 'stroke', 'fill'].includes(o.op))))
      assert.deepEqual(snapshot().dash, [1, 2])
    }
    assert.equal(signatures[0], signatures[1])
    assert.equal(signatures[1], signatures[2])
  })

  it('A09 绘制后 strokeStyle/fillStyle/lineWidth/lineCap/lineJoin/globalAlpha/setLineDash 全量恢复', () => {
    const { ctx, ops, initial, snapshot, stackDepth } = makeCtx()
    P.drawArrow(ctx, { x: 0, y: 0 }, { x: 40, y: 0 }, {
      color: '#ff0000', lineWidth: 5, head: 8, dashed: true, alpha: 0.5, lineCap: 'square', lineJoin: 'bevel',
    })
    P.drawCircle(ctx, { x: 10, y: 10 }, 4, { fill: '#00ff00', stroke: '#0000ff', alpha: 0.3, lineWidth: 2 })
    P.drawText(ctx, 'abc', 5, 5, { color: '#123456', font: 'bold 14px sans-serif', align: 'right', baseline: 'top', alpha: 0.7 })
    assert.equal(stackDepth(), 0)
    assert.equal(ops.filter((o) => o.op === 'save').length, ops.filter((o) => o.op === 'restore').length)
    assert.deepEqual(snapshot(), initial())
    assert.deepEqual(transformOps(ops), [])
  })

  it('A10 非法颜色、线宽、坐标、尺寸、alpha、dash 不产生 NaN/Infinity', () => {
    const badColors = ['', '   ', null, 123, 'bad;color']
    for (const color of badColors) {
      const a = makeCtx()
      P.drawLine(a.ctx, { x: 0, y: 0 }, { x: 10, y: 10 }, { color })
      P.drawArrow(a.ctx, { x: 0, y: 0 }, { x: 10, y: 10 }, { color })
      P.drawText(a.ctx, 'x', 0, 0, { color })
      assert.equal(a.ops.filter((o) => o.op === 'stroke' || o.op === 'fill' || o.op === 'fillText').length, 0)
      assert.deepEqual(a.snapshot(), a.initial())
    }
    const undefinedColor = makeCtx()
    P.drawLine(undefinedColor.ctx, { x: 0, y: 0 }, { x: 10, y: 10 }, { color: undefined })
    assert.equal(undefinedColor.ops.find((o) => o.op === 'stroke').style.strokeStyle, P.DEFAULT_STROKE_COLOR)
    assert.deepEqual(undefinedColor.snapshot(), undefinedColor.initial())
    const b = makeCtx()
    P.drawLine(b.ctx, { x: 0, y: 0 }, { x: 10, y: 10 }, {
      lineWidth: NaN, alpha: 5, dash: [1, NaN], lineCap: undefined,
    })
    assert.equal(b.ops.find((o) => o.op === 'stroke').style.lineWidth, P.DEFAULT_LINE_WIDTH)
    assert.equal(b.ops.find((o) => o.op === 'stroke').style.globalAlpha, 1)
    assert.deepEqual(b.ops.find((o) => o.op === 'stroke').style.dash, [])

    const c = makeCtx()
    P.drawLine(c.ctx, { x: NaN, y: 0 }, { x: 10, y: 10 })
    P.drawArrow(c.ctx, { x: 0, y: 0 }, { x: 10, y: Infinity })
    P.drawCircle(c.ctx, { x: 0, y: 0 }, NaN, { fill: '#000' })
    P.drawHandle(c.ctx, { x: 0, y: 0 }, { radius: -1 })
    assert.equal(c.ops.filter((o) => o.op === 'stroke' || o.op === 'fill').length, 0)
    for (const o of c.ops) for (const arg of o.args ?? []) assert.ok(!Number.isNaN(arg))
    assert.deepEqual(c.snapshot(), c.initial())
  })

  it('A11 连续绘制不同样式不发生状态污染', () => {
    const { ctx, ops, initial, snapshot } = makeCtx()
    P.drawDashedLine(ctx, { x: 0, y: 0 }, { x: 50, y: 0 }, { color: '#111111', lineWidth: 3, dash: [4, 4] })
    P.drawArrow(ctx, { x: 0, y: 20 }, { x: 50, y: 20 }, { color: '#222222', lineWidth: 1, dashed: true })
    P.drawLine(ctx, { x: 0, y: 40 }, { x: 50, y: 40 })
    const strokes = ops.filter((o) => o.op === 'stroke')
    assert.equal(strokes.length, 3)
    assert.deepEqual(strokes[0].style.dash, [4, 4])
    assert.equal(strokes[0].style.lineWidth, 3)
    assert.deepEqual(strokes[1].style.dash, [6, 5])
    assert.equal(strokes[1].style.lineWidth, 1)
    assert.deepEqual(strokes[2].style.dash, [])
    assert.equal(strokes[2].style.lineWidth, P.DEFAULT_LINE_WIDTH)
    assert.deepEqual(snapshot(), initial())
  })

  it('A12 坐标轴、投影、手柄与文本基础几何正确', () => {
    const a = makeCtx()
    P.drawAxes(a.ctx, {
      left: 0, right: 200, top: 0, bottom: 100, origin: { x: 50, y: 60 }, arrowHead: 8,
    })
    const linePaths = a.ops.filter((o) => o.op === 'stroke').map((o) => pathOps(a.ops.slice(0, a.ops.indexOf(o) + 1)))
    assert.ok(linePaths.some((p) => p.some((n) => n.op === 'moveTo' && n.args[0] === 0 && n.args[1] === 60)))
    assert.ok(linePaths.some((p) => p.some((n) => n.op === 'lineTo' && n.args[0] === 200 && n.args[1] === 60)))
    assert.ok(linePaths.some((p) => p.some((n) => n.op === 'moveTo' && n.args[0] === 50 && n.args[1] === 100)))
    assert.ok(linePaths.some((p) => p.some((n) => n.op === 'lineTo' && n.args[0] === 50 && n.args[1] === 0)))
    assert.deepEqual(a.snapshot(), a.initial())

    const b = makeCtx()
    const foot = P.drawProjection(b.ctx, {
      point: { x: 30, y: 80 }, axisFrom: { x: 0, y: 0 }, axisTo: { x: 100, y: 0 },
    })
    closeVec(foot, { x: 30, y: 0 })
    const dashedPath = pathFor(b.ops, 'stroke', 0)
    assert.deepEqual(dashedPath.map((o) => [o.op, ...o.args]), [['moveTo', 30, 80], ['lineTo', 30, 0]])
    assert.equal(P.drawProjection(b.ctx, {
      point: { x: 10, y: 10 }, axisFrom: { x: 0, y: 0 }, axisTo: { x: 0, y: 0 },
    }), null)

    const c = makeCtx()
    P.drawHandle(c.ctx, { x: 15, y: 25 }, { radius: 6, fill: '#abcdef' })
    assert.deepEqual(c.ops.find((o) => o.op === 'arc').args, [15, 25, 6, 0, Math.PI * 2, false])
    assert.equal(c.ops.find((o) => o.op === 'fill').style.fillStyle, '#abcdef')

    const d = makeCtx()
    P.drawText(d.ctx, 'F₁', 8, 9, { color: '#010203', font: '600 12px sans-serif', align: 'left' })
    assert.deepEqual(d.ops.find((o) => o.op === 'fillText').args, ['F₁', 8, 9])
    assert.deepEqual(d.snapshot(), d.initial())
  })
})

describe('B. labels（纯数值标签布局与 F4）', () => {
  const spec = (id, overrides = {}) => ({
    id,
    text: id,
    anchor: { x: 200, y: 150 },
    size: { width: 40, height: 20 },
    ...overrides,
  })
  const layout = (items, overrides = {}) => L.layoutLabels({
    items, surface: surfaceOf(), margin: 4, ...overrides,
  })

  it('B01 单个标签正常放置', () => {
    const [p] = layout([spec('F1')])
    assert.equal(p.id, 'F1')
    assert.equal(p.width, 40)
    assert.equal(p.height, 20)
    assert.equal(p.crowded, false)
    assert.equal(p.candidateIndex, 0)
    assert.equal(p.adjusted, false)
    close(p.x, 200 + 6)
    close(p.y, 150 - 20 - 6)
  })

  it('B02 多标签无重叠场景', () => {
    const items = [spec('A', { anchor: { x: 40, y: 40 } }), spec('B', { anchor: { x: 300, y: 220 } })]
    const result = layout(items)
    assert.equal(result.length, 2)
    assert.equal(result.every((p) => !p.crowded), true)
    assert.equal(intersectionArea(result[0], result[1]), 0)
  })

  it('B03 多标签重叠时自动避让，实际矩形无重叠', () => {
    const result = layout([spec('a'), spec('b')])
    assert.deepEqual(result.map((p) => p.id), ['a', 'b'])
    assert.equal(result[0].candidateIndex, 0)
    assert.equal(result[1].candidateIndex, 1)
    assert.equal(result[1].adjusted, true)
    assert.equal(intersectionArea(result[0], result[1]), 0)
    assert.equal(result.every((p) => !p.crowded), true)
  })

  it('B04 不同优先级按降序占位', () => {
    const result = layout([
      spec('low', { priority: 0 }),
      spec('high', { priority: 10 }),
      spec('mid', { priority: 5 }),
    ])
    assert.deepEqual(result.map((p) => p.id), ['high', 'mid', 'low'])
    assert.equal(result[0].candidateIndex, 0)
    assert.equal(result[0].adjusted, false)
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        assert.equal(intersectionArea(result[i], result[j]), 0)
      }
    }
  })

  it('B05 候选位置有限时的回退与拥挤标记', () => {
    const reserved = [{ x: 200, y: 150, width: 40, height: 20 }]
    const result = layout([spec('only', { candidates: [{ dx: 0, dy: 0, align: 'left' }] })], { reservedRects: reserved })
    assert.equal(result.length, 1)
    assert.equal(result[0].crowded, true)
    assert.equal(result[0].candidateIndex, 0)
    assert.equal(result[0].x, 200)
    assert.equal(result[0].y, 150)
    assert.equal(intersectionArea(result[0], reserved[0]), 800)
  })

  it('B06 标签与画布边界冲突时 clamp 至可用区', () => {
    const [p] = layout([spec('edge', { anchor: { x: 395, y: 295 } })])
    assert.ok(p.x + p.width <= 400 - 4)
    assert.ok(p.y + p.height <= 300 - 4)
    assert.equal(p.crowded, false)
    assert.equal(p.adjusted, true)
    assert.ok(allFinite(p.x, p.y, p.width, p.height))
  })

  it('B07 clamp 后坐标严格落入 [margin, width-margin-w]×[margin, height-margin-h]', () => {
    for (const anchor of [{ x: -100, y: -50 }, { x: 0, y: 0 }, { x: 600, y: 400 }, { x: 200, y: 150 }]) {
      const [p] = layout([spec('t', { anchor })])
      assert.ok(p.x >= 4 && p.x + p.width <= 396)
      assert.ok(p.y >= 4 && p.y + p.height <= 296)
    }
  })

  it('B08 超宽标签：左边缘对齐可用区，尺寸不变，crowded=true', () => {
    const [p] = layout([spec('wide', { size: { width: 500, height: 20 }, anchor: { x: 300, y: 150 } })])
    assert.equal(p.x, 4)
    assert.equal(p.width, 500)
    assert.equal(p.height, 20)
    assert.equal(p.crowded, true)
  })

  it('B09 超高标签：上边缘对齐可用区，尺寸不变，crowded=true', () => {
    const [p] = layout([spec('tall', { size: { width: 40, height: 400 }, anchor: { x: 200, y: 250 } })])
    assert.equal(p.y, 4)
    assert.equal(p.width, 40)
    assert.equal(p.height, 400)
    assert.equal(p.crowded, true)
  })

  it('B10 同时超宽超高与 availW=0：左上角对齐，尺寸不变', () => {
    const [p] = layout([spec('both', { size: { width: 500, height: 400 } })])
    assert.equal(p.x, 4)
    assert.equal(p.y, 4)
    assert.equal(p.width, 500)
    assert.equal(p.height, 400)
    assert.equal(p.crowded, true)

    const [q] = layout([spec('zero-avail', { size: { width: 20, height: 20 } })], { margin: 200 })
    assert.equal(q.x, 200)
    assert.equal(q.y, 200)
    assert.equal(q.width, 20)
    assert.equal(q.height, 20)
    assert.equal(q.crowded, true)
  })

  it('B11 crowded 如实区分重叠拥挤、超尺寸与正常', () => {
    const normal = layout([spec('ok')])[0]
    const overlap = layout([
      spec('x', { candidates: [{ dx: 0, dy: 0, align: 'left' }] }),
      spec('y', { candidates: [{ dx: 0, dy: 0, align: 'left' }] }),
    ])
    const oversize = layout([spec('big', { size: { width: 1000, height: 10 } })])[0]
    assert.equal(normal.crowded, false)
    assert.equal(oversize.crowded, true)
    assert.equal(overlap[0].crowded, false)
    assert.equal(overlap[1].crowded, true)
    assert.equal(intersectionArea(overlap[0], overlap[1]), 800)
  })

  it('B12 不缩小、不裁切、不隐藏标签', () => {
    const items = [
      spec('huge1', { size: { width: 900, height: 500 } }),
      spec('huge2', { size: { width: 900, height: 500 } }),
      spec('normal', { size: { width: 33, height: 17 } }),
    ]
    const result = layout(items)
    assert.equal(result.length, items.length)
    for (let i = 0; i < items.length; i += 1) {
      assert.equal(result[i].id, items[i].id)
      assert.equal(result[i].width, items[i].size.width)
      assert.equal(result[i].height, items[i].size.height)
    }
    assert.equal(result.every((p) => p.crowded), true)
  })

  it('B13 相同输入产生完全一致的结果', () => {
    const items = [spec('c', { priority: 1 }), spec('a'), spec('b', { anchor: { x: 205, y: 155 } })]
    const input = { items, surface: surfaceOf(), margin: 4, reservedRects: [{ x: 10, y: 10, width: 30, height: 10 }] }
    assert.deepEqual(L.layoutLabels(input), L.layoutLabels(input))
    assert.deepEqual(L.layoutLabels(input), L.layoutLabels({ ...input, items: [...items] }))
  })

  it('B14 输入数组顺序变化时按冻结规则保持确定性', () => {
    const a = spec('alpha', { priority: 2, anchor: { x: 100, y: 100 } })
    const b = spec('beta', { priority: 2, anchor: { x: 100, y: 100 } })
    const c = spec('gamma', { priority: 9, anchor: { x: 100, y: 100 } })
    const d = spec('delta', { priority: 0, anchor: { x: 100, y: 100 } })
    const forward = layout([a, b, c, d])
    const reverse = layout([d, c, b, a])
    const shuffled = layout([b, d, a, c])
    assert.deepEqual(forward.map((p) => p.id), ['gamma', 'alpha', 'beta', 'delta'])
    assert.deepEqual(reverse, forward)
    assert.deepEqual(shuffled, forward)
  })

  it('B15 非法标签输入与非法 surface 的处理', () => {
    assert.deepEqual(layout([spec('a')], { surface: { width: 0, height: 0 } }), [])
    assert.deepEqual(layout([spec('a')], { surface: { width: NaN, height: 300 } }), [])
    const result = layout([
      spec(''),
      spec('bad-anchor', { anchor: { x: NaN, y: 10 } }),
      spec('bad-size', { size: { width: -1, height: 20 } }),
      { id: 'no-text', anchor: { x: 10, y: 10 }, size: { width: 20, height: 10 } },
      spec('good', { priority: NaN }),
    ], {
      margin: -10,
      reservedRects: [{ x: NaN, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: -1, height: 10 }],
    })
    assert.equal(result.length, 1) // 仅 good 合法（非法 priority 回退 0，缺失 text 被跳过）
    assert.deepEqual(result.map((p) => p.id), ['good'])
    assert.ok(result.every((p) => allFinite(p.x, p.y, p.width, p.height)))
    // 非法 margin 回退默认 4
    assert.ok(result.every((p) => p.x >= 4 && p.y >= 4))
  })

  it('B16 重叠面积/冲突程度符合预期（选择最小重叠候选）', () => {
    const reservedRects = [
      { x: 100, y: 100, width: 30, height: 20 },
      { x: 200, y: 100, width: 20, height: 20 },
      { x: 310, y: 100, width: 10, height: 20 },
    ]
    const [p] = layout([spec('min-overlap', {
      anchor: { x: 100, y: 100 },
      size: { width: 40, height: 20 },
      candidates: [
        { dx: 0, dy: 0, align: 'left' },
        { dx: 100, dy: 0, align: 'left' },
        { dx: 200, dy: 0, align: 'left' },
      ],
    })], { reservedRects })
    assert.equal(p.candidateIndex, 2)
    assert.equal(p.crowded, true)
    close(totalOverlap(p, reservedRects), 200)
    assert.equal(intersectionArea(p, reservedRects[0]), 0)
    assert.equal(intersectionArea(p, reservedRects[1]), 0)
    assert.equal(intersectionArea(p, reservedRects[2]), 200)
  })

  it('B17 手动偏移、autoAdjust=false、align 与候选上限 12', () => {
    const [manual] = layout([spec('manual', {
      anchor: { x: 100, y: 100 }, offset: { x: 7, y: 9 }, autoAdjust: false,
    })], { reservedRects: [{ x: 107, y: 109, width: 40, height: 20 }] })
    assert.equal(manual.x, 107)
    assert.equal(manual.y, 109)
    assert.equal(manual.candidateIndex, 0)
    assert.equal(manual.crowded, true)
    assert.equal(manual.adjusted, false)

    const [aligned] = layout([spec('aligned', {
      anchor: { x: 100, y: 100 },
      candidates: [{ dx: 5, dy: 5, align: 'right' }, { dx: 5, dy: 5, align: 'center' }],
    })])
    assert.equal(aligned.x, 100 + 5 - 40)
    assert.equal(aligned.y, 105)

    const many = Array.from({ length: 20 }, (_, i) => ({ dx: i, dy: i, align: 'left' }))
    assert.equal(L.MAX_LABEL_CANDIDATES, 12)
    const [capped] = layout([spec('capped', { anchor: { x: 200, y: 150 }, candidates: many })])
    assert.ok(capped.candidateIndex < 12)
    assert.ok(allFinite(capped.x, capped.y))
  })
})
