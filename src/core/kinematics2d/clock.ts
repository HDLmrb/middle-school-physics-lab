/**
 * 二维运动仿真时钟（遵循项目现有一维时钟语义）。
 *
 * 唯一时间来源：动画、轨迹、矢量、分运动与图像共用同一 t；
 * 仅在 playing 时推进，暂停冻结，单帧时间增量限幅 0.1 s，到时精确停止。
 */

export interface SimClock {
  duration: number
  t: number
  playing: boolean
  speed: number
  lastTs: number | null
}

export const SPEED_OPTIONS = [0.5, 1, 2] as const
export const MAX_FRAME_DT = 0.1

/** duration <= 0 表示不可达或零时长：时钟冻结在 t = 0 */
export function createClock(duration: number): SimClock {
  return {
    duration: Math.max(0, Number.isFinite(duration) ? duration : 0),
    t: 0,
    playing: false,
    speed: 1,
    lastTs: null,
  }
}

export function setPlaying(clock: SimClock, playing: boolean): void {
  clock.playing = playing && clock.duration > 0
  clock.lastTs = null
}

/** 推进一帧；返回 true 表示本帧到达终点 */
export function advance(clock: SimClock, now: number): boolean {
  if (!clock.playing || clock.duration <= 0) {
    clock.lastTs = null
    return false
  }
  if (clock.lastTs !== null && Number.isFinite(now)) {
    const dt = Math.min(Math.max((now - clock.lastTs) / 1000, 0), MAX_FRAME_DT) * clock.speed
    clock.t = Math.min(clock.duration, clock.t + dt)
    if (clock.t >= clock.duration - 1e-12) {
      clock.t = clock.duration
      clock.playing = false
      clock.lastTs = null
      return true
    }
  }
  clock.lastTs = now
  return false
}

export function seek(clock: SimClock, t: number): void {
  const value = Number.isFinite(t) ? t : 0
  clock.t = Math.min(Math.max(value, 0), clock.duration)
  clock.lastTs = null
  if (clock.t >= clock.duration - 1e-12) clock.playing = false
}

export function stepBy(clock: SimClock, delta: number): void {
  seek(clock, clock.t + (Number.isFinite(delta) ? delta : 0))
}

export function resetClock(clock: SimClock, duration = clock.duration): void {
  clock.duration = Math.max(0, Number.isFinite(duration) ? duration : 0)
  clock.t = 0
  clock.playing = false
  clock.lastTs = null
}
