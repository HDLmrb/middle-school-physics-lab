/**
 * 打点计时器虚拟实验模块 —— 阶段 D 交互逻辑自动化测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/ticker-workflow.test.mjs
 *
 * 预期值全部来自独立手算与已审核设计文档，不以被测函数输出作为依据。
 */

import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let stateMod
let apparatusMod
let viewMod
let physicsMod
let samplingMod

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const base = '/src/modules/inquiry/ticker-timer'
  stateMod = await server.ssrLoadModule(`${base}/state.ts`)
  apparatusMod = await server.ssrLoadModule(`${base}/apparatus.ts`)
  viewMod = await server.ssrLoadModule(`${base}/view.ts`)
  physicsMod = await server.ssrLoadModule(`${base}/physics.ts`)
  samplingMod = await server.ssrLoadModule(`${base}/sampling.ts`)
})

after(async () => {
  await server?.close()
})

const DURATION = 1.00
const PARAMS = {
  frequencyHz: 50,
  countIntervalPeriods: 5,
  x0: 0,
  v0: 0.20,
  a: 0.20,
  duration: DURATION,
  timerPosX: -0.20,
  carStartX: 0,
  positiveDirection: 'away-from-timer',
  oneWay: true,
}
const close = (actual, expected, eps = 1e-9, label = '') =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} 期望 ${expected}，实际 ${actual}（容差 ${eps}）`,
  )

const run = (s, action) => stateMod.reduceExperiment(s, action, DURATION)
const prepareReady = (device = 'electromagnetic') => {
  let s = stateMod.initialExperimentState()
  for (const step of stateMod.ASSEMBLY_STEPS) s = run(s, { type: 'ASSEMBLE', step: step.id })
  s = run(s, { type: 'SELECT_DEVICE', device })
  s = run(s, { type: 'SELECT_POWER', powerType: 'ac' })
  for (const key of ['assembly', 'tapeThreaded', 'carFree', 'tapePasses', 'powerMatches']) {
    s = run(s, { type: 'SET_PREFLIGHT', key, value: true })
  }
  return s
}

describe('D1. 器材认识与连接关系', () => {
  it('八类器材齐全，名称、用途、原理、连接关系与槽位均非空', () => {
    assert.equal(apparatusMod.APPARATUS_LIST.length, 8)
    for (const item of apparatusMod.APPARATUS_LIST) {
      assert.ok(item.name && item.purpose && item.principle && item.slot)
      assert.ok(item.connections.length >= 2)
    }
  })

  it('纸带链路与牵引链路符合真实装置，不含错误接法', () => {
    const tape = apparatusMod.APPARATUS_BY_ID['paper-tape']
    assert.ok(tape.connections.some(c => c.includes('小车靠计时器一侧')))
    assert.ok(tape.connections.some(c => c.includes('自由端')))
    const car = apparatusMod.APPARATUS_BY_ID['car']
    assert.ok(car.connections.some(c => c.includes('靠计时器一侧')))
    assert.ok(car.connections.some(c => c.includes('远离计时器一侧')))
    const chains = apparatusMod.CONNECTION_SUMMARY.map(c => c.chain).join(' ')
    assert.ok(chains.includes('纸带车端'))
    assert.ok(chains.includes('细绳 → 定滑轮 → 悬挂砝码及砝码盘'))
  })

  it('点击器材更新选中状态', () => {
    const s0 = stateMod.initialExperimentState()
    const s1 = run(s0, { type: 'SELECT_APPARATUS', id: 'pulley' })
    assert.equal(s1.selectedApparatus, 'pulley')
    assert.equal(s0.selectedApparatus, 'timer')
  })
})

describe('D2. 装置搭建逻辑与错误拦截', () => {
  it('7 步必须按顺序完成，跳步被拦截并指出前置步骤', () => {
    let s = stateMod.initialExperimentState()
    const blocked = run(s, { type: 'ASSEMBLE', step: 'attach-mass' })
    assert.equal(blocked.completedAssembly.length, 0)
    assert.equal(blocked.error.code, 'ASSEMBLY_OUT_OF_ORDER')
    assert.ok(blocked.error.message.includes('固定打点计时器'))

    for (const step of stateMod.ASSEMBLY_STEPS) {
      s = run(s, { type: 'ASSEMBLE', step: step.id })
      assert.equal(s.error, null)
    }
    assert.equal(s.completedAssembly.length, 7)
  })

  it('重复执行已完成步骤不产生错误或重复记录', () => {
    let s = stateMod.initialExperimentState()
    s = run(s, { type: 'ASSEMBLE', step: 'fix-timer' })
    const again = run(s, { type: 'ASSEMBLE', step: 'fix-timer' })
    assert.equal(again.completedAssembly.length, 1)
    assert.equal(again.error, null)
  })
})

describe('D3. 两类计时器流程区分与安全边界', () => {
  it('电磁式与电火花式独立说明、电压口径不混用、均标注待核实', () => {
    const em = apparatusMod.DEVICE_GUIDES.electromagnetic
    const spark = apparatusMod.DEVICE_GUIDES['electric-spark']
    assert.notEqual(em.name, spark.name)
    assert.ok(em.power.includes('8 V') && em.power.includes('4–6 V'))
    assert.ok(!em.power.includes('220 V'))
    assert.ok(spark.power.includes('220 V'))
    assert.ok(em.consumable.includes('复写纸') && spark.consumable.includes('墨粉纸盘'))
    assert.ok(spark.safety.includes('严禁拆机') && spark.safety.includes('内部电极'))
    assert.ok(em.verifyStatus.includes('待核实') && spark.verifyStatus.includes('待核实'))
  })

  it('选择直流被拦截并取消电源检查勾选；不模拟型号电压档位', () => {
    let s = stateMod.initialExperimentState()
    for (const step of stateMod.ASSEMBLY_STEPS) s = run(s, { type: 'ASSEMBLE', step: step.id })
    s = run(s, { type: 'SELECT_DEVICE', device: 'electric-spark' })
    const dc = run(s, { type: 'SELECT_POWER', powerType: 'dc' })
    assert.equal(dc.error.code, 'DC_POWER_FORBIDDEN')
    assert.equal(dc.preflight.powerMatches, false)
    const badCheck = run(dc, { type: 'SET_PREFLIGHT', key: 'powerMatches', value: true })
    assert.equal(badCheck.error.code, 'POWER_NOT_VERIFIED')
    const ac = run(dc, { type: 'SELECT_POWER', powerType: 'ac' })
    assert.equal(ac.error, null)
    assert.equal(ac.powerType, 'ac')
  })

  it('两套设备流程均可独立完成实验前准备', () => {
    for (const device of ['electromagnetic', 'electric-spark']) {
      const s = prepareReady(device)
      assert.equal(s.device, device)
      assert.ok(stateMod.missingOperationPrerequisites(s).length === 0)
    }
  })
})

describe('D4. 实验操作顺序与错误拦截', () => {
  it('前提未完成时禁止进入实验操作阶段', () => {
    const s0 = stateMod.initialExperimentState()
    const blocked = run(s0, { type: 'SET_PHASE', phase: 'operation' })
    assert.equal(blocked.phase, 'apparatus')
    assert.equal(blocked.error.code, 'PREREQUISITE_MISSING')
  })

  it('先释放小车再启动计时器会被拦截且给出具体原因', () => {
    const ready = prepareReady()
    const checked = run(ready, { type: 'OPERATE', step: 'check' })
    const powered = run(checked, { type: 'OPERATE', step: 'power-on' })
    const wrong = run(powered, { type: 'OPERATE', step: 'release-car' })
    assert.equal(wrong.error.code, 'OPERATION_OUT_OF_ORDER')
    assert.ok(wrong.error.message.includes('必须先启动打点计时器'))
    assert.equal(wrong.completedOperations.length, 2)
  })

  it('六步严格顺序执行，未结束不能取下纸带，结束后进入结果阶段', () => {
    let s = prepareReady()
    for (const step of ['check', 'power-on', 'start-timer', 'release-car']) {
      s = run(s, { type: 'OPERATE', step })
      assert.equal(s.error, null)
    }
    assert.equal(s.completedOperations.length, 4)
    assert.equal(s.simTime, 0)

    const premature = run(s, { type: 'OPERATE', step: 'finish' })
    assert.equal(premature.error.code, 'STILL_RUNNING')
    assert.equal(premature.finished, false)

    // 模拟时钟推进到 0.50 s：仍未结束，但不得修改任何物理参数
    const mid = run(s, { type: 'SET_SIM_TIME', time: 0.50 })
    assert.equal(mid.simTime, 0.50)
    assert.equal(mid.completedOperations.includes('observe'), false)

    const done = run(mid, { type: 'SET_SIM_TIME', time: DURATION })
    assert.equal(done.simTime, DURATION)
    assert.ok(done.completedOperations.includes('observe'))

    const finished = run(done, { type: 'OPERATE', step: 'finish' })
    assert.equal(finished.finished, true)
    assert.equal(finished.phase, 'result')
    assert.equal(finished.error, null)
  })

  it('未完成实验时禁止直接进入结果阶段', () => {
    const ready = prepareReady()
    const blocked = run(ready, { type: 'SET_PHASE', phase: 'result' })
    assert.equal(blocked.error.code, 'NOT_FINISHED')
  })
})

describe('D5. 状态隔离、阶段 C 同源数据与 μ 推导约束', () => {
  it('μ 由 deriveMapping 推导为 +1；静止状态 μ=null 且不赋虚假方向', () => {
    const mapping = physicsMod.deriveMapping(PARAMS)
    assert.equal(mapping.mu, +1)
    assert.equal(mapping.travelDirectionSign, +1)
    const still = physicsMod.deriveMapping({ ...PARAMS, v0: 0, a: 0, oneWay: true })
    assert.equal(still.mu, null)
    assert.equal(still.oneWay, false)
    assert.equal(still.travelDirectionSign, 0)
  })

  it('SET_SIM_TIME 仅改 UI 时间游标与观察步骤，不改设备、电源、装配与物理状态', () => {
    let s = prepareReady('electric-spark')
    for (const step of ['check', 'power-on', 'start-timer', 'release-car']) {
      s = run(s, { type: 'OPERATE', step })
    }
    const before = { ...s }
    const after = run(s, { type: 'SET_SIM_TIME', time: DURATION })
    assert.equal(after.device, before.device)
    assert.equal(after.powerType, before.powerType)
    assert.deepEqual(after.completedAssembly, before.completedAssembly)
    assert.deepEqual(after.preflight, before.preflight)
    assert.equal(after.simTime, DURATION)
    assert.ok(after.completedOperations.includes('observe'))
  })

  it('rAF 时钟推进不清空操作错误提示（错误反馈不被下一帧抹掉）', () => {
    let s = prepareReady()
    for (const step of ['check', 'power-on', 'start-timer', 'release-car']) {
      s = run(s, { type: 'OPERATE', step })
    }
    const premature = run(s, { type: 'OPERATE', step: 'finish' })
    assert.equal(premature.error?.code, 'STILL_RUNNING')
    const nextFrame = run(premature, { type: 'SET_SIM_TIME', time: 0.02 })
    assert.equal(nextFrame.simTime, 0.02)
    assert.equal(nextFrame.error?.code, 'STILL_RUNNING')
  })

  it('装置视图点迹来自阶段 C 统一时间轴：50 Hz→0.02 s、51 点、τ=1 s 时首末点手算吻合', () => {
    // 独立手算：ℓ(t)=X_car(t)−X_T=0.20+0.20t+0.10t²，ξ_n=ℓ(0.02n)
    // 释放后 t=1.00：X_car(1)=0+0.20×1+0.10×1²=0.30，ξ_0=0.20，ξ_50=0.50
    // 装置坐标 xDot_n = X_car(t_now) − ξ_n ⇒ xDot_0=+0.10、xDot_50=−0.20（即固定打点位置 X_T）
    assert.equal(samplingMod.generateDotTimes(PARAMS).length, 51)
    const visual = viewMod.buildStageVisual(PARAMS, 1.00)
    assert.equal(visual.dots.length, 51)
    close(visual.dots[0].t, 0.00)
    close(visual.dots[50].t, 1.00)
    close(viewMod.worldToPx(PARAMS.timerPosX), 136.88888888888889, 1e-6, 'timerDotPx')
    close(visual.dots[50].xPx, visual.timerDotPx, 1e-9, '末点落在固定打点位置')
    assert.ok(visual.dots[0].xPx > visual.dots[50].xPx, '点迹时间顺序在装置空间与小车运动反号')
    close(visual.carXPx, viewMod.worldToPx(0.30))
    // 打点由 0.02 s 时间轴决定，与传入的任意帧采样时刻无关
    const coarse = viewMod.buildStageVisual(PARAMS, 0.999)
    assert.equal(coarse.dots.length, 50) // t_n ≤ 0.999 共 n=0..49
  })
})
