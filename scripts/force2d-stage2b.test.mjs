/**
 * 阶段 2B：force2d 基础类型、Canvas 适配层与二维视口专项测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/force2d-stage2b.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let S
let V

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  S = await server.ssrLoadModule('/src/core/force2d/surface.ts')
  V = await server.ssrLoadModule('/src/core/force2d/viewport.ts')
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

function setDpr(dpr) {
  globalThis.window = { devicePixelRatio: dpr }
}

function makeCanvas({ cssW = 400, cssH = 300, dpr = 2, initialW = 0, initialH = 0 } = {}) {
  setDpr(dpr)
  const ops = []
  let widthSets = 0
  let heightSets = 0
  const ctx = {
    setTransform(...args) { ops.push({ op: 'setTransform', args }) },
    clearRect(...args) { ops.push({ op: 'clearRect', args }) },
  }
  const canvas = {
    clientWidth: cssW,
    clientHeight: cssH,
    get width() { return this._w },
    set width(value) { widthSets += 1; this._w = value },
    get height() { return this._h },
    set height(value) { heightSets += 1; this._h = value },
    _w: initialW,
    _h: initialH,
    getContext(type) { return type === '2d' ? ctx : null },
  }
  return { canvas, ctx, ops, sizeSetCount: () => widthSets + heightSets }
}

const metricsOf = (overrides = {}) => ({
  width: 400, height: 300, dpr: 2, deviceWidth: 800, deviceHeight: 600, ...overrides,
})
const boundsOf = (overrides = {}) => ({
  xMin: -4, xMax: 4, yMin: -3, yMax: 3, ...overrides,
})

describe('A. surface（Canvas 适配层与 F5 清屏契约）', () => {
  it('A01 canvas 为 null 返回 null', () => {
    assert.equal(S.prepareSurface(null), null)
  })

  it('A02 CSS 宽高为 0、负数、NaN、Infinity 时返回 null', () => {
    for (const [cssW, cssH] of [[0, 300], [400, 0], [-1, 300], [400, -1], [NaN, 300], [400, Infinity]]) {
      const { canvas } = makeCanvas({ cssW, cssH })
      assert.equal(S.prepareSurface(canvas), null)
    }
  })

  it('A03 DPR=1/2/3 时设备像素尺寸与 setTransform 正确', () => {
    for (const dpr of [1, 2, 3]) {
      const { canvas, ops } = makeCanvas({ cssW: 400, cssH: 300, dpr })
      const frame = S.prepareSurface(canvas)
      assert.ok(frame)
      assert.deepEqual(frame.metrics, {
        width: 400, height: 300, dpr,
        deviceWidth: 400 * dpr, deviceHeight: 300 * dpr,
      })
      assert.equal(canvas.width, 400 * dpr)
      assert.equal(canvas.height, 300 * dpr)
      assert.deepEqual(ops, [{ op: 'setTransform', args: [dpr, 0, 0, dpr, 0, 0] }])
    }
  })

  it('A04 Canvas 尺寸未变化时不重复赋值', () => {
    const { canvas, sizeSetCount } = makeCanvas({ dpr: 2 })
    S.prepareSurface(canvas)
    const before = sizeSetCount()
    S.prepareSurface(canvas)
    assert.equal(sizeSetCount(), before)
  })

  it('A05 Canvas 尺寸变化时正确更新', () => {
    const { canvas } = makeCanvas({ dpr: 2, initialW: 100, initialH: 100 })
    assert.equal(canvas.width, 100)
    S.prepareSurface(canvas)
    assert.equal(canvas.width, 800)
    assert.equal(canvas.height, 600)
    canvas.clientWidth = 250
    canvas.clientHeight = 125
    S.prepareSurface(canvas)
    assert.equal(canvas.width, 500)
    assert.equal(canvas.height, 250)
  })

  it('A06 DPR 非法时返回 null', () => {
    for (const dpr of [0, -1, NaN, Infinity]) {
      const { canvas } = makeCanvas({ dpr })
      assert.equal(S.prepareSurface(canvas), null)
    }
  })

  it('A07 clearSurface 先单位矩阵清屏，再恢复 DPR 矩阵', () => {
    const { ctx, ops } = makeCanvas({ dpr: 3 })
    S.clearSurface(ctx, metricsOf({ dpr: 3, deviceWidth: 1200, deviceHeight: 900 }))
    assert.deepEqual(ops, [
      { op: 'setTransform', args: [1, 0, 0, 1, 0, 0] },
      { op: 'clearRect', args: [0, 0, 1200, 900] },
      { op: 'setTransform', args: [3, 0, 0, 3, 0, 0] },
    ])
  })

  it('A08 清屏前非默认 transform，清屏后恢复传入 metrics.dpr 绝对矩阵', () => {
    const { ctx, ops } = makeCanvas({ dpr: 2 })
    ops.push({ op: 'setTransform', args: [2, 0, 0, 2, 10, 20] })
    S.clearSurface(ctx, metricsOf({ dpr: 3, deviceWidth: 1200, deviceHeight: 900 }))
    assert.deepEqual(ops.at(-1), { op: 'setTransform', args: [3, 0, 0, 3, 0, 0] })
  })

  it('A09 连续三次清屏变换矩阵与清屏范围逐次一致（无累计误差）', () => {
    const { ctx, ops } = makeCanvas({ dpr: 2 })
    const metrics = metricsOf()
    for (let i = 0; i < 3; i += 1) S.clearSurface(ctx, metrics)
    assert.equal(ops.length, 9)
    for (let i = 0; i < 3; i += 1) {
      assert.deepEqual(ops[i * 3], { op: 'setTransform', args: [1, 0, 0, 1, 0, 0] })
      assert.deepEqual(ops[i * 3 + 1], { op: 'clearRect', args: [0, 0, 800, 600] })
      assert.deepEqual(ops[i * 3 + 2], { op: 'setTransform', args: [2, 0, 0, 2, 0, 0] })
    }
  })

  it('A10 清屏不修改 Canvas 实际尺寸', () => {
    const { canvas, ctx } = makeCanvas({ dpr: 2 })
    S.prepareSurface(canvas)
    const w = canvas.width
    const h = canvas.height
    S.clearSurface(ctx, metricsOf())
    assert.equal(canvas.width, w)
    assert.equal(canvas.height, h)
  })

  it('A11 DPR=1/2/3 时 CSS px 绘图基准保持一致', () => {
    for (const dpr of [1, 2, 3]) {
      const { canvas, ops } = makeCanvas({ cssW: 200, cssH: 100, dpr })
      const frame = S.prepareSurface(canvas)
      S.clearSurface(frame.ctx, frame.metrics)
      assert.deepEqual(ops.at(-1), { op: 'setTransform', args: [dpr, 0, 0, dpr, 0, 0] })
      assert.equal(frame.metrics.width, 200)
      assert.equal(frame.metrics.height, 100)
      close(frame.metrics.deviceWidth, frame.metrics.width * dpr)
      close(frame.metrics.deviceHeight, frame.metrics.height * dpr)
      // CSS 坐标 (100,50) 映射到设备像素始终为 (100*dpr, 50*dpr)，比例不随清屏变化
      closeVec({ x: 100 * dpr, y: 50 * dpr }, { x: 100 * frame.metrics.dpr, y: 50 * frame.metrics.dpr })
    }
  })
})

describe('B. viewport（fit/fixed、pan、零范围与异常返回）', () => {
  const ok = (result) => {
    assert.equal(result.ok, true, `期望 ok=true，实际 ${JSON.stringify(result)}`)
    return result.viewport
  }
  const fail = (result, reason) => {
    assert.deepEqual(result, { ok: false, reason })
  }

  it('B01 fit 模式横向范围主导', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf({ xMin: -10, xMax: 10, yMin: -1, yMax: 1 }), metricsOf()))
    close(vp.scale, 400 / 20)
    closeVec(vp.origin, { x: 200, y: 150 })
  })

  it('B02 fit 模式纵向范围主导', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf({ xMin: -1, xMax: 1, yMin: -10, yMax: 10 }), metricsOf()))
    close(vp.scale, 300 / 20)
    closeVec(vp.origin, { x: 200, y: 150 })
  })

  it('B03 非对称 insets', () => {
    const insets = { left: 10, right: 30, top: 20, bottom: 40 }
    const usableW = 360
    const usableH = 240
    const vp = ok(V.createViewport({ mode: 'fit', insets }, boundsOf(), metricsOf()))
    close(vp.scale, Math.min(usableW / 8, usableH / 6))
    closeVec(vp.origin, { x: 10 + usableW / 2, y: 20 + usableH / 2 })
  })

  it('B04 物理 y 轴向上、屏幕 y 轴向下', () => {
    const vp = ok(V.createViewport({ mode: 'fixed', fixedScale: 10 }, boundsOf(), metricsOf()))
    closeVec(vp.origin, { x: 200, y: 150 })
    const p = vp.toScreen({ x: 2, y: 3 })
    closeVec(p, { x: 220, y: 120 })
    assert.ok(p.y < vp.origin.y, '物理正 y 应位于原点上方（屏幕 y 更小）')
  })

  it('B05 toScreen 与 toPhysical 双向回代', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    for (const p of [{ x: 0, y: 0 }, { x: 3.25, y: -2.5 }, { x: -4, y: 3 }]) {
      closeVec(vp.toPhysical(vp.toScreen(p)), p)
    }
    for (const s of [{ x: 200, y: 150 }, { x: 10, y: 290 }]) {
      closeVec(vp.toScreen(vp.toPhysical(s)), s)
    }
  })

  it('B06 fit 公式与 kinematics2d/mapping.ts 数学等价（内联复算，不 import 该模块）', () => {
    const metrics = metricsOf({ width: 400, height: 300 })
    const insets = { left: 10, right: 20, top: 15, bottom: 25 }
    const bounds = boundsOf({ xMin: -6, xMax: 2, yMin: -1, yMax: 5 })
    const vp = ok(V.createViewport({ mode: 'fit', insets }, bounds, metrics))
    const usableW = 400 - 10 - 20
    const usableH = 300 - 15 - 25
    const spanX = bounds.xMax - bounds.xMin
    const spanY = bounds.yMax - bounds.yMin
    const scale = Math.min(usableW / spanX, usableH / spanY)
    const origin = {
      x: 10 + (usableW - spanX * scale) / 2 + (0 - bounds.xMin) * scale,
      y: 15 + (usableH - spanY * scale) / 2 + bounds.yMax * scale,
    }
    close(vp.scale, scale)
    closeVec(vp.origin, origin)
  })

  it('B07 fixed 模式严格保持 fixedScale', () => {
    const vp = ok(V.createViewport({ mode: 'fixed', fixedScale: 12.5 }, boundsOf(), metricsOf()))
    close(vp.scale, 12.5)
  })

  it('B08 fixed 模式内容超出画布不自动缩放', () => {
    const huge = boundsOf({ xMin: -1000, xMax: 1000, yMin: -1000, yMax: 1000 })
    const vp = ok(V.createViewport({ mode: 'fixed', fixedScale: 10 }, huge, metricsOf()))
    close(vp.scale, 10)
    assert.ok(vp.toScreen({ x: 1000, y: 0 }).x > 300, '超出内容不得触发隐式缩放')
  })

  it('B09 pan 按 CSS px 累加', () => {
    const vp0 = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const vp1 = V.withPan(vp0, { x: 15, y: -7 })
    const vp2 = V.withPan(vp1, { x: -5, y: 12 })
    closeVec(vp2.pan, { x: 10, y: 5 })
    closeVec(vp2.origin, { x: vp0.origin.x + 10, y: vp0.origin.y + 5 })
    closeVec(vp2.toScreen({ x: 0, y: 0 }), vp2.origin)
  })

  it('B10 withPan 不改变 scale、不重算 fit、不修改输入', () => {
    const vp0 = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const snapshot = JSON.stringify({ origin: vp0.origin, pan: vp0.pan, scale: vp0.scale })
    const vp1 = V.withPan(vp0, { x: 25, y: 25 })
    close(vp1.scale, vp0.scale)
    assert.equal(JSON.stringify({ origin: vp0.origin, pan: vp0.pan, scale: vp0.scale }), snapshot)
  })

  it('B11 x 方向零范围：仅由纵向范围定 scale', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf({ xMin: 2, xMax: 2 }), metricsOf()))
    close(vp.scale, 50)
    closeVec(vp.origin, { x: 100, y: 150 })
  })

  it('B12 y 方向零范围：仅由横向范围定 scale', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf({ yMin: -1, yMax: -1 }), metricsOf()))
    close(vp.scale, 50)
    closeVec(vp.origin, { x: 200, y: 100 })
  })

  it('B13 两方向均零范围：默认 1，有合法 fixedScale 时取 fixedScale', () => {
    const point = boundsOf({ xMin: 3, xMax: 3, yMin: 4, yMax: 4 })
    assert.equal(ok(V.createViewport({ mode: 'fit' }, point, metricsOf())).scale, V.DEFAULT_POINT_SCALE)
    close(ok(V.createViewport({ mode: 'fit', fixedScale: 7.5 }, point, metricsOf())).scale, 7.5)
  })

  it('B14 非法 bounds', () => {
    for (const b of [
      boundsOf({ xMin: NaN }), boundsOf({ xMax: Infinity }),
      boundsOf({ xMin: 5, xMax: 1 }), boundsOf({ yMin: 5, yMax: 1 }),
    ]) {
      fail(V.createViewport({ mode: 'fit' }, b, metricsOf()), 'invalid-bounds')
    }
  })

  it('B15 非法 metrics', () => {
    for (const m of [
      metricsOf({ width: 0 }), metricsOf({ height: -1 }), metricsOf({ width: NaN }),
      metricsOf({ dpr: 0 }), metricsOf({ deviceWidth: Infinity }), metricsOf({ deviceHeight: 0 }),
    ]) {
      fail(V.createViewport({ mode: 'fit' }, boundsOf(), m), 'invalid-surface')
    }
  })

  it('B16 非法 insets（负、非有限、usable≤0）', () => {
    for (const insets of [
      { left: -1 }, { right: NaN }, { top: Infinity }, { left: 200, right: 201 },
    ]) {
      fail(V.createViewport({ mode: 'fit', insets }, boundsOf(), metricsOf()), 'invalid-surface')
    }
  })

  it('B17 非法 pan', () => {
    for (const pan of [{ x: NaN, y: 0 }, { x: 0, y: Infinity }]) {
      fail(V.createViewport({ mode: 'fit', pan }, boundsOf(), metricsOf()), 'invalid-spec')
    }
  })

  it('B18 非法 minScale / maxScale', () => {
    for (const spec of [
      { mode: 'fit', minScale: 0 }, { mode: 'fit', maxScale: NaN },
      { mode: 'fit', minScale: 10, maxScale: 5 },
    ]) {
      fail(V.createViewport(spec, boundsOf(), metricsOf()), 'invalid-spec')
    }
  })

  it('B19 极大坐标导致非有限结果时明确失败', () => {
    fail(
      V.createViewport({ mode: 'fit' }, boundsOf({ xMin: 1e308, xMax: 1e308 }), metricsOf()),
      'non-finite-viewport',
    )
  })

  it('B20 fit→fixed，fixedScale 等于原 scale：中心位置与视觉尺寸保持', () => {
    const fit = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const fixed = ok(V.createViewport({ mode: 'fixed', fixedScale: fit.scale }, boundsOf(), metricsOf()))
    const center = { x: 0, y: 0 }
    closeVec(fit.toScreen(center), fixed.toScreen(center))
    const p = { x: 2, y: 1 }
    closeVec(fit.toScreen(p), fixed.toScreen(p))
  })

  it('B21 fit→fixed，fixedScale 不同：中心位置保持，视觉尺寸按比例改变', () => {
    const fit = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const fixed = ok(V.createViewport({ mode: 'fixed', fixedScale: fit.scale * 2 }, boundsOf(), metricsOf()))
    const center = { x: 0, y: 0 }
    closeVec(fit.toScreen(center), fixed.toScreen(center))
    const p = { x: 2, y: 0 }
    const lengthFit = Math.abs(fit.toScreen(p).x - fit.toScreen(center).x)
    const lengthFixed = Math.abs(fixed.toScreen(p).x - fixed.toScreen(center).x)
    close(lengthFixed / lengthFit, 2)
  })

  it('B22 fixed→fit：中心定位正确，scale 重新按内容计算', () => {
    const fixed = ok(V.createViewport({ mode: 'fixed', fixedScale: 3 }, boundsOf(), metricsOf()))
    const fit = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    closeVec(fit.toScreen({ x: 0, y: 0 }), { x: 200, y: 150 })
    closeVec(fixed.toScreen({ x: 0, y: 0 }), { x: 200, y: 150 })
    close(fit.scale, Math.min(400 / 8, 300 / 6))
    assert.notEqual(fit.scale, fixed.scale)
  })

  it('B23 模式切换前后 pan 原值保持', () => {
    const pan = { x: 18, y: -9 }
    const fit = ok(V.createViewport({ mode: 'fit', pan }, boundsOf(), metricsOf()))
    const fixed = ok(V.createViewport({ mode: 'fixed', pan, fixedScale: 9 }, boundsOf(), metricsOf()))
    closeVec(fit.pan, pan)
    closeVec(fixed.pan, pan)
    closeVec(fit.toScreen({ x: 0, y: 0 }), { x: 200 + 18, y: 150 - 9 })
    closeVec(fixed.toScreen({ x: 0, y: 0 }), { x: 200 + 18, y: 150 - 9 })
  })

  it('B24 所有成功结果中的 scale、origin、转换坐标均为有限数值', () => {
    const vp = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const s = vp.toScreen({ x: 2.5, y: -1.5 })
    const p = vp.toPhysical(s)
    assert.ok(allFinite(vp.scale, vp.origin.x, vp.origin.y, s.x, s.y, p.x, p.y))
  })

  it('B25 withPan 后 toScreen / toPhysical 使用新 origin（闭包绑定）', () => {
    const vp0 = ok(V.createViewport({ mode: 'fit' }, boundsOf(), metricsOf()))
    const vp1 = V.withPan(vp0, { x: 20, y: -10 })
    closeVec(vp1.toScreen({ x: 0, y: 0 }), { x: vp0.origin.x + 20, y: vp0.origin.y - 10 })
    closeVec(vp1.toPhysical(vp1.toScreen({ x: 3, y: 2 })), { x: 3, y: 2 })
  })
})
