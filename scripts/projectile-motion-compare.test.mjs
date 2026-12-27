/**
 * 抛体运动阶段 B.1：三角度分运动对比专项测试。
 * 验证三组水平/竖直轨道、统一比例尺、共享时间轴、颜色映射、
 * 各自落地、拖动恢复、参数联动、普通模式保持单组与数值安全。
 *
 * 用法：node --test scripts/projectile-motion-compare.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let ctrl
let phys
let stageDraw
let compDraw

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  ctrl = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/controller.ts')
  phys = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/physics.ts')
  stageDraw = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/draw/stage.ts')
  compDraw = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/draw/components.ts')
})

after(async () => {
  await server?.close()
})

const close = (a, b, eps = 1e-7, label = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${label} 期望 ${b}，实际 ${a}`)

function makeCtx() {
  const numbers = []
  const ops = []
  const record = (...args) => {
    for (const v of args) {
      if (typeof v === 'number') numbers.push(v)
      else if (Array.isArray(v)) numbers.push(...v.filter((x) => typeof x === 'number'))
    }
  }
  const ctx = {
    numbers,
    ops,
    clearRect: (...args) => { ops.push({ op: 'clearRect', args }); record(...args) },
    fillRect: (...args) => { ops.push({ op: 'fillRect', args }); record(...args) },
    save() {}, restore() {},
    beginPath() {}, closePath() {},
    moveTo: (...args) => { ops.push({ op: 'moveTo', args }); record(...args) },
    lineTo: (...args) => { ops.push({ op: 'lineTo', args }); record(...args) },
    arc: (x, y, r, ...rest) => { ops.push({ op: 'arc', args: [x, y, r, ...rest], fill: ctx.fillStyle }); record(x, y, r, ...rest) },
    stroke: () => ops.push({ op: 'stroke', stroke: ctx.strokeStyle }),
    fill: () => ops.push({ op: 'fill', fill: ctx.fillStyle }),
    fillText: (text, x, y) => {
      ops.push({ op: 'text', text, x, y, fill: ctx.fillStyle })
      numbers.push(x, y)
      assert.ok(!/NaN|Infinity/.test(String(text)), `文字异常: ${text}`)
    },
    setLineDash() {},
    translate: record, rotate: record, scale: record,
  }
  ctx.strokeStyle = ''
  ctx.fillStyle = ''
  ctx.lineWidth = 1
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.font = ''
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = ''
  ctx.shadowBlur = 0
  return ctx
}

function balls(ctx, radius) {
  return ctx.ops.filter((o) => o.op === 'arc' && Math.abs(o.args[2] - radius) < 1e-9)
    .map((o) => ({ x: o.args[0], y: o.args[1], fill: o.fill }))
}

function assertSafe(ctx, label) {
  assert.ok(ctx.numbers.length > 0, `${label} 应有绘图数值`)
  for (const n of ctx.numbers) assert.ok(Number.isFinite(n), `${label} 出现非有限坐标 ${n}`)
  assert.equal(ctx.ops[0]?.op, 'clearRect', `${label} 每帧先清空画布（无残影）`)
}

const compareState = () => ctrl.selectPreset(ctrl.createInitialState(), 'angle-compare')

describe('B.1 · 三角度辅助区结构与统一比例尺', () => {
  it('对比模式存在三组水平轨道与三组竖直参考线，且共用同一比例尺', () => {
    const s = compareState()
    const w = 320
    const h = 215
    const g = ctrl.compareComponentGeometry(s, w, h)
    assert.equal(g.xRowYs.length, 3)
    assert.equal(new Set(g.xRowYs).size, 3, '三条水平轨道互不重叠')
    assert.equal(g.yColXs.length, 3)
    assert.equal(new Set(g.yColXs).size, 3, '三条竖直参考线互不重叠')
    for (let i = 1; i < 3; i++) {
      assert.ok(g.xRowYs[i] - g.xRowYs[i - 1] > 30, '水平行距足够')
      assert.ok(g.yColXs[i] - g.yColXs[i - 1] > 40, '竖直列距足够')
    }
    assert.ok(g.xMax > 1 && g.pxPerMeterX > 0 && g.yMax > 1 && g.pxPerMeterY > 0)
    assert.ok(g.xTrackLeft < g.xTrackRight && g.yTopY < g.yGroundY)
    // 统一比例尺由单一 xMax / yMax 导出，三条轨道共享
    close(g.pxPerMeterX, (g.xTrackRight - g.xTrackLeft) / g.xMax, 1e-12, '水平统一比例尺')
    close(g.pxPerMeterY, (g.yGroundY - g.yTopY) / (g.yMax * 1.08), 1e-12, '竖直统一比例尺')
  })

  it('普通模式保持单组水平与竖直分运动，不出现对比轨道', () => {
    for (const id of ['flat-high', 'oblique-basic', 'oblique-high', 'apex-analysis']) {
      const s = ctrl.selectPreset(ctrl.createInitialState(), id)
      assert.equal(s.compare, false)
      const st = phys.stateAt(s.plan, 1)
      const cx = makeCtx()
      const cy = makeCtx()
      compDraw.drawHorizontalComponent(cx, 320, 215, s, st)
      compDraw.drawVerticalComponent(cy, 320, 215, s, st)
      assert.equal(balls(cx, 6.5).length, 1, `${id} 水平区只有一个小球`)
      assert.equal(balls(cy, 6.5).length, 1, `${id} 竖直区只有一个小球`)
      assertSafe(cx, `${id} 水平区`)
      assertSafe(cy, `${id} 竖直区`)
    }
  })

  it('三角度颜色在主场景轨迹、小球与两个辅助区完全一致', () => {
    const s = compareState()
    const g = ctrl.compareComponentGeometry(s, 320, 215)
    const items = ctrl.compareStates(s, 1.1)
    assert.deepEqual(items.map((i) => i.color), [...ctrl.PALETTE.compare])
    for (let i = 0; i < 3; i++) {
      assert.equal(items[i].color, s.compareTrajectories[i].color)
      assert.equal(items[i].angleDeg, s.compareTrajectories[i].angleDeg)
    }
    const cx = makeCtx()
    const cy = makeCtx()
    const cs = makeCtx()
    compDraw.drawCompareHorizontalComponents(cx, 320, 215, s, 1.1)
    compDraw.drawCompareVerticalComponents(cy, 320, 215, s, 1.1)
    stageDraw.drawProjectileStage(cs, 900, 460, s, 1.1, ctrl.DEFAULT_DISPLAY)
    const hb = balls(cx, 5.8)
    const vb = balls(cy, 5.8)
    const sb = balls(cs, 7.5)
    assert.equal(hb.length, 3)
    assert.equal(vb.length, 3)
    assert.equal(sb.length, 3)
    for (let i = 0; i < 3; i++) {
      assert.equal(hb[i].fill, items[i].color, `水平区 ${items[i].angleDeg}° 颜色`)
      assert.equal(vb[i].fill, items[i].color, `竖直区 ${items[i].angleDeg}° 颜色`)
      assert.equal(sb[i].fill, items[i].color, `主场景 ${items[i].angleDeg}° 小球颜色`)
      close(hb[i].x, g.xTrackLeft + items[i].state.x * g.pxPerMeterX, 1e-8, '水平小球物理位置')
      close(hb[i].y, g.xRowYs[i], 1e-8, '水平小球轨道 y')
      close(vb[i].x, g.yColXs[i], 1e-8, '竖直小球参考线 x')
      close(vb[i].y, g.yGroundY - items[i].state.y * g.pxPerMeterY, 1e-8, '竖直小球物理高度')
      const stageBall = ctrl.stageGeometry(s, 900, 460).toScreen(items[i].state.position)
      close(sb[i].x, stageBall.x, 1e-8, '主场景小球 x 与辅助区同源')
      close(sb[i].y, stageBall.y, 1e-8, '主场景小球 y 与辅助区同源')
    }
    assertSafe(cx, '三角度水平区')
    assertSafe(cy, '三角度竖直区')
    assertSafe(cs, '三角度主场景')
  })
})

describe('B.1 · 共享时间轴、各自落地与物理正确性', () => {
  it('同一时刻 vx30 > vx45 > vx60，水平位移与竖直高度顺序符合物理', () => {
    const s = compareState()
    const g = ctrl.compareComponentGeometry(s, 320, 215)
    const t = 1.1
    const items = ctrl.compareStates(s, t)
    assert.ok(items[0].state.vx > items[1].state.vx && items[1].state.vx > items[2].state.vx,
      'vx30 > vx45 > vx60')
    assert.ok(items[0].state.x > items[1].state.x && items[1].state.x > items[2].state.x,
      '同刻水平位移 30° 最大、60° 最小')
    assert.ok(items[2].state.y > items[1].state.y && items[1].state.y > items[0].state.y,
      '上升阶段同刻高度 60° 最高、30° 最低')
    for (const item of items) {
      close(item.localT, Math.min(t, item.plan.duration), 1e-12, `${item.angleDeg}° 有效时间`)
      assert.deepEqual(item.state, phys.stateAt(item.plan, Math.min(t, item.plan.duration)))
      assert.equal(item.state.y >= 0, true, `${item.angleDeg}° 不穿地`)
    }
    const cx = makeCtx()
    compDraw.drawCompareHorizontalComponents(cx, 320, 215, s, t)
    const hb = balls(cx, 5.8)
    assert.ok(hb[0].x > hb[1].x && hb[1].x > hb[2].x, '水平轨道小球位置直观体现速度差')
    assert.ok(hb.every((b) => b.x >= g.xTrackLeft - 1e-6 && b.x <= g.xTrackRight + 1e-6))
  })

  it('三个角度各自到达最高点与落地时间；先后落地、拖回恢复正确', () => {
    const s = compareState()
    const [p30, p45, p60] = s.compareTrajectories.map((t) => t.plan)
    assert.ok(p30.apex.t < p45.apex.t && p45.apex.t < p60.apex.t, '最高点时刻依次增大')
    assert.ok(p30.apex.y < p45.apex.y && p45.apex.y < p60.apex.y, '最高点高度依次增大')
    assert.ok(p30.landingTime < p45.landingTime && p45.landingTime < p60.landingTime, '落地时刻依次增大')
    close(s.compareDuration, p60.landingTime, 1e-12, '总时长取最大落地时间')

    const mid = ctrl.compareStates(s, (p30.landingTime + p45.landingTime) / 2)
    assert.equal(mid[0].landed, true, '30° 先落地')
    assert.equal(mid[1].landed, false, '45° 仍在空中')
    assert.equal(mid[2].landed, false, '60° 仍在空中')
    close(mid[0].state.y, 0, 1e-12, '落地停在地面')
    close(mid[0].state.x, p30.range, 1e-12, '落地水平位置固定')

    const end = ctrl.compareStates(s, s.compareDuration + 50)
    for (const item of end) {
      assert.equal(item.landed, true)
      close(item.state.y, 0, 1e-12, `${item.angleDeg}° 落地 y`)
      close(item.state.x, item.plan.range, 1e-12, `${item.angleDeg}° 落地 x`)
    }
    const back = ctrl.compareStates(s, 1.1)
    assert.deepEqual(back, ctrl.compareStates(s, 1.1), '向前拖过落地后再拖回状态可复现')
    assert.ok(back.every((i) => !i.landed))
  })

  it('h > 0 时三角度初始高度均为 h，落地时间各自按正根计算', () => {
    let s = ctrl.applyParams(compareState(), { h: 12, v0: 18, g: 9.8 })
    assert.equal(s.compare, true)
    const start = ctrl.compareStates(s, 0)
    for (const item of start) {
      close(item.state.y, 12, 1e-12, `${item.angleDeg}° 初始高度为 h 而非地面`)
      close(item.state.deltaY, 0, 1e-12, `${item.angleDeg}° 相对发射点位移为 0`)
    }
    const g = ctrl.compareComponentGeometry(s, 320, 215)
    const cy = makeCtx()
    compDraw.drawCompareVerticalComponents(cy, 320, 215, s, 0)
    const vb = balls(cy, 5.8)
    const expectedY = g.yGroundY - 12 * g.pxPerMeterY
    for (const b of vb) close(b.y, expectedY, 1e-8, '三条竖轨从同一初始高度出发')
    for (const item of s.compareTrajectories) {
      close(item.plan.landingTime, (item.plan.v0y + Math.sqrt(item.plan.v0y ** 2 + 2 * 9.8 * 12)) / 9.8,
        1e-10, `${item.angleDeg}° h>0 落地正根`)
    }
  })

  it('v0 = 0 三角度状态重合但标签与颜色仍区分；零时长不崩溃', () => {
    const s = ctrl.applyParams(compareState(), { v0: 0, h: 8, g: 9.8 })
    const items = ctrl.compareStates(s, 1.0)
    for (const item of items) {
      close(item.state.x, 0, 1e-12)
      close(item.state.y, Math.max(0, 8 - 0.5 * 9.8 * item.localT ** 2), 1e-9)
    }
    assert.equal(new Set(items.map((i) => i.color)).size, 3)
    const cx = makeCtx()
    const cy = makeCtx()
    compDraw.drawCompareHorizontalComponents(cx, 320, 215, s, 1.0)
    compDraw.drawCompareVerticalComponents(cy, 320, 215, s, 1.0)
    assertSafe(cx, 'v0=0 水平对比')
    assertSafe(cy, 'v0=0 竖直对比')
    assert.ok(cx.ops.some((o) => o.op === 'text' && o.text === '30°'))
    assert.ok(cy.ops.some((o) => o.op === 'text' && o.text === '60°'))

    const zero = ctrl.applyParams(compareState(), { v0: 0, h: 0 })
    assert.equal(ctrl.durationOf(zero), 0)
    const zx = makeCtx()
    const zy = makeCtx()
    compDraw.drawCompareHorizontalComponents(zx, 320, 215, zero, 0)
    compDraw.drawCompareVerticalComponents(zy, 320, 215, zero, 0)
    assertSafe(zx, '零时长水平对比')
    assertSafe(zy, '零时长竖直对比')
  })
})

describe('B.1 · 参数联动、模式恢复与数值安全', () => {
  it('修改 v0/h/g 同步更新全部对比计划与比例尺；手动调角退出对比视图', () => {
    const base = compareState()
    const s1 = ctrl.applyParams(base, { v0: 30, h: 6, g: 12 })
    assert.equal(s1.compare, true)
    for (const item of s1.compareTrajectories) {
      close(item.plan.params.v0, 30, 1e-12)
      close(item.plan.params.h, 6, 1e-12)
      close(item.plan.params.g, 12, 1e-12)
    }
    const g0 = ctrl.compareComponentGeometry(base, 320, 215)
    const g1 = ctrl.compareComponentGeometry(s1, 320, 215)
    assert.ok(g1.xMax !== g0.xMax && g1.yMax !== g0.yMax, '比例尺随参数同步更新')

    const s2 = ctrl.applyParams(s1, { angleDeg: 55 }, true)
    assert.equal(s2.compare, false, '手动调节发射角退出对比')
    assert.equal(s2.params.angleDeg, 55)
  })

  it('切回普通模式恢复单组观察区，再次进入对比无旧状态残留', () => {
    let s = compareState()
    const plain = ctrl.switchMode(s, 'horizontal')
    assert.equal(plain.compare, false)
    const st = phys.stateAt(plain.plan, 1)
    const cx = makeCtx()
    compDraw.drawHorizontalComponent(cx, 320, 215, plain, st)
    assert.equal(balls(cx, 6.5).length, 1)
    s = ctrl.selectPreset(plain, 'angle-compare')
    assert.equal(s.compare, true)
    assert.equal(s.compareTrajectories.length, 3)
    const cx2 = makeCtx()
    compDraw.drawCompareHorizontalComponents(cx2, 320, 215, s, 0)
    assert.equal(balls(cx2, 5.8).length, 3)
    for (const b of balls(cx2, 5.8)) close(b.x, ctrl.compareComponentGeometry(s, 320, 215).xTrackLeft, 1e-8)
  })

  it('多视口、多参数、全时段绘制无 NaN/Infinity、无越界或穿地', () => {
    const sizes = [[320, 215], [360, 230], [420, 215]]
    for (const v0 of [0, 20, 40]) {
      for (const h of [0, 5, 50]) {
        for (const g of [1, 9.8, 20]) {
          const s = ctrl.applyParams(compareState(), { v0, h, g })
          const dur = ctrl.durationOf(s)
          for (const t of [0, dur * 0.25, dur * 0.5, dur, dur + 10]) {
            for (const [w, ch] of sizes) {
              const geo = ctrl.compareComponentGeometry(s, w, ch)
              const cx = makeCtx()
              const cy = makeCtx()
              const cs = makeCtx()
              compDraw.drawCompareHorizontalComponents(cx, w, ch, s, t)
              compDraw.drawCompareVerticalComponents(cy, w, ch, s, t)
              stageDraw.drawProjectileStage(cs, w * 2.5, 460, s, t, ctrl.DEFAULT_DISPLAY)
              assertSafe(cx, `水平 ${v0}/${h}/${g}/${t}`)
              assertSafe(cy, `竖直 ${v0}/${h}/${g}/${t}`)
              assertSafe(cs, `主场景 ${v0}/${h}/${g}/${t}`)
              for (const b of balls(cx, 5.8)) {
                assert.ok(b.x >= geo.xTrackLeft - 1e-6 && b.x <= geo.xTrackRight + 1e-6, '水平小球不出轨')
                assert.ok(b.y >= 0 && b.y <= ch, '水平小球不出画布')
              }
              for (const b of balls(cy, 5.8)) {
                assert.ok(b.y >= geo.yTopY - 5 && b.y <= geo.yGroundY + 1e-6, '竖直小球不穿地不越顶')
                assert.ok(b.x >= 0 && b.x <= w, '竖直小球不出画布')
              }
              for (const item of ctrl.compareStates(s, t)) {
                assert.ok(item.state.y >= -1e-9 && Number.isFinite(item.state.x + item.state.y), '物理状态有限且不穿地')
              }
            }
          }
        }
      }
    }
  })
})
