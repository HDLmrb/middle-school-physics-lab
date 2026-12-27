/**
 * 小船渡河原型 —— 视觉逻辑与交互专项测试（阶段 B）
 *
 * 覆盖时钟与播放控制、三预设切换、共同速度比例尺、等比例映射、
 * x/y 分运动同步、图像、边界条件与绘图数值安全性。
 * 用法：node --test scripts/motion-composition-ui.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let clock
let phys
let ctrl
let stageDraw
let vectorDraw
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
  phys = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/physics.ts')
  ctrl = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/controller.ts')
  stageDraw = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/draw/stage.ts')
  vectorDraw = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/draw/vectorDiagram.ts')
  compDraw = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/draw/components.ts')
  chartDraw = await server.ssrLoadModule('/src/modules/kinematics/motion-composition/draw/chart.ts')
})

after(async () => {
  await server?.close()
})

const close = (a, b, eps = 1e-8, label = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${label} 期望 ${b}，实际 ${a}`)

const params = (patch = {}) => ({ ...phys.DEFAULT_PARAMS, ...patch })
const stateOf = (plan, t) => phys.stateAt(plan, t)
const viewports = [
  { width: 1024, height: 470 },
  { width: 1180, height: 470 },
  { width: 720, height: 360 },
  { width: 1400, height: 470 },
]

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
    setLineDash() {}, fillText: record,
  }
  return ctx
}

const assertAllFinite = (ctx, label) => {
  for (const n of ctx.numbers) {
    assert.ok(Number.isFinite(n), `${label} 出现非有限绘图坐标：${n}`)
  }
}

describe('时钟、播放、暂停、重置、倍速与精确停止', () => {
  it('播放推进单帧限幅 0.1 s，暂停冻结，恢复播放不跳变', () => {
    const plan = phys.buildPlan(params())
    const c = clock.createClock(plan.duration)
    assert.equal(c.playing, false)
    assert.equal(c.t, 0)
    clock.advance(c, 1000)
    assert.equal(c.t, 0)
    clock.setPlaying(c, true)
    clock.advance(c, 1000) // 首帧建立基准
    assert.equal(c.t, 0)
    clock.advance(c, 2000) // 1 s 间隔被限幅到 0.1 s
    close(c.t, 0.1, 1e-12, '单帧限幅')
    clock.setPlaying(c, false)
    clock.advance(c, 5000)
    close(c.t, 0.1, 1e-12, '暂停冻结')
    clock.setPlaying(c, true)
    clock.advance(c, 6000) // 恢复后首帧建立基准
    clock.advance(c, 6100)
    close(c.t, 0.2, 1e-12, '恢复播放从当前时刻继续')
  })

  it('倍速、时间跳转与到岸精确停止', () => {
    const plan = phys.buildPlan(params())
    const c = clock.createClock(plan.duration)
    c.speed = 2
    clock.setPlaying(c, true)
    clock.advance(c, 1000)
    clock.advance(c, 1100)
    close(c.t, 0.2, 1e-12, '2× 倍速 0.1 s 帧')
    clock.seek(c, 11.95)
    c.speed = 0.5
    clock.setPlaying(c, true)
    clock.advance(c, 2000)
    clock.advance(c, 2100)
    const ended = clock.advance(c, 2200)
    assert.equal(ended || c.t >= c.duration, true)
    assert.equal(c.t, c.duration)
    assert.equal(c.playing, false)
    clock.seek(c, 999)
    assert.equal(c.t, 12)
    clock.stepBy(c, -3)
    assert.equal(c.t, 9)
    clock.resetClock(c)
    assert.equal(c.t, 0)
    assert.equal(c.playing, false)
  })

  it('不可达时 duration = 0，时钟冻结且无法播放', () => {
    const c = clock.createClock(0)
    clock.setPlaying(c, true)
    assert.equal(c.playing, false)
    clock.advance(c, 1000)
    clock.advance(c, 2000)
    assert.equal(c.t, 0)
    clock.seek(c, 10)
    assert.equal(c.t, 0)
  })
})

describe('三种预设切换、自由调节与参数变化归零', () => {
  it('初始为最短时间预设，默认计算结果准确', () => {
    const s = ctrl.createInitialState()
    assert.equal(s.preset, 'shortest-time')
    assert.equal(s.targetBlocked, null)
    close(s.plan.crossingTime, 12, 1e-12)
    close(s.plan.downstreamOffset, 36, 1e-12)
    close(s.plan.pathLength, Math.hypot(3, 5) * 12, 1e-10)
    assert.equal(ctrl.clockDurationOf(s), 12)
    assert.equal(ctrl.isHeadingLocked(s), true)
  })

  it('切换到正对岸预设自动求角度，可达时结果准确', () => {
    const s = ctrl.selectPreset(ctrl.createInitialState(), 'direct-opposite')
    assert.equal(s.preset, 'direct-opposite')
    assert.equal(s.targetBlocked, null)
    close(s.params.headingAngleDeg, -36.86989764584402, 1e-9)
    close(s.plan.vx, 0, 1e-9)
    close(s.plan.crossingTime, 15, 1e-9)
    close(s.plan.downstreamOffset, 0, 1e-9)
    close(s.plan.pathLength, 60, 1e-9)
    assert.equal(s.plan.reachesDirectOpposite, true)
  })

  it('v <= u 时正对岸不可达：保留参数与角度，不自动改水速船速、不生成虚假结果', () => {
    for (const [v, u] of [[4, 4], [3, 8]]) {
      const base = { ...ctrl.createInitialState(), params: params({ boatSpeed: v, currentSpeed: u, headingAngleDeg: 0 }) }
      const s = ctrl.selectPreset(base, 'direct-opposite')
      assert.equal(s.preset, 'direct-opposite')
      assert.ok(s.targetBlocked && s.targetBlocked.length > 0)
      assert.equal(s.params.boatSpeed, v)
      assert.equal(s.params.currentSpeed, u)
      assert.equal(s.params.headingAngleDeg, 0)
      assert.equal(ctrl.clockDurationOf(s), 0)
      assert.equal(s.plan.reachesDirectOpposite, false)
    }
  })

  it('进入自由调节保留参数；手动调角度显式切换且不静默覆盖', () => {
    const locked = ctrl.selectPreset(ctrl.createInitialState(), 'direct-opposite')
    const free = ctrl.selectPreset(locked, 'free')
    assert.equal(free.preset, 'free')
    assert.equal(ctrl.isHeadingLocked(free), false)
    assert.deepEqual(free.params, locked.params)

    const manual = ctrl.updateParams(free, { headingAngleDeg: -25 }, true)
    assert.equal(manual.preset, 'free')
    assert.equal(manual.params.headingAngleDeg, -25)
    close(manual.plan.vx, 3 - 5 * Math.sin((25 * Math.PI) / 180), 1e-10)
  })

  it('参数变化后时钟回到 t=0 且暂停（模拟统一 applyState）', () => {
    const s0 = ctrl.createInitialState()
    const c = clock.createClock(ctrl.clockDurationOf(s0))
    clock.setPlaying(c, true)
    clock.advance(c, 1000)
    clock.advance(c, 1500)
    assert.ok(c.t > 0)
    const s1 = ctrl.updateParams(s0, { width: 80 })
    clock.resetClock(c, ctrl.clockDurationOf(s1))
    assert.equal(c.t, 0)
    assert.equal(c.playing, false)
    close(ctrl.clockDurationOf(s1), 16, 1e-12)
  })

  it('正对岸预设下参数变为不可达时进入目标阻塞，恢复可达时自动解除', () => {
    const dir = ctrl.selectPreset(ctrl.createInitialState(), 'direct-opposite')
    const blocked = ctrl.updateParams(dir, { currentSpeed: 6 })
    assert.equal(blocked.preset, 'direct-opposite')
    assert.ok(blocked.targetBlocked)
    assert.equal(ctrl.clockDurationOf(blocked), 0)
    assert.equal(blocked.params.currentSpeed, 6)
    const recovered = ctrl.updateParams(blocked, { currentSpeed: 3 })
    assert.equal(recovered.targetBlocked, null)
    assert.equal(ctrl.clockDurationOf(recovered), 15)
  })
})

describe('三速度矢量共同比例尺与船头/航迹分离', () => {
  it('三矢量共用唯一 pxPerMs，且像素级满足平行四边形合成关系', () => {
    for (const patch of [params(), params({ headingAngleDeg: -60 }), params({ currentSpeed: 0 })]) {
      const plan = phys.buildPlan(patch)
      const g = ctrl.vectorGeometry(plan, 320, 220, true)
      const lenBoat = Math.hypot(g.boat.to.x - g.origin.x, g.boat.to.y - g.origin.y)
      const lenCur = Math.hypot(g.current.to.x - g.origin.x, g.current.to.y - g.origin.y)
      const lenRes = Math.hypot(g.resultant.to.x - g.origin.x, g.resultant.to.y - g.origin.y)
      close(lenBoat, Math.hypot(plan.vBoat.x, plan.vBoat.y) * g.pxPerMs, 1e-9, '船速像素长度')
      close(lenCur, Math.hypot(plan.vCurrent.x, plan.vCurrent.y) * g.pxPerMs, 1e-9, '水流像素长度')
      close(lenRes, plan.resultantSpeed * g.pxPerMs, 1e-9, '合速度像素长度')
      close(
        g.resultant.to.x - g.origin.x,
        (g.boat.to.x - g.origin.x) + (g.current.to.x - g.origin.x),
        1e-9,
        '矢量合成 x',
      )
      close(
        g.resultant.to.y - g.origin.y,
        (g.boat.to.y - g.origin.y) + (g.current.to.y - g.origin.y),
        1e-9,
        '矢量合成 y（含屏幕 y 翻转）',
      )
    }
  })

  it('辅助线开关生效，零矢量不画辅助线且 drawArrow 不产生虚假箭头', () => {
    const plan = phys.buildPlan(params())
    assert.equal(ctrl.vectorGeometry(plan, 320, 220, true).aux.length, 2)
    assert.equal(ctrl.vectorGeometry(plan, 320, 220, false).aux.length, 0)

    const still = phys.buildPlan(params({ boatSpeed: 0, currentSpeed: 0 }))
    const g = ctrl.vectorGeometry(still, 320, 220, true)
    assert.equal(g.boat.magnitude, 0)
    assert.equal(g.current.magnitude, 0)
    assert.equal(g.resultant.magnitude, 0)
    assert.equal(g.aux.length, 0)
    const ctx = makeCtx()
    vectorDraw.drawVectorDiagram(ctx, 320, 220, still, true)
    assertAllFinite(ctx, '零矢量矢量图')
    assert.equal(ctx.fills, 1, '零矢量仅绘制原点圆点，不绘制任何箭头')
  })

  it('船头朝向与实际航迹方向明确分离', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: 0, currentSpeed: 4, boatSpeed: 5 }))
    const st = stateOf(plan, 2)
    const g = ctrl.stageGeometry(plan, st, 800, 470)
    close(g.headingDir.x, 0, 1e-12, '船头朝向下游分量')
    close(g.headingDir.y, -1, 1e-12, '船头指向对岸（屏幕 y 向上）')
    assert.ok(g.trackDir.x > 0.5, '实际航迹向下游偏转')
    assert.ok(Math.abs(g.headingDir.x - g.trackDir.x) > 0.5)
  })
})

describe('等比例映射、负向偏移、不可达与窗口尺寸变化', () => {
  it('各尺寸下横纵共用唯一 scale，船体与轨迹几何不失真', () => {
    for (const vp of viewports) {
      const plan = phys.buildPlan(params())
      const st = stateOf(plan, 6)
      const g = ctrl.stageGeometry(plan, st, vp.width, vp.height)
      assert.ok(g.mapping.scale > 0)
      const dxPx = g.opposite.x - g.start.x
      const dyPx = g.start.y - g.opposite.y
      close(dyPx, plan.params.width * g.mapping.scale, 1e-8, '河宽像素')
      close(Math.abs(dxPx), 0, 1e-8, '正对岸参考点 x')
      assert.ok(g.currentPos.y >= g.opposite.y - 1e-8 && g.currentPos.y <= g.start.y + 1e-8)
    }
  })

  it('上游登陆正确显示负向偏移（轨迹向左，不强行画向下游）', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: -60 }))
    const st = stateOf(plan, plan.duration)
    const g = ctrl.stageGeometry(plan, st, 900, 470)
    assert.ok(plan.downstreamOffset < 0)
    assert.ok(g.predictedEnd.x < g.start.x)
    assert.equal(g.offsetSign, 'upstream')
    assert.ok(g.offsetMark.to.x < g.offsetMark.from.x)
    close(g.currentPos.y, g.opposite.y, 1e-8, '到岸 y 精确等于对岸')
    assert.equal(st.finished, true)
  })

  it('不可达状态不生成到岸轨迹、终点标记与完整时间曲线', () => {
    for (const patch of [{ headingAngleDeg: -90 }, { headingAngleDeg: 90 }, { boatSpeed: 0 }]) {
      const plan = phys.buildPlan(params(patch))
      const st = stateOf(plan, 100)
      const g = ctrl.stageGeometry(plan, st, 900, 470)
      assert.equal(g.trailEnd, null)
      assert.equal(g.predictedEnd, null)
      assert.equal(g.offsetMark, null)
      assert.equal(st.t, 0)
      const chart = ctrl.chartGeometry(plan, st, 600, 210)
      assert.equal(chart.unreachable, true)
      assert.equal(chart.xLine, null)
      assert.equal(chart.yLine, null)
      assert.equal(chart.duration, 0)
    }
    const blockedState = ctrl.selectPreset(ctrl.createInitialState(), 'direct-opposite')
    const blockedWithUV = ctrl.updateParams(blockedState, { currentSpeed: 8 })
    assert.ok(blockedWithUV.targetBlocked)
    assert.equal(ctrl.clockDurationOf(blockedWithUV), 0)
  })

  it('u = 0 时无流线，且静水垂直时 Δx = 0 无偏移标注', () => {
    const plan = phys.buildPlan(params({ currentSpeed: 0, headingAngleDeg: 0 }))
    const g = ctrl.stageGeometry(plan, stateOf(plan, 4), 900, 470)
    assert.equal(g.streamlines.length, 0)
    assert.equal(g.offsetMark, null)
    assert.equal(g.offsetSign, 'none')
  })
})

describe('x/y 分运动同步与同轴图像', () => {
  it('分运动轨道与主画面共用同一时刻 t，且支持 vx < 0 反向', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: -60 }))
    const st = stateOf(plan, 7.5)
    const g = ctrl.componentGeometry(plan, st, 300, 220)
    assert.equal(g.t, st.t)
    close(g.xValue, st.position.x, 1e-12)
    close(g.yValue, st.position.y, 1e-12)
    assert.equal(g.vx, st.vResultant.x)
    assert.equal(g.vy, st.vResultant.y)
    assert.ok(g.xTrack.end.x < g.xTrack.zero.x, 'vx < 0 时分运动向左')
    assert.ok(g.yTrack.end.y < g.yTrack.zero.y, 'y 向上增加（屏幕 y 减小）')
  })

  it('x-t / y-t 同轴曲线斜率与 vx、vy 一致，游标与当前时刻同步', () => {
    const plan = phys.buildPlan(params({ headingAngleDeg: -20 }))
    const st = stateOf(plan, 5)
    const g = ctrl.chartGeometry(plan, st, 640, 210)
    assert.equal(g.unreachable, false)
    const xSlope = (g.xLine[1].y - g.xLine[0].y) / (g.xLine[1].x - g.xLine[0].x)
    const ySlope = (g.yLine[1].y - g.yLine[0].y) / (g.yLine[1].x - g.yLine[0].x)
    const timePx = (g.axis.right - g.axis.left) / g.duration
    const valuePx = (g.axis.bottom - g.axis.top) / (g.maxValue - g.minValue)
    close(xSlope, (-plan.vx * valuePx) / timePx, 1e-9, 'x-t 斜率')
    close(ySlope, (-plan.vy * valuePx) / timePx, 1e-9, 'y-t 斜率')
    const expectedCursorY = g.axis.top + ((g.maxValue - st.displacementX) / (g.maxValue - g.minValue)) * (g.axis.bottom - g.axis.top)
    close(g.cursorXPoint.y, expectedCursorY, 1e-9, '当前时刻 x 游标点')
    assert.ok(g.minValue < 0, '负向 x 位移须在纵轴范围内')
    assert.ok(g.maxValue >= plan.params.width)
  })
})

describe('全视口与边界参数下的绘图数值安全', () => {
  it('四层绘图在全部典型/边界组合中不产生 NaN、Infinity 或非法坐标', () => {
    const cases = [
      params(),
      params({ currentSpeed: 0, headingAngleDeg: 0 }),
      params({ headingAngleDeg: -60 }),
      params({ headingAngleDeg: 30 }),
      params({ headingAngleDeg: -90 }),
      params({ headingAngleDeg: 90 }),
      params({ boatSpeed: 0, currentSpeed: 3 }),
      params({ boatSpeed: 0, currentSpeed: 0 }),
      params({ boatSpeed: 3, currentSpeed: 8, headingAngleDeg: 0 }),
    ]
    let count = 0
    for (const p of cases) {
      const plan = phys.buildPlan(p)
      const st = stateOf(plan, Math.min(plan.duration ?? 0, 3))
      for (const vp of viewports) {
        const c1 = makeCtx()
        const pxPerMs = ctrl.vectorScale(plan, 320, 220)
        stageDraw.drawRiverStage(c1, vp.width, vp.height, plan, st, {
          showVectors: true, showTrail: true, pxPerMs,
        })
        assertAllFinite(c1, `主画面 ${JSON.stringify(p)} ${vp.width}`)

        const c2 = makeCtx()
        vectorDraw.drawVectorDiagram(c2, 320, 220, plan, true)
        assertAllFinite(c2, `矢量图 ${JSON.stringify(p)}`)

        const c3 = makeCtx()
        compDraw.drawComponents(c3, 300, 220, plan, st)
        assertAllFinite(c3, `分运动 ${JSON.stringify(p)}`)

        const c4 = makeCtx()
        chartDraw.drawTimeChart(c4, 640, 210, plan, st)
        assertAllFinite(c4, `同轴图 ${JSON.stringify(p)}`)
        count++
      }
    }
    assert.equal(count, cases.length * viewports.length)
  })
})
