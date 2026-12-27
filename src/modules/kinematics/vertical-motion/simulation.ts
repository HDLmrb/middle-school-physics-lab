/**
 * 竖直运动仿真时钟 —— 动画、读数与三张图像共用的唯一时间来源。
 * 规则与既有运动学模块一致：仅在 playing 时推进，暂停冻结，单帧步长限幅。
 */
import type { VerticalPlan } from './physics'

export interface Sim {
  plan: VerticalPlan
  t: number
  playing: boolean
  speed: number
  lastTs: number | null
}

export const SPEED_OPTIONS = [0.5, 1, 2] as const

export function createSim(plan: VerticalPlan): Sim {
  return { plan, t: 0, playing: false, speed: 1, lastTs: null }
}

export function advance(sim: Sim, now: number): boolean {
  if (!sim.playing) {
    sim.lastTs = null
    return false
  }
  if (sim.lastTs !== null) {
    const dt = Math.min((now - sim.lastTs) / 1000, 0.1) * sim.speed
    sim.t = Math.min(sim.plan.duration, sim.t + dt)
    if (sim.t >= sim.plan.duration) {
      sim.playing = false
      sim.lastTs = null
      return true
    }
  }
  sim.lastTs = now
  return false
}

export function seek(sim: Sim, t: number): void {
  sim.t = Math.max(0, Math.min(sim.plan.duration, t))
  sim.lastTs = null
}

export function stepBy(sim: Sim, delta: number): void {
  seek(sim, sim.t + delta)
}

export function setPlaying(sim: Sim, playing: boolean): void {
  sim.playing = playing
  sim.lastTs = null
}
