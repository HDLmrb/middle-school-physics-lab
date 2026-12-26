/**
 * 打点计时器虚拟实验模块 —— 阶段 E1 坐标映射与测量边界自动化测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/ticker-e1.test.mjs
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

let server
let G

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  G = await server.ssrLoadModule('/src/modules/inquiry/ticker-timer/measurement/geometry.ts')
})

after(async () => {
  await server?.close()
})

describe('E1-1 纸带点迹与计数点（阶段 C 唯一来源）', () => {
  it('51 个原始点迹与 11 个计数点', () => {
    const { dots, countPoints } = G.buildTapeGeometry(G.E1_PARAMS)
    assert.equal(dots.length, 51)
    assert.equal(countPoints.length, 11)
  })

  it('dotIndex 与计数点时刻正确', () => {
    const { dots, countPoints } = G.buildTapeGeometry(G.E1_PARAMS)
    assert.deepEqual(countPoints.map(c => c.dotIndex), [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50])
    assert.deepEqual(countPoints.map(c => Number(c.t.toFixed(2))),
      [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0])
    assert.equal(dots.filter(d => d.isCountPoint).length, 11)
    assert.equal(dots[0].cm, 0)
    assert.ok(Math.abs(dots[50].cm - 30) < 1e-9)
  })

  it('纸带点迹位置固定，不提供任何移动点迹或步进目标点的接口', () => {
    const exports = Object.keys(G).sort()
    assert.equal(exports.some(n => /moveDot|stepTarget|nudgeTarget/i.test(n)), false)
    const a = G.buildTapeGeometry(G.E1_PARAMS)
    const b = G.buildTapeGeometry(G.E1_PARAMS)
    assert.deepEqual(a.dots.map(d => d.cm), b.dots.map(d => d.cm))
  })
})

describe('E1-2 rulerOffset 与 viewportPan 状态边界', () => {
  it('刻度尺可整体拖动，且限定在 p₀ 邻域 ±2 mm', () => {
    assert.equal(G.applyRulerDrag(0, 24, 240), 0.1)       // 4× 下拖 24 px ≈ +1 mm
    assert.equal(G.applyRulerDrag(0, 480, 480), 0.2)      // 8× 下 +1 cm → clamp +2 mm
    assert.equal(G.applyRulerDrag(0, -4800, 240), -0.2)
  })

  it('吸附 p₀ 使零刻度偏移归零', () => {
    assert.equal(G.snapOffsetToP0(), 0)
  })

  it('微调 ±1 mm / ±0.1 mm 只改变 rulerOffsetCm', () => {
    assert.equal(G.nudgeRulerOffset(0, 1), 0.1)
    assert.equal(G.nudgeRulerOffset(0, 0.1), 0.01)
    assert.equal(G.nudgeRulerOffset(0.1, -1), 0)
    assert.equal(G.nudgeRulerOffset(0, 10), 0.2)
  })

  it('自动定位只返回 viewportPanPx，不产生读数', () => {
    const { dots } = G.buildTapeGeometry(G.E1_PARAMS)
    const targetX = G.cmToCanvasX(dots[25].cm, 480, G.CANVAS_MARGIN_PX)
    const pan = G.autoCenterPan(targetX, 390, G.magnifiedCanvasWidth(480, 30))
    assert.ok(pan > 0)
    assert.equal(G.relativeScaleCm(dots[25].cm, 0), dots[25].cm)
    assert.equal(G.relativeScaleCm(dots[25].cm, 0.02), Number((dots[25].cm - 0.02).toFixed(10)))
  })

  it('切换放大倍数不改变尺—纸带物理相对位置', () => {
    const { dots } = G.buildTapeGeometry(G.E1_PARAMS)
    const offset = 0.01
    const rel4 = dots[25].cm - offset
    const rel8 = dots[25].cm - offset
    assert.equal(rel4, rel8)
    const x4 = G.scaleToCanvasX(rel4 + offset, offset, G.E1_PX_PER_CM[4], G.CANVAS_MARGIN_PX)
    const x8 = G.scaleToCanvasX(rel8 + offset, offset, G.E1_PX_PER_CM[8], G.CANVAS_MARGIN_PX)
    assert.equal(Math.abs((x4 - G.CANVAS_MARGIN_PX) / G.E1_PX_PER_CM[4] - rel4), 0)
    assert.equal(Math.abs((x8 - G.CANVAS_MARGIN_PX) / G.E1_PX_PER_CM[8] - rel8), 0)
  })
})

describe('E1-3 放大比例与默认档位', () => {
  it('4× 刻度比例达标', () => {
    assert.ok(G.E1_PX_PER_CM[4] >= 240)
    assert.ok(G.E1_PX_PER_CM[4] / 10 >= 24)
    assert.ok(G.E1_PX_PER_CM[4] / 100 >= 2.4)
  })

  it('8× 刻度比例达标且为默认精细估读档', () => {
    assert.equal(G.DEFAULT_MAGNIFICATION, 8)
    assert.ok(G.E1_PX_PER_CM[8] >= 480)
    assert.ok(G.E1_PX_PER_CM[8] / 10 >= 48)
    assert.ok(G.E1_PX_PER_CM[8] / 100 >= 4.8)
  })
})

describe('E1-4 原始读数字符串校验（不补零、不预填）', () => {
  it('空输入非法', () => {
    assert.equal(G.validateReading('').valid, false)
    assert.equal(G.validateReading('   ').valid, false)
  })

  it('12.5 与 12.50 均可保存，数值相同但提示区分，不改写原文', () => {
    const a = G.validateReading('12.5')
    const b = G.validateReading('12.50')
    assert.equal(a.valid, true)
    assert.equal(b.valid, true)
    assert.equal(a.dCm, b.dCm)
    assert.match(a.message, /0\.01/)
    assert.doesNotMatch(a.message, /12\.50 cm。已/)
    assert.match(b.message, /原文/)
  })

  it('非法格式给出明确提示', () => {
    for (const bad of ['-1', 'abc', '12.345', '1e2', '12,5']) {
      assert.equal(G.validateReading(bad).valid, false, bad)
    }
  })

  it('源码中不存在将理论坐标写入输入框或读数的路径', () => {
    const app = readFileSync('src/modules/inquiry/ticker-timer/measurement/E1App.tsx', 'utf8')
    assert.match(app, /draft: ''/)
    assert.equal(/setDraft\([^)]*cm\b/.test(app), false)
    assert.equal(/onDraftChange=\{[^}]*dCm/.test(app), false)
  })
})
