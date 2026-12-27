/**
 * 双车追及与相遇 —— 独立物理计算核心（阶段 B）
 *
 * 统一公式（A、B 两车共用同一时间基准 t ∈ [0, duration]）：
 *   xᵢ(t) = xᵢ₀ + vᵢ₀·t + ½·aᵢ·t²
 *   vᵢ(t) = vᵢ₀ + aᵢ·t
 *   aᵢ(t) = aᵢ
 *
 * 相对运动：
 *   Δx(t) = xA(t) - xB(t) = c₀ + u₀·t + ½·α·t²
 *   c₀ = xA₀ - xB₀，u₀ = vA₀ - vB₀，α = aA - aB
 *
 * 追及与相遇统一由 Δx(t) = 0 求解，不区分两套求解器。
 * 单车的位置、速度、加速度与采样全部复用 uniform-acceleration/physics.ts，
 * 不在本模块重复实现单车运动方程。
 */

import {
  acceleration as singleAcceleration,
  displacement as singleDisplacement,
  sampleSeries as singleSampleSeries,
  turningTime as singleTurningTime,
  velocity as singleVelocity,
} from '../uniform-acceleration/physics'

/** 数值容差：所有比较均按物理量与时间分别设定，避免把微小浮点残差判成事件 */
export const TOLERANCE = {
  /** 时间容差 (s)：观察时段边界判定、根去重 */
  time: 1e-9,
  /** 位置容差 (m)：重合判定、解代回位置方程验算 */
  position: 1e-7,
  /** 速度容差 (m/s) */
  velocity: 1e-9,
  /** 加速度容差 (m/s²) */
  acceleration: 1e-9,
  /** 相对系数退化阈值：判定一次方程 / 恒定 Relative 量 */
  coefficient: 1e-9,
  /** 判别式相对容差：判定重根（临界接触） */
  discriminantRelative: 1e-9,
} as const

export interface CarParams {
  /** 初始位置 x₀ (m) */
  x0: number
  /** 初速度 v₀ (m/s) */
  v0: number
  /** 恒定加速度 a (m/s²) */
  a: number
}

export interface DualCarParams {
  carA: CarParams
  carB: CarParams
  /** 共同观察时段 [0, duration] (s) */
  duration: number
}

export interface CarState {
  x: number
  v: number
  a: number
}

export interface DualCarState {
  t: number
  carA: CarState
  carB: CarState
  /** 有符号相对位置 xA(t) - xB(t) */
  relativePosition: number
  /** 非负间距 |xA(t) - xB(t)| */
  gap: number
}

export interface RelativeState {
  /** 有符号相对位置 Δx(t) = xA(t) - xB(t) */
  position: number
  /** 相对速度 u(t) = vA(t) - vB(t) */
  velocity: number
  /** 相对加速度 α = aA - aB */
  acceleration: number
  /** 非负间距 |Δx(t)| */
  gap: number
}

/** 'initial'：仅初始时刻重合；'discrete'：运动中的离散重合；'continuous'：全时段持续重合 */
export type CoincidenceKind = 'initial' | 'discrete' | 'continuous'

export interface CoincidenceEvent {
  /** 事件时间 (s)，位于 [0, duration] */
  t: number
  /** 事件位置 (m)，满足 |xA(t) - xB(t)| ≤ TOLERANCE.position */
  x: number
  kind: CoincidenceKind
  /** 临界接触（重根，位置重合但无穿越）为 true；穿越或初始重合为 false */
  tangent: boolean
}

export interface CoincidenceResult {
  /** 两车在整个 [0, duration] 内是否始终重合 */
  alwaysCoincident: boolean
  /** t = 0 时是否重合（含持续重合） */
  initiallyCoincident: boolean
  /** 观察时段内全部有效事件，按时间升序；始终重合时仅含 1 条 continuous 事件 */
  events: CoincidenceEvent[]
}

export interface RelativeCoefficients {
  c0: number
  u0: number
  alpha: number
}

export interface DualCarSeries {
  t: number[]
  xA: number[]
  vA: number[]
  aA: number[]
  xB: number[]
  vB: number[]
  aB: number[]
  relativePosition: number[]
  gap: number[]
}

const toSingleParams = (car: CarParams, duration: number) => ({
  v0: car.v0,
  a: car.a,
  duration,
})

/** 单车位置 x(t) = x₀ + 位移(t)，位移来自原匀变速模型 */
export function carPosition(car: CarParams, t: number, duration: number): number {
  return car.x0 + singleDisplacement(toSingleParams(car, duration), t)
}

/** 单车瞬时速度 v(t)，复用原匀变速模型 */
export function carVelocity(car: CarParams, t: number, duration: number): number {
  return singleVelocity(toSingleParams(car, duration), t)
}

/** 单车恒定加速度 a，复用原匀变速模型 */
export function carAcceleration(car: CarParams, duration: number): number {
  return singleAcceleration(toSingleParams(car, duration))
}

/** 单车速度变号时刻，位于 (0, duration) 内才返回 */
export function carTurningTime(car: CarParams, duration: number): number | null {
  return singleTurningTime(toSingleParams(car, duration))
}

/** 单车状态 */
export function carStateAt(car: CarParams, t: number, duration: number): CarState {
  const tt = clampTime(t, duration)
  return {
    x: carPosition(car, tt, duration),
    v: carVelocity(car, tt, duration),
    a: carAcceleration(car, duration),
  }
}

/** 将时间限制在共同观察时段 [0, duration] 内 */
export function clampTime(t: number, duration: number): number {
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.min(duration, t))
}

/** 相对运动方程系数：Δx(t) = c₀ + u₀·t + ½·α·t² */
export function relativeCoefficients(params: DualCarParams): RelativeCoefficients {
  return {
    c0: params.carA.x0 - params.carB.x0,
    u0: params.carA.v0 - params.carB.v0,
    alpha: params.carA.a - params.carB.a,
  }
}

/** 任意时刻的相对运动量（未截断时间，供求解与代回验算使用） */
export function relativeStateAtRaw(params: DualCarParams, t: number): RelativeState {
  const { c0, u0, alpha } = relativeCoefficients(params)
  const position = c0 + u0 * t + 0.5 * alpha * t * t
  const velocity = u0 + alpha * t
  return {
    position,
    velocity,
    acceleration: alpha,
    gap: Math.abs(position),
  }
}

/** 观察时段内的相对运动量（时间先截断到 [0, duration]） */
export function relativeStateAt(params: DualCarParams, t: number): RelativeState {
  return relativeStateAtRaw(params, clampTime(t, params.duration))
}

/** 相对速度为零的时刻（间距极值点），位于 (0, duration) 内才返回 */
export function relativeTurningTime(params: DualCarParams): number | null {
  const { u0, alpha } = relativeCoefficients(params)
  if (Math.abs(alpha) <= TOLERANCE.acceleration) return null
  const t = -u0 / alpha
  return t > TOLERANCE.time && t < params.duration - TOLERANCE.time ? t : null
}

/** 当前时刻两车状态与间距（动画、读数、三图追踪点共用同一份） */
export function stateAt(params: DualCarParams, t: number): DualCarState {
  const tt = clampTime(t, params.duration)
  const carA = carStateAt(params.carA, tt, params.duration)
  const carB = carStateAt(params.carB, tt, params.duration)
  const relativePosition = carA.x - carB.x
  return {
    t: tt,
    carA,
    carB,
    relativePosition,
    gap: Math.abs(relativePosition),
  }
}

/** 判定某时刻两车是否重合（按 TOLERANCE.position 容差） */
export function isCoincidentAt(params: DualCarParams, t: number): boolean {
  return relativeStateAt(params, t).gap <= TOLERANCE.position
}

/**
 * 追及 / 相遇事件统一求解。
 *
 * 规则：
 *  1. Δx ≡ 0（c₀、u₀、α 均为零）→ 持续重合，返回单条 continuous 事件；
 *  2. α ≈ 0 且 u₀ ≈ 0 且 c₀ ≠ 0 → 恒定间距，无事件；
 *  3. α ≈ 0 且 u₀ ≠ 0 → 一次方程，唯一根 t = -c₀ / u₀；
 *  4. α ≠ 0 → 二次方程，按判别式区分无实根 / 重根（临界接触）/ 两实根；
 *  5. 仅保留落在 [0, duration] 内、且代回 |xA(t) - xB(t)| ≤ TOLERANCE.position 的根；
 *  6. t ≈ 0 标记为 initial，其余为 discrete；重根标记 tangent = true；
 *  7. 事件按时间升序返回并去重，不移除后续事件（重合后两车继续各自运动）。
 */
export function solveCoincidences(params: DualCarParams): CoincidenceResult {
  const { c0, u0, alpha } = relativeCoefficients(params)
  const duration = params.duration
  const initiallyCoincident = Math.abs(c0) <= TOLERANCE.position

  const continuous =
    initiallyCoincident &&
    Math.abs(u0) <= TOLERANCE.velocity &&
    Math.abs(alpha) <= TOLERANCE.acceleration

  if (continuous) {
    const x = 0.5 * (
      carPosition(params.carA, 0, duration) + carPosition(params.carB, 0, duration)
    )
    return {
      alwaysCoincident: true,
      initiallyCoincident: true,
      events: [{ t: 0, x, kind: 'continuous', tangent: false }],
    }
  }

  const roots: Array<{ t: number; tangent: boolean }> = []
  const A = 0.5 * alpha
  const B = u0
  const C = c0

  if (Math.abs(A) <= 0.5 * TOLERANCE.acceleration) {
    // 一次方程（含相对速度为零但间距恒定的情形）
    if (Math.abs(B) > TOLERANCE.velocity) {
      roots.push({ t: -C / B, tangent: false })
    }
  } else {
    const disc = B * B - 4 * A * C
    const discTol =
      TOLERANCE.discriminantRelative *
      Math.max(1, B * B, Math.abs(4 * A * C))
    if (disc >= -discTol) {
      if (Math.abs(disc) <= discTol) {
        // 判别式近似为零：临界接触（重根，无穿越）
        roots.push({ t: -B / (2 * A), tangent: true })
      } else {
        const sqrtD = Math.sqrt(disc)
        const t1 = (-B - sqrtD) / (2 * A)
        const t2 = (-B + sqrtD) / (2 * A)
        const nearDouble = Math.abs(t1 - t2) <= TOLERANCE.time
        if (nearDouble) {
          roots.push({ t: 0.5 * (t1 + t2), tangent: true })
        } else {
          roots.push({ t: t1, tangent: false }, { t: t2, tangent: false })
        }
      }
    }
  }

  const events: CoincidenceEvent[] = []
  for (const root of roots) {
    if (!Number.isFinite(root.t)) continue
    // 边界浮点残差允许回落至区间端点，但超出观察时段的根一律排除
    if (root.t < -TOLERANCE.time || root.t > duration + TOLERANCE.time) continue
    const t = clampTime(root.t, duration)
    const rel = relativeStateAtRaw(params, t)
    if (rel.gap > TOLERANCE.position) continue

    const kind: CoincidenceKind =
      t <= TOLERANCE.time ? 'initial' : 'discrete'
    const x = 0.5 * (
      carPosition(params.carA, t, duration) + carPosition(params.carB, t, duration)
    )
    // 去重：同一时刻的重复根只保留一条（tangent 优先保留）
    const last = events[events.length - 1]
    if (last && Math.abs(last.t - t) <= TOLERANCE.time) {
      if (root.tangent) last.tangent = true
      continue
    }
    events.push({ t, x, kind, tangent: root.tangent })
  }

  events.sort((e1, e2) => e1.t - e2.t)
  return {
    alwaysCoincident: false,
    initiallyCoincident,
    events,
  }
}

/** 与三张图像共用的双车采样序列（单车部分直接复用原模型 sampleSeries） */
export function sampleDualSeries(params: DualCarParams, samples = 240): DualCarSeries {
  const n = Math.max(2, samples)
  const sa = singleSampleSeries(toSingleParams(params.carA, params.duration), n)
  const sb = singleSampleSeries(toSingleParams(params.carB, params.duration), n)
  const xA = sa.s.map((s) => params.carA.x0 + s)
  const xB = sb.s.map((s) => params.carB.x0 + s)
  const relativePosition = xA.map((x, i) => x - xB[i])
  return {
    t: sa.t,
    xA,
    vA: sa.v,
    aA: sa.a,
    xB,
    vB: sb.v,
    aB: sb.a,
    relativePosition,
    gap: relativePosition.map(Math.abs),
  }
}
