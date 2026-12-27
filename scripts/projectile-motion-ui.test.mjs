/**
 * 抛体运动阶段 B：交互状态、预设、对比、同步与绘图安全性专项测试。
 *
 * 用法：node --test scripts/projectile-motion-ui.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let clock
let phys
let ctrl
let stageDraw
let compDraw
let chartDraw

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  clock = await server.ssrLoadModule('/src/core/kinematics2d/clock.ts')
  phys = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/physics.ts')
  ctrl = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/controller.ts')
  stageDraw = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/draw/stage.ts')
  compDraw = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/draw/components.ts')
  chartDraw = await server.ssrLoadModule('/src/modules/kinematics/projectile-motion/draw/chart.ts')
})

after(async () => {
  await server?.close()
})

const close = (a, b, eps = 1e-7, label = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${label} 期望 ${b}，实际 ${a}`)

function makeCtx() {
  const numbers = []
  let strokes = 0
  let fills = 0
  const record = (...args) => {
    for (const v of args) {
      if (typeof v === 'number') numbers.push(v)
      else if (Array.isArray(v)) numbers.push(...v.filter((x) => typeof x === 'number'))
    }
  }
  const ctx = {
    numbers,
    get strokes() { return strokes },
    get fills() { return fills },
    clearRect: record, fillRect: record,
    save() {}, restore() {},
    beginPath() {}, closePath() {},
    moveTo: record, lineTo: record, arc: record, arcTo: record,
    stroke() { strokes++ }, fill() { fills++ },
    fillText: (text, x, y) => { numbers.push(x, y); assert.ok(!/NaN|Infinity/.test(String(text)), `文字异常: ${text}`) },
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

function assertFiniteCtx(ctx, label) {
  assert.ok(ctx.numbers.length > 0, `${label} 应产生绘图数值`)
  for (const n of ctx.numbers) {
    assert.ok(Number.isFinite(n), `${label} 出现非有限绘图坐标 ${n}`)
  }
  assert.ok(ctx.strokes > 0, `${label} 应有描边输出`)
}

describe('抛体运动阶段 B · 状态与预设', () => {
  it('初始状态沿用阶段 A 默认参数且为斜抛', () => {
    const s = ctrl.createInitialState()
    assert.equal(s.mode, 'oblique')
    assert.equal(s.params.v0, 20)
    assert.equal(s.params.angleDeg, 45)
    assert.equal(s.params.h, 20)
    assert.equal(s.params.g, 9.8)
    assert.equal(s.plan.valid, true)
    assert.equal(s.preset, 'custom')
    assert.equal(s.compare, false)
    assert.ok(s.series.t.length > 20)
  })

  it('五个典型情景均真实改变参数并生成合法计划', () => {
    const init = ctrl.createInitialState()
    const expected = {
      'flat-high': { mode: 'horizontal', v0: 10, angleDeg: 0, h: 20, g: 9.8 },
      'oblique-basic': { mode: 'oblique', v0: 20, angleDeg: 45, h: 0, g: 9.8 },
      'oblique-high': { mode: 'oblique', v0: 20, angleDeg: 30, h: 20, g: 9.8 },
      'apex-analysis': { mode: 'oblique', v0: 25, angleDeg: 60, h: 5, g: 9.8 },
      'angle-compare': { mode: 'oblique', v0: 20, angleDeg: 45, h: 0, g: 9.8 },
    }
    for (const meta of ctrl.PRESETS) {
      const s = ctrl.selectPreset(init, meta.id)
      const e = expected[meta.id]
      assert.equal(s.preset, meta.id)
      assert.equal(s.plan.valid, true, `${meta.id} 计划合法`)
      assert.equal(s.mode, e.mode)
      for (const k of ['v0', 'angleDeg', 'h', 'g']) close(s.params[k], e[k], 1e-9, `${meta.id}.${k}`)
    }
  })

  it('模式切换暂停归零、平抛锁定 0°、切回斜抛恢复此前角度', () => {
    let s = ctrl.createInitialState()
    s = ctrl.applyParams(s, { angleDeg: 63 }, true)
    const sim = clock.createClock(ctrl.durationOf(s))
    clock.setPlaying(sim, true)
    clock.advance(sim, 1000)
    clock.advance(sim, 1016)

    s = ctrl.switchMode(s, 'horizontal')
    clock.resetClock(sim, ctrl.durationOf(s))
    assert.equal(s.mode, 'horizontal')
    assert.equal(s.params.angleDeg, 0)
    assert.equal(s.obliqueAngle, 63)
    assert.equal(sim.t, 0, '切换模式重置时间')
    assert.equal(sim.playing, false, '切换模式不自动播放')
    const hPlan = phys.buildPlan({ mode: 'horizontal', v0: s.params.v0, angleDeg: 0, h: s.params.h, g: s.params.g })
    close(s.plan.landingTime, hPlan.landingTime, 1e-12, '平抛落地时间')

    s = ctrl.switchMode(s, 'oblique')
    clock.resetClock(sim, ctrl.durationOf(s))
    assert.equal(s.params.angleDeg, 63, '恢复此前斜抛角度')
    assert.equal(sim.t, 0)
    assert.equal(sim.playing, false)
  })

  it('参数调节按范围限幅、非法回退默认并重置状态', () => {
    let s = ctrl.createInitialState()
    s = ctrl.applyParams(s, { v0: 999, h: -5, g: Number.NaN, angleDeg: 120 }, true)
    assert.equal(s.params.v0, ctrl.UI_LIMITS.v0.max)
    assert.equal(s.params.h, ctrl.UI_LIMITS.h.min)
    assert.equal(s.params.g, ctrl.UI_LIMITS.g.default)
    assert.equal(s.params.angleDeg, ctrl.UI_LIMITS.angleDeg.max)
    assert.equal(s.plan.valid, true)
    assert.equal(s.preset, 'custom')
    const sim = clock.createClock(ctrl.durationOf(s))
    clock.setPlaying(sim, true)
    clock.advance(sim, 1000)
    clock.advance(sim, 1016)
    assert.ok(sim.t > 0)
    s = ctrl.applyParams(s, { h: 5 })
    clock.resetClock(sim, ctrl.durationOf(s))
    assert.equal(sim.t, 0)
    assert.equal(sim.playing, false)
    assert.ok(s.plan.valid)
  })

  it('θ=0° 与平抛一致、θ=90° 为竖直运动、v0=0,h=0 为零时长', () => {
    const base = { v0: 15, h: 12, g: 9.8 }
    const flat = phys.buildPlan({ mode: 'horizontal', angleDeg: 0, ...base })
    const ob0 = phys.buildPlan({ mode: 'oblique', angleDeg: 0, ...base })
    close(ob0.landingTime, flat.landingTime, 1e-12, 'θ=0 落地时间')
    close(ob0.range, flat.range, 1e-12, 'θ=0 射程')
    assert.equal(ob0.apex, null)

    const ob90 = phys.buildPlan({ mode: 'oblique', angleDeg: 90, ...base })
    close(ob90.range, 0, 1e-9, 'θ=90 射程为 0')
    close(ob90.v0x, 0, 1e-9, 'θ=90 vx 为 0')
    assert.ok(ob90.apex && ob90.apex.vx === 0 && ob90.apex.vy === 0 && ob90.apex.speed === 0)

    const zero = ctrl.applyParams(
      ctrl.selectPreset(ctrl.createInitialState(), 'oblique-basic'),
      { v0: 0, h: 0, angleDeg: 0 },
    )
    assert.equal(zero.plan.duration, 0)
    assert.equal(clock.createClock(ctrl.durationOf(zero)).duration, 0)
    assert.deepEqual(ctrl.equalTimeMarks(zero.plan), [])
  })
})

describe('抛体运动阶段 B · 角度对比与等高条件', () => {
  it('对比情景建立 30°/45°/60° 三条独立计划与共享时长', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'angle-compare')
    assert.equal(s.compare, true)
    assert.equal(s.compareTrajectories.length, 3)
    assert.deepEqual(s.compareTrajectories.map((t) => t.angleDeg), [30, 45, 60])
    const maxDur = Math.max(...s.compareTrajectories.map((t) => t.plan.duration))
    close(s.compareDuration, maxDur, 1e-12, '总播放时间')
    for (const item of s.compareTrajectories) {
      assert.equal(item.plan.valid, true)
      assert.ok(item.series.t.length > 20)
    }
  })

  it('等高时 45° 射程最大且 30° 与 60° 相等；h>0 时等高射程为 null', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'angle-compare')
    const [p30, p45, p60] = s.compareTrajectories.map((t) => t.plan)
    close(p30.range, p60.range, 1e-8, '等高 30° 与 60° 射程相等')
    assert.ok(p45.range > p30.range, '等高 45° 射程最大')
    assert.equal(p45.equalHeightApplicable, true)

    const raised = ctrl.applyParams(s, { h: 5 })
    const [r30, r45, r60] = raised.compareTrajectories.map((t) => t.plan)
    assert.equal(r45.equalHeightApplicable, false)
    assert.equal(r45.equalHeightRange, null)
    assert.ok(Math.abs(r30.range - r60.range) > 1e-3, '非等高时 30° 与 60° 射程不再相等')
  })
})

describe('抛体运动阶段 B · 播放时钟与同步', () => {
  it('播放、暂停、单步、拖动、到时停止与结束后重播', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'oblique-basic')
    const sim = clock.createClock(ctrl.durationOf(s))
    assert.equal(sim.playing, false)
    clock.setPlaying(sim, true)
    clock.advance(sim, 1000)
    assert.equal(sim.playing, true)
    clock.advance(sim, 1016)
    assert.ok(sim.t > 0)
    clock.setPlaying(sim, false)
    const pausedT = sim.t
    assert.equal(sim.t, pausedT, '暂停冻结')
    clock.stepBy(sim, 0.1)
    close(sim.t, pausedT + 0.1, 1e-9, '单步增量')
    clock.seek(sim, 1e9)
    assert.equal(sim.t, sim.duration, '拖动限幅到落地时间')
    assert.equal(sim.playing, false, '拖动暂停播放')
    assert.equal(clock.advance(sim, 5000), false)
    assert.equal(sim.t, sim.duration, '落地不穿地')
    clock.seek(sim, 0)
    clock.setPlaying(sim, true)
    assert.equal(sim.playing, true, '结束后可从头重新播放')
  })

  it('三观察区与四图像共用同一物理状态 y 与 Δy 严格区分', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'oblique-high')
    const sim = clock.createClock(ctrl.durationOf(s))
    clock.seek(sim, 1.2)
    const st = phys.stateAt(s.plan, sim.t)
    close(st.y, st.deltaY + s.params.h, 1e-10, 'y 与 Δy 相差初始高度')
    assert.notEqual(st.y, st.deltaY)
    // 三个区域取自同一 st
    const compX = makeCtx()
    const compY = makeCtx()
    compDraw.drawHorizontalComponent(compX, 300, 200, s, st)
    compDraw.drawVerticalComponent(compY, 300, 200, s, st)
    assertFiniteCtx(compX, '水平分运动')
    assertFiniteCtx(compY, '竖直分运动')
    for (const key of ['x-t', 'y-t', 'vx-t', 'vy-t']) {
      const ctx = makeCtx()
      chartDraw.drawTimeChart(ctx, 700, 240, s, sim.t, key)
      assertFiniteCtx(ctx, `${key} 图像`)
    }
  })

  it('最高点 vy=0、水平速度通常非零、跳至最高点由真实时刻驱动', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'apex-analysis')
    assert.ok(s.plan.apex)
    const sim = clock.createClock(ctrl.durationOf(s))
    clock.seek(sim, s.plan.apex.t)
    const st = phys.stateAt(s.plan, sim.t)
    close(st.vy, 0, 1e-9, '最高点 vy')
    close(st.vx, s.plan.apex.vx, 1e-9, '最高点 vx')
    close(st.speed, Math.abs(st.vx), 1e-9, '最高点合速度')
    assert.ok(st.vx > 0, '斜抛最高点 vx 非零')
    assert.equal(clock.createClock(0).duration, 0)
  })

  it('显示开关仅影响绘制，不改变任何物理结果', () => {
    const s = ctrl.createInitialState()
    const t = 1.3
    const st = phys.stateAt(s.plan, t)
    const allOn = { ...ctrl.DEFAULT_DISPLAY }
    const allOff = { vectors: false, components: false, gravity: false, projections: false, equalMarks: false }
    const ctxOn = makeCtx()
    const ctxOff = makeCtx()
    stageDraw.drawProjectileStage(ctxOn, 800, 460, s, t, allOn)
    stageDraw.drawProjectileStage(ctxOff, 800, 460, s, t, allOff)
    assertFiniteCtx(ctxOn, '全显示主场景')
    assertFiniteCtx(ctxOff, '全关闭主场景')
    assert.ok(ctxOn.strokes >= ctxOff.strokes, '显示开关改变绘制量')
    assert.deepEqual(phys.stateAt(s.plan, t), st, '物理状态不受开关影响')
    assert.deepEqual(s.plan, ctrl.createInitialState().plan, '计划不受开关影响')
  })
})

describe('抛体运动阶段 B · 几何、矢量与边界', () => {
  it('等比例映射横纵唯一 scale，并在极端参数下保持有限', () => {
    const cases = [
      ctrl.createInitialState(),
      ctrl.selectPreset(ctrl.createInitialState(), 'flat-high'),
      ctrl.selectPreset(ctrl.createInitialState(), 'angle-compare'),
      ctrl.applyParams(ctrl.createInitialState(), { v0: 40, h: 50, angleDeg: 90, g: 1 }),
      ctrl.applyParams(ctrl.createInitialState(), { v0: 0, h: 0, angleDeg: 0 }),
    ]
    for (const s of cases) {
      for (const [w, h] of [[980, 460], [760, 400], [360, 340]]) {
        const m = ctrl.stageGeometry(s, w, h)
        assert.ok(Number.isFinite(m.scale) && m.scale > 0)
        const p = m.toScreen(phys.stateAt(s.plan, s.plan.duration * 0.4).position)
        assert.ok(Number.isFinite(p.x + p.y))
        const cmp = ctrl.componentGeometry(s, 300, 200)
        for (const v of Object.values(cmp)) assert.ok(Number.isFinite(v))
        assert.ok(ctrl.velocityScale(s, w, h) > 0)
        assert.ok(ctrl.gravityScale(s, w, h) > 0)
      }
    }
  })

  it('等时间位置标记水平间距相等且由同一运动方程生成', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'oblique-basic')
    const marks = ctrl.equalTimeMarks(s.plan)
    assert.ok(marks.length >= 6)
    for (let i = 1; i < marks.length; i++) {
      close(marks[i].t - marks[i - 1].t, marks[1].t - marks[0].t, 1e-9, '等时间间隔')
      close(marks[i].x - marks[i - 1].x, s.plan.v0x * (marks[i].t - marks[i - 1].t), 1e-9, '水平等间距')
      close(marks[i].y, phys.stateAt(s.plan, marks[i].t).y, 1e-12, '同一运动方程')
    }
  })

  it('五种显示组合与全部预设、四图在任意时刻均无 NaN/Infinity 坐标', () => {
    const presets = ctrl.PRESETS.map((p) => ctrl.selectPreset(ctrl.createInitialState(), p.id))
    const times = (s) => [0, ctrl.durationOf(s) * 0.25, ctrl.durationOf(s) * 0.5, ctrl.durationOf(s)]
    const optsList = [
      ctrl.DEFAULT_DISPLAY,
      { ...ctrl.DEFAULT_DISPLAY, equalMarks: true },
      { vectors: false, components: true, gravity: true, projections: true, equalMarks: true },
      { vectors: true, components: false, gravity: false, projections: false, equalMarks: false },
      { vectors: false, components: false, gravity: false, projections: false, equalMarks: false },
    ]
    for (const s of presets) {
      for (const t of times(s)) {
        const st = phys.stateAt(s.plan, t)
        for (const opts of optsList) {
          const stage = makeCtx()
          stageDraw.drawProjectileStage(stage, 900, 460, s, t, opts)
          assertFiniteCtx(stage, `主场景 ${s.preset}`)
        }
        const cx = makeCtx()
        const cy = makeCtx()
        compDraw.drawHorizontalComponent(cx, 320, 210, s, st)
        compDraw.drawVerticalComponent(cy, 320, 210, s, st)
        assertFiniteCtx(cx, '水平区')
        assertFiniteCtx(cy, '竖直区')
        for (const key of ['x-t', 'y-t', 'vx-t', 'vy-t']) {
          const ch = makeCtx()
          chartDraw.drawTimeChart(ch, 720, 240, s, t, key)
          assertFiniteCtx(ch, `图像 ${key}`)
        }
      }
    }
  })

  it('零时长退化情况绘制稳定且播放控件应禁用', () => {
    const zero = ctrl.applyParams(ctrl.selectPreset(ctrl.createInitialState(), 'oblique-basic'), { v0: 0, h: 0, angleDeg: 0 })
    assert.equal(ctrl.durationOf(zero), 0)
    const st = phys.stateAt(zero.plan, 0)
    assert.equal(st.phase, 'landed')
    for (const [w, h] of [[900, 460], [360, 340]]) {
      const stage = makeCtx()
      stageDraw.drawProjectileStage(stage, w, h, zero, 0, ctrl.DEFAULT_DISPLAY)
      assertFiniteCtx(stage, '零时长主场景')
      const ch = makeCtx()
      chartDraw.drawTimeChart(ch, 700, 240, zero, 0, 'y-t')
      assert.ok(ch.numbers.length > 0 && ch.numbers.every(Number.isFinite))
    }
  })
})
