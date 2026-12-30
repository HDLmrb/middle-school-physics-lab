/**
 * 最小三维模型播放控制器（与时间推进逻辑，和 Three.js / React 解耦）。
 */

export interface PlaybackState {
  t: number
  playing: boolean
  speed: number
}

export function clampTime(t: number, duration: number): number {
  if (!Number.isFinite(t)) return 0
  return Math.min(duration, Math.max(0, t))
}

/** 按帧间隔推进共享时钟；到达终点自动暂停 */
export function advancePlayback(
  state: PlaybackState,
  deltaSeconds: number,
  duration: number,
): PlaybackState {
  const dt = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0
  const next = clampTime(state.t + dt * state.speed, duration)
  return {
    ...state,
    t: next,
    playing: state.playing && next < duration,
  }
}

export function createPlaybackController(
  initial: Partial<PlaybackState> = {},
): {
  get: () => PlaybackState
  set: (next: PlaybackState) => PlaybackState
  play: () => PlaybackState
  pause: () => PlaybackState
  toggle: () => PlaybackState
  reset: () => PlaybackState
  seek: (t: number, duration: number) => PlaybackState
} {
  let state: PlaybackState = {
    t: initial.t ?? 0,
    playing: initial.playing ?? false,
    speed: initial.speed ?? 1,
  }
  const set = (next: PlaybackState) => {
    state = next
    return state
  }
  return {
    get: () => state,
    set,
    play: () => set({ ...state, playing: true }),
    pause: () => set({ ...state, playing: false }),
    toggle: () => set({ ...state, playing: !state.playing }),
    reset: () => set({ ...state, t: 0, playing: false }),
    seek: (t, duration) => set({ ...state, t: clampTime(t, duration), playing: false }),
  }
}
