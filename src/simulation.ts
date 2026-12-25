/**
 * 仿真时钟 —— 动画、读数与三张图像共用的唯一时间来源
 *
 * 规则：
 *  - 仿真时间 t 只在 playing 为 true 时累加；暂停时冻结（lastTs 置空）。
 *  - 动画渲染与图像指示线都读取同一个 sim.t，不存在第二套时间变量。
 */

import type { MotionParams } from './physics'

export interface Sim {
  /** 已应用的物理参数 */
  params: MotionParams
  /** 仿真时间（秒），暂停时冻结 */
  t: number
  playing: boolean
  /** 仿真倍速 */
  speed: number
  /** 上一帧时间戳，仅播放时有效 */
  lastTs: number | null
}

export const SPEED_OPTIONS = [0.5, 1, 2] as const

export function createSim(params: MotionParams): Sim {
  return { params: { ...params }, t: 0, playing: false, speed: 1, lastTs: null }
}

/** 推进一帧；返回 true 表示本次推进到达了实验终点 */
export function advance(sim: Sim, now: number): boolean {
  if (!sim.playing) {
    sim.lastTs = null
    return false
  }
  if (sim.lastTs !== null) {
    // 单帧最大步长 0.1s，避免切换标签页回来时瞬间跳到终点
    const dt = Math.min((now - sim.lastTs) / 1000, 0.1) * sim.speed
    sim.t = Math.min(sim.params.duration, sim.t + dt)
    if (sim.t >= sim.params.duration) {
      sim.playing = false
      sim.lastTs = null
      return true
    }
  }
  sim.lastTs = now
  return false
}

/** 指定时间跳转（统一时钟，动画与图像同步跳转） */
export function seek(sim: Sim, t: number): void {
  sim.t = Math.max(0, Math.min(sim.params.duration, t))
  sim.lastTs = null
}

/** 单步前进 / 后退 */
export function stepBy(sim: Sim, delta: number): void {
  seek(sim, sim.t + delta)
}

export function setPlaying(sim: Sim, playing: boolean): void {
  sim.playing = playing
  sim.lastTs = null
}
