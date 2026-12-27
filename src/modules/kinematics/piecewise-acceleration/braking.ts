/**
 * 汽车刹车典型情景 —— 独立解析物理计算源
 *
 * 复用分阶段模型的解析思想（阶段内恒加速度、位置与速度连续、按当前时刻直接求解），
 * 但使用独立参数与约束，避免放宽通用模型的 v₀ / 阶段时长限制或允许负速度。
 *
 * 阶段一 反应：0 ≤ t < tr，a = 0，v = v₀，s = v₀·t
 * 阶段二 制动：tr ≤ t < tr + tb，a = −b，tb = v₀ / b，sb = v₀² / (2b)
 * 阶段三 停止：t ≥ tr + tb，a = 0，v = 0，s = sStop = v₀·tr + v₀² / (2b)
 *
 * 界面输入为 km/h，内部统一换算 m/s。停车后保留 BRAKE_HOLD_S 秒静止观察窗口。
 * 动画、读数与 s-t / v-t / a-t 三图全部读取本模块，不各自实现公式。
 */

import type { MotionSeries, MotionState } from './physics'
import { MIN_SPAN_M, type ViewRange } from './view'

/** 停车后静止观察时长 (s)，保证可观察「停车后位移与速度不变」 */
export const BRAKE_HOLD_S = 2

export interface BrakeParams {
  /** 初速度 (km/h)，面向学生展示；内部统一换算为 m/s */
  v0Kmh: number
  /** 驾驶员反应时间 (s)，允许 0 */
  tr: number
  /** 制动加速度大小 (m/s²)，严格 > 0；实际制动加速度为 −b */
  b: number
}

export const BRAKE_LIMITS = {
  v0Kmh: { min: 0, max: 180, step: 1 },
  tr: { min: 0, max: 5, step: 0.1 },
  b: { min: 0.5, max: 12, step: 0.1 },
} as const

export const DEFAULT_BRAKE_PARAMS: BrakeParams = {
  v0Kmh: 72,
  tr: 1,
  b: 5,
}

export type BrakePhase = 'reaction' | 'braking' | 'stopped'

export interface BrakePlan {
  params: BrakeParams
  /** 换算后的初速度 (m/s) */
  v0: number
  tr: number
  b: number
  /** 制动时间 tb = v₀ / b */
  tb: number
  /** 反应距离 sr = v₀·tr */
  sr: number
  /** 制动距离 sb = v₀² / (2b) */
  sb: number
  /** 总停车时间 tr + tb */
  tStop: number
  /** 总停车距离 sr + sb */
  sStop: number
  hold: number
  /** 仿真总时长 = tStop + hold */
  duration: number
  /** 有效阶段边界时刻（反应结束、停车时刻） */
  boundaries: number[]
  hasReaction: boolean
  hasBraking: boolean
  sMin: number
  sMax: number
  vMin: number
  vMax: number
  aMin: number
  aMax: number
}

export interface BrakeState extends MotionState {
  phase: BrakePhase
  phaseLabel: string
}

const EPS = 1e-9

export function kmhToMs(kmh: number): number {
  return kmh / 3.6
}

export function msToKmh(ms: number): number {
  return ms * 3.6
}

export function validateBrakeParams(p: BrakeParams): string[] {
  const errors: string[] = []
  if (!Number.isFinite(p.v0Kmh) || p.v0Kmh < BRAKE_LIMITS.v0Kmh.min || p.v0Kmh > BRAKE_LIMITS.v0Kmh.max) {
    errors.push(`初速度须在 ${BRAKE_LIMITS.v0Kmh.min} ~ ${BRAKE_LIMITS.v0Kmh.max} km/h 之间`)
  }
  if (!Number.isFinite(p.tr) || p.tr < BRAKE_LIMITS.tr.min || p.tr > BRAKE_LIMITS.tr.max) {
    errors.push(`反应时间须在 ${BRAKE_LIMITS.tr.min} ~ ${BRAKE_LIMITS.tr.max} s 之间`)
  }
  if (!Number.isFinite(p.b) || p.b < BRAKE_LIMITS.b.min || p.b > BRAKE_LIMITS.b.max) {
    errors.push(`制动加速度大小须在 ${BRAKE_LIMITS.b.min} ~ ${BRAKE_LIMITS.b.max} m/s² 之间`)
  }
  return errors
}

export function buildBrakePlan(params: BrakeParams): BrakePlan {
  const errors = validateBrakeParams(params)
  if (errors.length > 0) throw new Error(`参数非法：${errors.join('；')}`)
  if (params.b <= 0) throw new Error('制动加速度大小必须大于 0')

  const v0 = kmhToMs(params.v0Kmh)
  const { tr, b } = params
  const tb = v0 / b
  const sr = v0 * tr
  const sb = (v0 * v0) / (2 * b)
  const tStop = tr + tb
  const sStop = sr + sb
  const duration = tStop + BRAKE_HOLD_S
  const hasReaction = tr > EPS
  const hasBraking = tb > EPS

  const boundaries: number[] = []
  if (hasReaction && hasBraking) boundaries.push(tr)
  if (tStop > EPS && tStop < duration - EPS) boundaries.push(tStop)

  return {
    params: { v0Kmh: params.v0Kmh, tr, b },
    v0,
    tr,
    b,
    tb,
    sr,
    sb,
    tStop,
    sStop,
    hold: BRAKE_HOLD_S,
    duration,
    boundaries,
    hasReaction,
    hasBraking,
    sMin: 0,
    sMax: sStop,
    vMin: 0,
    vMax: v0,
    aMin: hasBraking ? -b : 0,
    aMax: 0,
  }
}

/** 任意时刻的解析状态；停车后严格保持静止，不产生负速度或倒车 */
export function brakeStateAt(plan: BrakePlan, t: number): BrakeState {
  const tt = Math.max(0, Math.min(plan.duration, t))
  const { tr, tStop, v0, b, sr, sStop } = plan

  if (plan.hasReaction && tt < tr - EPS) {
    const s = Math.min(sr, Math.max(0, v0 * tt))
    return {
      t: tt, s, v: v0, a: 0, path: s, stageIndex: 0,
      phase: 'reaction', phaseLabel: '反应阶段',
    }
  }
  if (plan.hasBraking && tt < tStop - EPS) {
    const tau = tt - tr
    const v = Math.max(0, v0 - b * tau)
    // 用 v₀² − v² 形式保证单调且不会越过最终停车位置
    const s = Math.min(sStop, Math.max(sr, sr + (v0 * v0 - v * v) / (2 * b)))
    return {
      t: tt, s, v, a: -b, path: s, stageIndex: 1,
      phase: 'braking', phaseLabel: '制动阶段',
    }
  }
  return {
    t: tt, s: sStop, v: 0, a: 0, path: sStop, stageIndex: 2,
    phase: 'stopped', phaseLabel: '停止阶段',
  }
}

/** 三图共用采样序列：边界处附加加速度阶跃点（左值 + 右值） */
export function sampleBrakeSeries(plan: BrakePlan, pointsPerSecond = 24): MotionSeries {
  const t: number[] = []
  const s: number[] = []
  const v: number[] = []
  const a: number[] = []

  const push = (tt: number, accelOverride?: number) => {
    const st = brakeStateAt(plan, tt)
    t.push(tt)
    s.push(st.s)
    v.push(st.v)
    a.push(accelOverride === undefined ? st.a : accelOverride)
  }

  const segments = [
    { t0: 0, t1: plan.tr, active: plan.hasReaction },
    { t0: plan.tr, t1: plan.tStop, active: plan.hasBraking },
    { t0: plan.tStop, t1: plan.duration, active: true },
  ]

  let started = false
  segments.forEach((seg, index) => {
    if (!seg.active) return
    const dur = seg.t1 - seg.t0
    if (dur <= EPS) return
    const segAccel = index === 1 ? -plan.b : 0
    const n = Math.max(16, Math.ceil(dur * pointsPerSecond))
    const first = started ? 1 : 0
    started = true
    for (let j = first; j <= n; j++) {
      push(seg.t0 + (dur * j) / n, segAccel)
    }
    // 进入下一有效阶段时添加加速度阶跃点（同一时刻的左值 + 右值）
    const next = segments[index + 1]
    if (next && next.active) {
      const nextAccel = next === segments[1] ? -plan.b : 0
      if (Math.abs(nextAccel - a[a.length - 1]) > EPS) {
        push(seg.t1, nextAccel)
      }
    }
  })

  return {
    t, s, v, a,
    boundaries: plan.boundaries,
    duration: plan.duration,
    sMin: plan.sMin,
    sMax: plan.sMax,
    vMin: plan.vMin,
    vMax: plan.vMax,
    aMin: plan.aMin,
    aMax: plan.aMax,
  }
}

/** 刹车轨道的目标显示范围：包含起点 0 与最终停车位置 */
export function brakeViewRange(plan: BrakePlan): ViewRange {
  const span = Math.max(plan.sStop, MIN_SPAN_M)
  const pad = span * 0.08
  return { min: -pad, max: plan.sStop + pad }
}
