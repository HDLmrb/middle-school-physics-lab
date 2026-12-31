/**
 * 阶段 2D：force2d 统一几何、命中检测、渲染与公共入口专项测试（零新增依赖）
 * 用法：node --test scripts/force2d-stage2d.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

let server
let G, H, R, I, P, V

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const load = (path) => server.ssrLoadModule(`/src/core/force2d/${path}.ts`)
  ;[G, H, R, I, P, V] = await Promise.all([
    load('geometry'), load('hitTest'), load('render'), load('index'),
    load('primitives'), load('viewport'),
  ])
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
const finite = (...values) => values.every(Number.isFinite)
const src = (name) => readFileSync(`src/core/force2d/${name}.ts`, 'utf8')
const importsOf = (name) => [...src(name).matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map((m) => m[1].replace(/^\.\//, ''))
const rad = (deg) => (deg * Math.PI) / 180

const METRICS = { width: 400, height: 300, dpr: 2, deviceWidth: 800, deviceHeight: 600 }

function makeViewport(spec = { mode: 'fixed', fixedScale: 2 }, bounds = { xMin: -2, xMax: 2, yMin: -2, yMax: 2 }) {
  const result = V.createViewport(spec, bounds, METRICS)
  assert.equal(result.ok, true)
  return result.viewport
}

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
    save() { stack.push(snapshot()); ops.push({ op: 'save' }) },
    restore() {
      const prev = stack.pop()
      if (!prev) throw new Error('restore without save')
      Object.assign(state, prev)
      dash = [...prev.dash]
      ops.push({ op: 'restore' })
    },
    setLineDash(values) { dash = [...values]; ops.push({ op: 'setLineDash', args: [...values] }) },
    beginPath() { ops.push({ op: 'beginPath' }) },
    moveTo(...args) { ops.push({ op: 'moveTo', args }) },
    lineTo(...args) { ops.push({ op: 'lineTo', args }) },
    arc(...args) { ops.push({ op: 'arc', args }) },
    closePath() { ops.push({ op: 'closePath' }) },
    stroke() { ops.push({ op: 'stroke', strokeStyle: state.strokeStyle, dash: [...dash] }) },
    fill() { ops.push({ op: 'fill', fillStyle: state.fillStyle, dash: [...dash] }) },
    fillText(...args) { ops.push({ op: 'fillText', args, font: state.font, fillStyle: state.fillStyle }) },
    measureText(...args) {
      ops.push({ op: 'measureText', args, font: state.font })
      return initial.metrics ?? { width: 40, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 }
    },
  }
  return {
    ctx, ops,
    snapshot,
    initial: () => ({ ...initialState, dash: initial.dash ? [...initial.dash] : [1, 2] }),
    stackDepth: () => stack.length,
  }
}

const allPathPoints = (ops) => ops.filter((o) => o.op === 'moveTo' || o.op === 'lineTo').flatMap((o) => o.args)

describe('A. geometry.ts 投影、角度、命中派生与异常', () => {
  it('A01-A05 物理→屏幕映射、反向边界、fit/fixed、pan、y 轴翻转', () => {
    const vp = makeViewport()
    closeVec(vp.toScreen({ x: 0, y: 0 }), { x: 200, y: 150 })
    closeVec(vp.toScreen({ x: 1, y: 2 }), { x: 202, y: 146 }) // y 上正 → 屏幕 y 下
    closeVec(vp.toPhysical({ x: 202, y: 146 }), { x: 1, y: 2 })

    const scene = {
      axes: { origin: { x: 0, y: 0 }, bounds: { xMin: -1, xMax: 1, yMin: -1, yMax: 1 } },
      vectors: [{ id: 'v', start: { x: 0, y: 0 }, end: { x: 1, y: 2 } }],
      auxLines: [{ id: 'a', start: { x: -1, y: 0 }, end: { x: 1, y: 0 } }],
      handles: [{ id: 'h', center: { x: 0, y: 1 } }],
      scaleBar: { show: true, anchor: { x: 10, y: 20 }, physicalLength: 3, text: '3 N' },
    }
    const view = G.projectScene(scene, vp)
    closeVec(view.vectors[0].tail, { x: 200, y: 150 })
    closeVec(view.vectors[0].tip, { x: 202, y: 146 })
    closeVec(view.auxLines[0].start, { x: 198, y: 150 })
    closeVec(view.handles[0].center, { x: 200, y: 148 })
    close(view.scaleBar.screenLength, 6)
    closeVec(view.scaleBar.end, { x: 16, y: 20 })
    close(view.axes.left, 198)
    close(view.axes.right, 202)
    close(view.axes.top, 148)
    close(view.axes.bottom, 152)

    const fitVp = makeViewport({ mode: 'fit' })
    const fitView = G.projectScene(scene, fitVp)
    assert.ok(finite(fitView.vectors[0].tip.x, fitView.vectors[0].tip.y))

    const panned = V.withPan(vp, { x: 15, y: -7 })
    const panView = G.projectScene(scene, panned)
    closeVec(panView.vectors[0].tip, { x: 217, y: 139 })
  })

  it('A06-A09 AngleArc 方向、跨 ±π、近整圆、零弧与 hitPolyline', () => {
    const vp = makeViewport()
    const arc = (startDeg, endDeg, anticlockwise, hit = true, count = 12) => ({
      id: 'arc', center: { x: 0, y: 0 }, radius: 20,
      startAngle: rad(startDeg), endAngle: rad(endDeg), anticlockwise,
      hit, arcSegmentCount: count,
    })
    const cases = [
      [0, 90, true, 90, -90, true],
      [0, 90, false, -270, 270, false],
      [170, -170, true, 20, -20, true],
      [-170, 170, true, 340, -340, true],
      [170, -170, false, -340, 340, false],
      [-170, 170, false, -20, 20, false],
      [0, 359, true, 359, -359, true],
      [0, 0, true, 0, 0, false],
    ]
    for (const [s, e, acw, sweepPhys, sweepScr, screenAcw] of cases) {
      const view = G.projectScene({ arcs: [arc(s, e, acw)] }, vp)
      const a = view.arcs[0]
      close(a.sweepAngle, rad(sweepScr), 1e-9)
      close(a.startAngle, -rad(s), 1e-9)
      close(a.endAngle, -rad(e), 1e-9)
      close(a.arcEndAngle, a.startAngle + a.sweepAngle, 1e-9)
      assert.equal(a.anticlockwise, screenAcw)
      assert.equal(a.hitPolyline.length, 13)
      // 采样折线与 Canvas 实际弧线同源均匀
      for (let i = 0; i <= 12; i++) {
        const theta = a.startAngle + (a.sweepAngle * i) / 12
        close(a.hitPolyline[i].x, a.center.x + a.radius * Math.cos(theta), 1e-9)
        close(a.hitPolyline[i].y, a.center.y + a.radius * Math.sin(theta), 1e-9)
      }
      assert.ok(Math.abs(sweepPhys) < 360)
    }
    const bad = G.projectScene({ arcs: [{ ...arc(0, 90, true), radius: 0 }] }, vp)
    assert.equal(bad.arcs.length, 0)
  })

  it('A10-A15 axes 隐藏、箭头一次计算、标签直接复制、hitEndpoints 默认与非法过滤', () => {
    const vp = makeViewport()
    assert.equal(G.projectScene({ axes: { show: false, origin: { x: 0, y: 0 }, bounds: { xMin: -1, xMax: 1, yMin: -1, yMax: 1 } } }, vp).axes, undefined)
    assert.ok(G.projectScene({ axes: { origin: { x: 0, y: 0 }, bounds: { xMin: -1, xMax: 1, yMin: -1, yMax: 1 } } }, vp).axes)

    const vector = {
      id: 'v', start: { x: 0, y: 0 }, end: { x: 3, y: 0 },
      arrowStyle: { head: 10 }, hit: true,
    }
    const view = G.projectScene({ vectors: [vector] }, vp)
    const vv = view.vectors[0]
    closeVec(vv.tail, { x: 200, y: 150 })
    closeVec(vv.tip, { x: 206, y: 150 })
    close(vv.head, 2.7) // min(10, len*0.45)，len = 3*2 = 6 CSS px
    closeVec(vv.shaftEnd, { x: 203.3, y: 150 })
    assert.equal(vv.wings.length, 2)
    assert.deepEqual(vector.start, { x: 0, y: 0 }) // 输入未改
    assert.equal(G.validateArrowGeometry(vv).status, 'valid-arrow')

    const placement = { id: 'lbl', x: 11, y: 22, width: 33, height: 44, crowded: false, candidateIndex: 0, adjusted: false }
    const t0 = G.buildHitTargets(view, [placement])
    assert.equal(t0.filter((t) => t.part === 'endpoint').length, 0) // 默认 none
    const label = t0.find((t) => t.part === 'label')
    assert.deepEqual(label.rect, { x: 11, y: 22, width: 33, height: 44 })
    const seg = t0.find((t) => t.part === 'segment')
    closeVec(seg.start, vv.tail)
    closeVec(seg.end, vv.tip)

    const withEp = G.projectScene({ vectors: [{ ...vector, hitEndpoints: 'both' }] }, vp)
    const t1 = G.buildHitTargets(withEp, [])
    assert.deepEqual(t1.filter((t) => t.part === 'endpoint').map((t) => t.id), ['v:start', 'v:end'])

    const bad = G.projectScene({
      vectors: [{ id: 'nan', start: { x: NaN, y: 0 }, end: { x: 1, y: 0 } }],
      arcs: [{ id: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: NaN, endAngle: 1 }],
      handles: [{ id: 'h', center: { x: Infinity, y: 0 } }],
      scaleBar: { anchor: { x: 1, y: 2 }, physicalLength: 1, text: 'default hidden' },
    }, vp)
    assert.deepEqual([bad.vectors.length, bad.arcs.length, bad.handles.length], [0, 0, 0])
    assert.equal(bad.scaleBar, undefined)
    const fallback = G.projectScene({ arcs: [{ id: 'a', center: { x: 0, y: 0 }, radius: 5, startAngle: 0, endAngle: 1, hit: true, arcSegmentCount: 999 }] }, vp)
    assert.equal(fallback.arcs[0].hitPolyline.length, 13)
  })
})

describe('B. validateArrowGeometry 四态与严格顺序', () => {
  const valid = () => ({
    tail: { x: 0, y: 0 }, tip: { x: 10, y: 0 }, shaftEnd: { x: 5, y: 0 },
    wings: [{ x: 5, y: 2 }, { x: 5, y: -2 }], head: 5,
  })
  it('B01-B04 有限性优先于零长度', () => {
    assert.equal(G.validateArrowGeometry({ ...valid(), tail: { x: Infinity, y: 0 }, tip: { x: Infinity, y: 0 } }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), tail: { x: NaN, y: 0 }, tip: { x: 0, y: 0 } }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), tail: undefined }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), tip: { x: 10 } }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), tail: { x: 3, y: 4 }, tip: { x: 3, y: 4 } }).status, 'zero-length')
  })
  it('B05-B10 完整结构与四态稳定', () => {
    const noWings = { ...valid(), wings: null, head: null }
    assert.equal(G.validateArrowGeometry(noWings).status, 'valid-no-arrow')
    const missingShaft = { ...valid() }
    delete missingShaft.shaftEnd
    assert.equal(G.validateArrowGeometry(missingShaft).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...noWings, shaftEnd: { x: NaN, y: 0 } }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), wings: [{ x: Infinity, y: 0 }, { x: 5, y: -2 }] }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), head: 0 }).status, 'invalid')
    assert.equal(G.validateArrowGeometry({ ...valid(), head: Infinity }).status, 'invalid')
    const missingHead = { ...valid() }
    delete missingHead.head
    assert.equal(G.validateArrowGeometry(missingHead).status, 'invalid')
    assert.equal(G.validateArrowGeometry(null).status, 'invalid')
    assert.deepEqual(G.validateArrowGeometry(valid()), G.validateArrowGeometry(valid()))
  })
})

describe('C. primitives.ts 增量扩展', () => {
  it('C01 正常测量与字体/高度回退', () => {
    const a = makeCtx({ metrics: { width: 42, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 4 } })
    assert.deepEqual(P.measureLabel(a.ctx, 'F=3N'), { width: 42, height: 14 })
    const b = makeCtx({ metrics: { width: 20, actualBoundingBoxAscent: undefined, actualBoundingBoxDescent: 1 } })
    assert.deepEqual(P.measureLabel(b.ctx, 'x', '600 16px sans-serif'), { width: 20, height: 16 })
    const c = makeCtx({ metrics: { width: 8 } })
    assert.deepEqual(P.measureLabel(c.ctx, 'x', 'bold unknown'), { width: 8, height: 12 })
  })

  it('C02-C07 异常恢复与零尺寸契约', () => {
    const a = makeCtx()
    a.ctx.save = () => { throw new Error('save failed') }
    assert.deepEqual(P.measureLabel(a.ctx, 'x'), { width: 0, height: 0 })
    assert.equal(a.ops.filter((o) => o.op === 'restore').length, 0)

    const b = makeCtx()
    Object.defineProperty(b.ctx, 'font', { get: () => 'x', set() { throw new Error('font failed') } })
    assert.deepEqual(P.measureLabel(b.ctx, 'x'), { width: 0, height: 0 })
    assert.equal(b.ops.filter((o) => o.op === 'restore').length, 1)

    const c = makeCtx()
    c.ctx.measureText = () => { throw new Error('measure failed') }
    assert.deepEqual(P.measureLabel(c.ctx, 'x'), { width: 0, height: 0 })
    assert.equal(c.ops.filter((o) => o.op === 'restore').length, 1)

    const d = makeCtx()
    d.ctx.restore = () => { throw new Error('restore failed') }
    assert.deepEqual(P.measureLabel(d.ctx, 'x'), { width: 0, height: 0 })

    const e = makeCtx({ metrics: { width: NaN, actualBoundingBoxAscent: 5, actualBoundingBoxDescent: 2 } })
    assert.deepEqual(P.measureLabel(e.ctx, 'x'), { width: 0, height: 0 })
    assert.deepEqual(P.measureLabel(null, 'x'), { width: 0, height: 0 })
    assert.deepEqual(P.measureLabel(e.ctx, 123), { width: 0, height: 0 })
    assert.deepEqual(P.measureLabel(e.ctx, ''), { width: 0, height: 0 })

    const f = makeCtx()
    P.measureLabel(f.ctx, 'ok')
    assert.equal(f.stackDepth(), 0)
    assert.equal(f.ops.filter((o) => o.op === 'save').length, 1)
    assert.equal(f.ops.filter((o) => o.op === 'restore').length, 1)
    assert.deepEqual(f.snapshot(), f.initial())
  })

  it('C08-C14 drawArrowGeometry 按预计算几何绘制且不重算', () => {
    const geo = {
      tail: { x: 10, y: 50 }, tip: { x: 100, y: 50 }, shaftEnd: { x: 44, y: 50 },
      wings: [{ x: 50, y: 40 }, { x: 50, y: 60 }], head: 20,
    }
    const a = makeCtx()
    P.drawArrowGeometry(a.ctx, geo)
    const firstBegin = a.ops.findIndex((o) => o.op === 'beginPath')
    const firstStroke = a.ops.findIndex((o) => o.op === 'stroke')
    const stroke = a.ops.slice(firstBegin, firstStroke).filter((o) => o.op === 'moveTo' || o.op === 'lineTo')
    assert.deepEqual(stroke.map((o) => [o.op, ...o.args]), [['moveTo', 10, 50], ['lineTo', 44, 50]])
    const fill = a.ops.slice(a.ops.findIndex((o, i) => i > firstStroke && o.op === 'beginPath'))
      .filter((o) => ['moveTo', 'lineTo', 'closePath'].includes(o.op))
    assert.deepEqual(fill.map((o) => [o.op, ...(o.args ?? [])]), [
      ['moveTo', 100, 50], ['lineTo', 50, 40], ['lineTo', 50, 60], ['closePath'],
    ])
    assert.deepEqual(a.snapshot(), a.initial())

    const b = makeCtx()
    P.drawArrowGeometry(b.ctx, { ...geo, wings: null, head: null })
    assert.deepEqual(b.ops.filter((o) => o.op === 'stroke' || o.op === 'fill').map((o) => o.op), ['stroke'])
    assert.deepEqual(allPathPoints(b.ops), [10, 50, 100, 50])

    for (const bad of [
      { ...geo, tail: geo.tip }, // zero-length
      { ...geo, tail: { x: Infinity, y: 50 }, tip: { x: Infinity, y: 50 } }, // invalid
      { ...geo, tail: { x: NaN, y: 50 } }, // invalid
    ]) {
      const c = makeCtx()
      P.drawArrowGeometry(c.ctx, bad)
      assert.equal(c.ops.filter((o) => o.op === 'stroke' || o.op === 'fill').length, 0)
      assert.deepEqual(c.snapshot(), c.initial())
    }

    // 原 drawArrow 兼容且与 projectScene→drawArrowGeometry 几何一致
    const vp = makeViewport()
    const view = G.projectScene({ vectors: [{ id: 'v', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, arrowStyle: { head: 10 } }] }, vp)
    const orig = makeCtx()
    P.drawArrow(orig.ctx, view.vectors[0].tail, view.vectors[0].tip, { head: 10 })
    const pre = makeCtx()
    P.drawArrowGeometry(pre.ctx, view.vectors[0])
    assert.deepEqual(allPathPoints(orig.ops), allPathPoints(pre.ops))
  })
})

describe('D. hitTest.ts 命中与排序', () => {
  it('D01-D12 命中、边界、排序与非法跳过', () => {
    const targets = [
      { id: 'seg', part: 'segment', start: { x: 0, y: 0 }, end: { x: 100, y: 0 } },
      { id: 'lbl', part: 'label', rect: { x: 10, y: 10, width: 20, height: 10 } },
      { id: 'ep', part: 'endpoint', center: { x: 50, y: 0 } },
      { id: 'h', part: 'handle', center: { x: 50, y: 0 }, hitRadius: 30 },
    ]
    assert.deepEqual(H.hitTest({ targets, point: { x: 50, y: 0 } }), { id: 'h', part: 'handle', distance: 0, priority: 0 })
    assert.equal(H.hitTest({ targets: [targets[0]], point: { x: 50, y: 21.9 } }).id, 'seg')
    assert.equal(H.hitTest({ targets: [targets[0]], point: { x: 50, y: 22 } }).id, 'seg')
    assert.equal(H.hitTest({ targets: [targets[0]], point: { x: 50, y: 22.1 } }), null)
    assert.equal(H.hitTest({ targets: [targets[1]], point: { x: 20, y: 15 } }).part, 'label')
    assert.equal(H.hitTest({ targets: [{ id: 'a', part: 'endpoint', center: { x: 0, y: 0 }, priority: 1 }, { id: 'b', part: 'handle', center: { x: 0, y: 0 } }], point: { x: 0, y: 0 } }).id, 'a')
    assert.equal(H.hitTest({ targets: [targets[3], targets[2]], point: { x: 50, y: 0 } }).part, 'handle')
    assert.equal(H.hitTest({ targets: [{ id: 'z', part: 'endpoint', center: { x: 0, y: 0 } }, { id: 'a', part: 'endpoint', center: { x: 0, y: 0 } }], point: { x: 1, y: 0 } }).id, 'a')
    assert.equal(H.hitTest({ targets: [{ id: 'near', part: 'endpoint', center: { x: 5, y: 0 } }, { id: 'far', part: 'endpoint', center: { x: 20, y: 0 } }], point: { x: 0, y: 0 } }).id, 'near')
    assert.equal(H.hitTest({ targets: [{ id: '', part: 'endpoint', center: { x: 0, y: 0 } }, { id: 'bad', part: 'label', rect: { x: 0, y: 0, width: 0, height: 5 } }, { id: 'seg', part: 'segment', start: { x: NaN, y: 0 }, end: { x: 1, y: 0 } }], point: { x: 0, y: 0 } }), null)
    assert.equal(H.hitTest({ targets, point: { x: NaN, y: 0 } }), null)
    // 视觉尺寸与命中半径分离：hitRadius 不影响视觉（hitTest 只接收纯几何）
    assert.equal(H.hitTest({ targets: [{ id: 'h', part: 'handle', center: { x: 0, y: 0 }, hitRadius: 22 }], point: { x: 22, y: 0 } }).distance, 22)
  })
})

describe('E. render.ts 统一渲染', () => {
  const view = () => ({
    axes: { left: 100, right: 300, top: 50, bottom: 250, origin: { x: 200, y: 150 } },
    auxLines: [{ id: 'aux', start: { x: 100, y: 100 }, end: { x: 300, y: 100 }, style: { color: '#111111', dash: [2, 2] } }],
    arcs: [{ id: 'arc', center: { x: 200, y: 150 }, radius: 20, startAngle: 0, endAngle: -Math.PI / 2, arcEndAngle: -Math.PI / 2, sweepAngle: -Math.PI / 2, anticlockwise: true, hitPolyline: [], style: { color: '#222222' } }],
    vectors: [],
    handles: [{ id: 'h', center: { x: 200, y: 150 }, style: { fill: '#333333' } }],
    scaleBar: { anchor: { x: 10, y: 20 }, start: { x: 10, y: 20 }, end: { x: 30, y: 20 }, physicalLength: 1, screenLength: 20, text: '1 N', style: { color: '#444444' } },
  })
  const placement = { id: 'lbl', x: 40, y: 60, width: 30, height: 10, crowded: false, candidateIndex: 0, adjusted: false }

  it('E01-E05 图层顺序、坐标轴与 showAux、标签、比例尺', () => {
    const a = makeCtx()
    R.renderScene({ ctx: a.ctx, surface: METRICS, view: view(), labels: [{ placement, text: 'F' }] })
    const order = a.ops.filter((o) => ['stroke', 'fill', 'fillText'].includes(o.op)).map((o) => [o.op, o.strokeStyle ?? o.fillStyle])
    assert.ok(order.length >= 7)
    assert.equal(a.ops[0].op, 'setTransform')
    assert.deepEqual(a.ops[0].args, [1, 0, 0, 1, 0, 0])
    assert.deepEqual(a.ops[2].args, [2, 0, 0, 2, 0, 0]) // F5 清屏后恢复 dpr
    const textOp = a.ops.find((o) => o.op === 'fillText' && o.args[0] === 'F')
    assert.deepEqual(textOp.args.slice(1), [40, 65])
    const scaleText = a.ops.find((o) => o.op === 'fillText' && o.args[0] === '1 N')
    assert.deepEqual(scaleText.args.slice(1), [10, 16])

    const b = makeCtx()
    R.renderScene({ ctx: b.ctx, surface: METRICS, view: { ...view(), axes: undefined }, labels: [], options: { showAux: false } })
    assert.equal(b.ops.filter((o) => o.op === 'stroke' || o.op === 'fill').length, 2) // handle 填充 + scaleBar 线段，无 axes/aux/arcs
    assert.deepEqual(b.snapshot(), b.initial())

    const c = makeCtx()
    R.renderScene({ ctx: c.ctx, surface: METRICS, view: view(), labels: [], options: { clear: false, showAxes: false } })
    assert.equal(c.ops.filter((o) => o.op === 'clearRect').length, 0)
  })

  it('E06-E14 箭头四态、局部跳过与不重复计算', () => {
    const vp = makeViewport()
    const v = G.projectScene({ vectors: [
      { id: 'arrow', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, arrowStyle: { head: 10 } },
      { id: 'zero', start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, arrowStyle: { head: 10 } },
      { id: 'bad', start: { x: NaN, y: 0 }, end: { x: 1, y: 0 }, arrowStyle: { head: 10 } },
      { id: 'plain', start: { x: 0, y: 1 }, end: { x: 3, y: 1 } },
      { id: 'ok', start: { x: 1, y: 1 }, end: { x: 2, y: 1 } },
    ] }, vp)
    const a = makeCtx()
    const labels = [{ placement, text: 'ok' }, { placement: { ...placement, x: NaN }, text: 'bad' }]
    R.renderScene({ ctx: a.ctx, surface: METRICS, view: { ...v, auxLines: [{ id: 'x', start: { x: NaN, y: 0 }, end: { x: 1, y: 0 } }] }, labels })
    const arrowView = v.vectors[0]
    assert.ok(allPathPoints(a.ops).includes(arrowView.shaftEnd.x))
    assert.ok(allPathPoints(a.ops).includes(arrowView.wings[0].x))
    assert.equal(a.ops.filter((o) => o.op === 'fill').length, 1) // 仅正常箭头填充三角
    assert.deepEqual(a.snapshot(), a.initial())
    assert.equal(a.stackDepth(), 0)

    // valid-no-arrow 普通线段单独验证（projectScene 跳过 NaN 矢量，按 id 取用）
    const plain = v.vectors.find((item) => item.id === 'plain')
    const zero = v.vectors.find((item) => item.id === 'zero')
    assert.ok(plain && zero)
    const b = makeCtx()
    R.renderScene({ ctx: b.ctx, surface: METRICS, view: { ...v, vectors: [plain], axes: undefined, auxLines: [], arcs: [], handles: [], scaleBar: undefined }, labels: [] })
    assert.deepEqual(allPathPoints(b.ops), [200, 148, 206, 148])
    assert.equal(b.ops.filter((o) => o.op === 'fill').length, 0)

    // zero-length 与 invalid 无绘制
    const c = makeCtx()
    R.renderScene({ ctx: c.ctx, surface: METRICS, view: { ...v, vectors: [zero], axes: undefined, auxLines: [], arcs: [], handles: [], scaleBar: undefined }, labels: [] })
    assert.equal(c.ops.filter((o) => o.op === 'stroke' || o.op === 'fill').length, 0)
  })
})

describe('F. index.ts 导出与依赖边界', () => {
  const typeNames = [
    'Vec2', 'ScreenPoint', 'Insets', 'PlaneBounds', 'SurfaceMetrics', 'SurfaceFrame',
    'ViewportMode', 'ViewportSpec', 'Viewport', 'ViewportFailureReason', 'ViewportResult',
    'HitRect', 'HitTarget', 'LabelOffset', 'LabelRect', 'LabelSpec', 'LabelPlacement',
    'LabelLayoutInput', 'LineStyle', 'ArrowStyle', 'ArcStyle', 'AngleArcGeometry',
    'AngleArcOptions', 'AxesSpec', 'ProjectionSpec', 'CircleStyle', 'HandleStyle',
    'TextStyle', 'LabelSize', 'ArrowGeometry', 'SceneLineCap', 'SceneLineJoin',
    'SceneLineStyle', 'SceneArrowStyle', 'SceneHandleStyle', 'SceneAxesSpec',
    'VectorSegment', 'AuxLine', 'AngleArc', 'Handle', 'ScaleBarSpec', 'Scene2D',
    'VectorSegmentView', 'AuxLineView', 'AngleArcView', 'HandleView', 'AxesView',
    'ScaleBarView', 'Scene2DView', 'BuildHitTargetsOptions', 'ArrowGeometryValidation',
    'HitTestInput', 'HitResult', 'RenderLabel', 'RenderOptions', 'RenderSceneInput',
  ]
  const runtimeNames = [
    'prepareSurface', 'clearSurface', 'DEFAULT_POINT_SCALE', 'createViewport', 'withPan',
    'DEFAULT_LABEL_MARGIN', 'MAX_LABEL_CANDIDATES', 'layoutLabels', 'SANS', 'MONO',
    'DEFAULT_STROKE_COLOR', 'DEFAULT_FONT', 'DEFAULT_LINE_WIDTH', 'DEFAULT_ARROW_HEAD',
    'DEFAULT_DASH', 'DEFAULT_HANDLE_RADIUS', 'drawLine', 'drawDashedLine', 'drawArrow',
    'drawArrowGeometry', 'drawArc', 'drawAngleArc', 'drawAxes', 'drawProjection',
    'drawCircle', 'drawHandle', 'drawText', 'measureLabel', 'projectScene',
    'buildHitTargets', 'validateArrowGeometry', 'hitTest', 'renderScene',
  ]

  it('F01-F04 V1.3 完整导出清单、真实来源与无重复冲突', () => {
    const text = src('index')
    assert.ok(!/\bexport\s+\*\s+from\b/.test(text))
    for (const name of typeNames) {
      assert.ok(text.includes(name), `缺少类型导出 ${name}`)
    }
    for (const name of runtimeNames) {
      assert.ok(I[name] !== undefined, `缺少运行时导出 ${name}`)
    }
    const typeExports = [...text.matchAll(/export type \{([^}]+)\} from/g)].flatMap((m) =>
      m[1].split(',').map((s) => s.trim()).filter(Boolean))
    const runtimeExports = [...text.matchAll(/export \{([^}]+)\} from/g)].flatMap((m) =>
      m[1].split(',').map((s) => s.trim()).filter(Boolean))
    assert.equal(new Set(typeExports).size, typeExports.length, '类型重复导出')
    assert.equal(new Set(runtimeExports).size, runtimeExports.length, '运行时重复导出')
    const overlap = typeExports.filter((n) => runtimeExports.includes(n))
    assert.deepEqual(overlap, [])
    // 来源文件确实导出该名字
    for (const m of text.matchAll(/export (?:type )?\{([^}]+)\} from '\.\/(\w+)'/g)) {
      const source = src(m[2])
      for (const name of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
        assert.ok(new RegExp(`export (?:type |interface |const |function )?.*\\b${name}\\b`).test(source), `${m[2]} 未导出 ${name}`)
      }
    }
    assert.ok(text.includes("HitRect, HitTarget\n} from './types'") || /HitRect,\s*HitTarget\s*} from '\.\/types'/.test(text))
  })

  it('F05-F10 依赖边界与无循环依赖', () => {
    const files = ['types', 'surface', 'viewport', 'labels', 'primitives', 'geometry', 'hitTest', 'render', 'index']
    const graph = Object.fromEntries(files.map((n) => [n, importsOf(n)]))
    assert.deepEqual(graph.geometry.filter((d) => ['primitives', 'hitTest', 'render'].includes(d)), [])
    assert.deepEqual(graph.hitTest, ['types'])
    assert.ok(!graph.render.includes('hitTest'))
    assert.deepEqual(graph.primitives, ['types', 'geometry'])
    assert.deepEqual(graph.types, ['../vector2d/types'])
    for (const file of files) {
      const text = src(file)
      assert.ok(!text.includes('kinematics2d') && !text.includes('src/modules'), `${file} 越界依赖`)
      assert.ok(!text.includes('react') && !text.includes('three'), `${file} 越界依赖`)
    }
    // DFS 无环
    const visiting = new Set()
    const visited = new Set()
    const walk = (node) => {
      assert.ok(!visiting.has(node), `循环依赖：${node}`)
      if (visited.has(node)) return
      visiting.add(node)
      for (const dep of graph[node] ?? []) {
        if (graph[dep]) walk(dep)
      }
      visiting.delete(node)
      visited.add(node)
    }
    for (const file of files) walk(file)
  })
})
