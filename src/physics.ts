/**
 * 匀变速直线运动 —— 统一物理计算模块
 *
 * 全项目唯一的物理公式来源：小车动画、实时读数、标尺与 s-t / v-t / a-t 三张图像
 * 全部通过本模块的函数取数，不允许在其他模块重复实现公式。
 *
 * 公式：
 *   v(t) = v₀ + a·t
 *   s(t) = v₀·t + ½·a·t²      （s 为相对初始位置的位移，带方向）
 *   a(t) = a
 */

export interface MotionParams {
  /** 初速度 v₀ (m/s) */
  v0: number
  /** 加速度 a (m/s²) */
  a: number
  /** 实验总时长 T (s)，仿真时间上限 */
  duration: number
}

export interface MotionState {
  t: number
  /** 位移（带方向） */
  s: number
  /** 瞬时速度 */
  v: number
  /** 加速度 */
  a: number
  /** 累计路程（始终 ≥ 0） */
  path: number
}

export const LIMITS = {
  v0: { min: -20, max: 30, step: 0.1 },
  a: { min: -10, max: 10, step: 0.1 },
  duration: { min: 1, max: 20, step: 0.5 },
} as const

/** 默认参数：短距离小车实验（位移约 22.5 m） */
export const DEFAULT_PARAMS: MotionParams = { v0: 2, a: 1, duration: 5 }

/** 瞬时速度 v(t) = v₀ + a·t */
export function velocity(p: MotionParams, t: number): number {
  return p.v0 + p.a * t
}

/** 位移 s(t) = v₀·t + ½·a·t² */
export function displacement(p: MotionParams, t: number): number {
  return p.v0 * t + 0.5 * p.a * t * t
}

/** 加速度 a(t) = a */
export function acceleration(p: MotionParams): number {
  return p.a
}

/** 速度为零的时刻（折返点），位于 (0, duration) 内才返回 */
export function turningTime(p: MotionParams): number | null {
  if (p.a === 0) return null
  const t = -p.v0 / p.a
  return t > 0 && t < p.duration ? t : null
}

/** 累计路程：实际运动路径长度，始终不小于零 */
export function pathLength(p: MotionParams, t: number): number {
  if (t <= 0) return 0
  if (p.a === 0) return Math.abs(p.v0) * t
  const tc = -p.v0 / p.a
  if (tc > 0 && tc < t) {
    // 折返：先走到最远处，再折返
    const sTurn = displacement(p, tc)
    return Math.abs(sTurn) + Math.abs(displacement(p, t) - sTurn)
  }
  return Math.abs(displacement(p, t))
}

/** 同一时刻的全部物理量（动画、读数、图表追踪点共用这一份） */
export function stateAt(p: MotionParams, t: number): MotionState {
  const tt = Math.max(0, Math.min(t, p.duration))
  return {
    t: tt,
    s: displacement(p, tt),
    v: velocity(p, tt),
    a: acceleration(p),
    path: pathLength(p, tt),
  }
}

/** 采样序列：三张图像共用同一份数据，保证时间轴与数值完全一致 */
export interface MotionSeries {
  params: MotionParams
  t: number[]
  s: number[]
  v: number[]
  a: number[]
}

export function sampleSeries(p: MotionParams, samples = 240): MotionSeries {
  const t: number[] = []
  const s: number[] = []
  const v: number[] = []
  const a: number[] = []
  const n = Math.max(2, samples)
  for (let i = 0; i <= n; i++) {
    const ti = (p.duration * i) / n
    t.push(ti)
    s.push(displacement(p, ti))
    v.push(velocity(p, ti))
    a.push(acceleration(p))
  }
  return { params: p, t, s, v, a }
}

/** 实验时长内位移的取值范围（含零点），用于确定标尺显示区间 */
export function motionRange(p: MotionParams): { min: number; max: number } {
  const candidates = [0, displacement(p, p.duration)]
  const tc = turningTime(p)
  if (tc !== null) candidates.push(displacement(p, tc))
  return { min: Math.min(...candidates), max: Math.max(...candidates) }
}

/** 1 / 2 / 5 × 10ⁿ 形式的"整齐"步长 */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * pow
}

/** 依据显示范围与可用像素宽度选择刻度间隔（约每 90px 一个刻度） */
export function chooseTickStep(span: number, usablePx: number, targetPx = 90): number {
  const ticks = Math.max(2, usablePx / targetPx)
  return niceStep(span / ticks)
}

export function makeTicks(min: number, max: number, step: number): number[] {
  const start = Math.ceil(min / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 1e-6; v += step) {
    const clean = Number(v.toFixed(6))
    ticks.push(Math.abs(clean) < step * 1e-6 ? 0 : clean)
  }
  return ticks
}

/** 刻度标签：短距离保留小数，长距离取整 */
export function formatTick(value: number, step: number): string {
  if (step >= 1) return value.toFixed(0)
  const decimals = Math.min(4, Math.max(1, Math.ceil(-Math.log10(step))))
  return value.toFixed(decimals)
}
