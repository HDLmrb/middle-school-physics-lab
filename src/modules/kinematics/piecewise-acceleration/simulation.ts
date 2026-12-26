/**
 * 仿真时钟 —— 动画、读数与三图共用的唯一时间来源
 *
 * 与平台现有仿真规则一致：只有 playing 时累加仿真时间，暂停时冻结；
 * 单帧最大步长 0.1 s 防止切换标签页回来时瞬间跳到终点。
 * 物理真值始终由 physics.ts 按 sim.t 解析计算，时钟本身不累加位移或速度。
 */

export interface Sim {
  t: number
  playing: boolean
  speed: number
  duration: number
  lastTs: number | null
}

export const SPEED_OPTIONS = [0.5, 1, 2] as const
export const STEP_DELTA = 0.1

export function createSim(duration: number): Sim {
  return { t: 0, playing: false, speed: 1, duration, lastTs: null }
}

/** 推进一帧；返回 true 表示到达实验终点 */
export function advance(sim: Sim, now: number): boolean {
  if (!sim.playing) {
    sim.lastTs = null
    return false
  }
  if (sim.lastTs !== null) {
    const dt = Math.min((now - sim.lastTs) / 1000, 0.1) * sim.speed
    sim.t = Math.min(sim.duration, sim.t + dt)
    if (sim.t >= sim.duration) {
      sim.playing = false
      sim.lastTs = null
      return true
    }
  }
  sim.lastTs = now
  return false
}

export function seek(sim: Sim, t: number): void {
  sim.t = Math.max(0, Math.min(sim.duration, t))
  sim.lastTs = null
}

export function stepBy(sim: Sim, delta: number): void {
  seek(sim, sim.t + delta)
}

export function setPlaying(sim: Sim, playing: boolean): void {
  sim.playing = playing
  sim.lastTs = null
}
