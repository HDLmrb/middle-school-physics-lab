/**
 * 小船渡河物理核心（运动的合成与分解）。
 *
 * 参考系：河岸为地面参考系。
 *   v合 = v船相对水 + v水相对岸
 * 坐标：x 沿河流下游为正，y 垂直河岸指向对岸为正，起点为 (0, 0)。
 *   vx = u + v·sinθ，vy = v·cosθ
 *   x(t) = vx·t，y(t) = vy·t
 *   T = D / vy（仅 vy > 0），Δx = vx·T，L = |v合|·T
 * θ 为船头相对垂直河岸方向的夹角，向下游为正、向上游为负，定义域 [-90°, +90°]。
 *
 * 纯物理模块：不依赖 React、Canvas、DOM 或任何 UI 状态。
 */

import type { PlaneBounds, Vec2 } from '../../../core/kinematics2d/types'
import {
  VECTOR_EPS,
  add,
  angleOf,
  cleanZero,
  compose,
  fromBearing,
  length,
  unitOf,
} from '../../../core/kinematics2d/vector'

export type PresetId = 'shortest-time' | 'direct-opposite' | 'free'

export type UnreachableCode =
  | 'invalid-params'
  | 'no-cross-river-speed'
  | 'direct-opposite-impossible'

export interface RiverParams {
  /** 河宽 D（m），须 > 0 */
  width: number
  /** 船相对水的速度大小 v（m/s），须 >= 0 */
  boatSpeed: number
  /** 水相对河岸的速度大小 u（m/s），须 >= 0 */
  currentSpeed: number
  /** 船头相对垂直河岸的夹角 θ（度），[-90, +90] */
  headingAngleDeg: number
}

/** UI 参数建议范围；物理核心合法性校验仅要求上述严格不等式，不限制上界 */
export const LIMITS = {
  width: { min: 10, max: 200, step: 5, default: 60 },
  boatSpeed: { min: 0, max: 15, step: 0.5, default: 5 },
  currentSpeed: { min: 0, max: 15, step: 0.5, default: 3 },
  headingAngleDeg: { min: -90, max: 90, step: 1, default: 0 },
} as const

export const DEFAULT_PARAMS: Readonly<RiverParams> = Object.freeze({
  width: LIMITS.width.default,
  boatSpeed: LIMITS.boatSpeed.default,
  currentSpeed: LIMITS.currentSpeed.default,
  headingAngleDeg: LIMITS.headingAngleDeg.default,
})

export interface RiverPlan {
  params: RiverParams
  /** 输入参数是否合法；非法时所有结果为安全的零值，不产生 NaN / Infinity */
  valid: boolean
  errors: string[]
  thetaRad: number
  /** 船相对水的速度矢量 */
  vBoat: Vec2
  /** 水相对河岸的速度矢量 */
  vCurrent: Vec2
  /** 船相对河岸的合速度矢量，恒等于 vBoat + vCurrent */
  vResultant: Vec2
  /** 合速度大小 |v合| */
  resultantSpeed: number
  /** 合速度相对 +x 轴的标准数学角（弧度），零矢量时为 null */
  resultantDirectionRad: number | null
  /** 合速度单位方向矢量，零矢量时为 null */
  resultantDirectionUnit: Vec2 | null
  /** 实际航迹相对垂直河岸（+y）的偏角（度），向下游为正；零矢量时为 null */
  trackAngleDeg: number | null
  /** 船头几何朝向单位矢量（与船速大小无关） */
  headingUnit: Vec2
  /** 下游分速度 vx = u + v·sinθ */
  vx: number
  /** 横渡分速度 vy = v·cosθ */
  vy: number
  /** 能否在有限时间内到达对岸 */
  reachable: boolean
  /** 仿真总时长；不可达时为 null，绝不使用 Infinity */
  duration: number | null
  /** 渡河时间 T = D / vy（可达时） */
  crossingTime: number | null
  /** 有符号下游偏移量 Δx = vx·T（可达时；负值表示上游一侧登陆） */
  downstreamOffset: number | null
  /** 实际航程 L = |v合|·T（可达时） */
  pathLength: number | null
  /** 是否满足正对岸目标（可达且 vx = 0） */
  reachesDirectOpposite: boolean
  unreachableCode: UnreachableCode | null
  unreachableReason: string | null
  /** 供后续等比例绘制使用的显示范围 */
  bounds: PlaneBounds
}

export interface RiverState {
  /** 当前时刻（s），已限幅到 [0, duration]；不可达时恒为 0 */
  t: number
  /** 船相对河岸的位置（即相对起点的位移） */
  position: Vec2
  displacementX: number
  displacementY: number
  vBoat: Vec2
  vCurrent: Vec2
  vResultant: Vec2
  resultantSpeed: number
  resultantDirectionRad: number | null
  resultantDirectionUnit: Vec2 | null
  trackAngleDeg: number | null
  headingUnit: Vec2
  headingAngleDeg: number
  crossingTime: number | null
  downstreamOffset: number | null
  pathLength: number | null
  reachable: boolean
  reachesDirectOpposite: boolean
  unreachableCode: UnreachableCode | null
  unreachableReason: string | null
  /** 到达对岸或不可达时为 true，动画须停止 */
  finished: boolean
}

export function validateRiverParams(p: RiverParams): string[] {
  const errors: string[] = []
  if (!Number.isFinite(p.width) || p.width <= 0) errors.push('河宽须为有限正数')
  if (!Number.isFinite(p.boatSpeed) || p.boatSpeed < 0) errors.push('船速须为非负有限数')
  if (!Number.isFinite(p.currentSpeed) || p.currentSpeed < 0) errors.push('水流速度须为非负有限数')
  if (!Number.isFinite(p.headingAngleDeg) || p.headingAngleDeg < -90 || p.headingAngleDeg > 90) {
    errors.push('船头角度须在 -90° ~ +90°')
  }
  return errors
}

/**
 * 正对岸所需船头角度（度）：vx = 0 ⇒ sinθ = -u/v。
 * v > u 时返回 -arcsin(u/v)；v <= u 时物理不可达，返回 null。
 */
export function resolveDirectOppositeHeadingDeg(boatSpeed: number, currentSpeed: number): number | null {
  if (!Number.isFinite(boatSpeed) || !Number.isFinite(currentSpeed) || boatSpeed <= 0 || currentSpeed < 0) {
    return null
  }
  if (boatSpeed <= currentSpeed + VECTOR_EPS) return null
  const ratio = Math.min(1, Math.max(-1, currentSpeed / boatSpeed))
  return cleanZero((-Math.asin(ratio) * 180) / Math.PI, 1e-9)
}

/** 正对岸不可达时的物理原因；可达时返回 null */
export function resolveDirectOppositeReason(boatSpeed: number, currentSpeed: number): string | null {
  if (resolveDirectOppositeHeadingDeg(boatSpeed, currentSpeed) !== null) return null
  if (!Number.isFinite(boatSpeed) || !Number.isFinite(currentSpeed) || boatSpeed <= 0 || currentSpeed < 0) {
    return '参数不合法，无法确定正对岸航向'
  }
  if (Math.abs(boatSpeed - currentSpeed) <= VECTOR_EPS) {
    return '船速等于水流速度：完全抵消水流需船头朝正上游（θ = -90°），此时横渡分速度 vy = 0，无法在有限时间内到达正对岸'
  }
  return '船速小于水流速度：船头偏到正上游仍无法抵消水流，合速度必有下游分量，正对岸渡河不可实现'
}

/** 显示范围：无论 Δx 正负，起点、终点与正对岸参考点 (0, D) 均完整可见 */
export function computeDisplayBounds(
  params: RiverParams,
  downstreamOffset: number | null,
  vx = 0,
  vy = 0,
): PlaneBounds {
  const D = Number.isFinite(params.width) && params.width > 0 ? params.width : LIMITS.width.default
  const dx = downstreamOffset ?? 0
  const arrowPad = 0.04 * Math.hypot(vx, vy) * 0.8
  const marginX = 0.15 * D + arrowPad
  return {
    xMin: Math.min(0, dx) - marginX,
    xMax: Math.max(0, dx) + marginX,
    yMin: -0.08 * D,
    yMax: 1.12 * D,
  }
}

/** 构建解析计划；非法输入返回 valid=false 的安全计划，不抛异常 */
export function buildPlan(raw: RiverParams): RiverPlan {
  const errors = validateRiverParams(raw)
  const params: RiverParams = { ...raw }
  const thetaRad = errors.length === 0 ? (raw.headingAngleDeg * Math.PI) / 180 : 0
  const vBoat = errors.length === 0 ? fromBearing(raw.boatSpeed, thetaRad) : { x: 0, y: 0 }
  const vCurrent = errors.length === 0 ? compose(cleanZero(raw.currentSpeed), 0) : { x: 0, y: 0 }
  const vResultant = add(vBoat, vCurrent)
  const vx = cleanZero(vResultant.x)
  const vy = cleanZero(vResultant.y)
  const headingUnit = errors.length === 0 ? fromBearing(1, thetaRad) : { x: 0, y: 1 }

  const resultantSpeed = length(vResultant)
  const resultantDirectionRad = angleOf(vResultant)
  const resultantDirectionUnit = unitOf(vResultant)
  const trackAngleDeg =
    resultantDirectionRad === null ? null : cleanZero((Math.atan2(vx, vy) * 180) / Math.PI, 1e-9)

  const base: RiverPlan = {
    params,
    valid: errors.length === 0,
    errors,
    thetaRad,
    vBoat,
    vCurrent,
    vResultant,
    resultantSpeed,
    resultantDirectionRad,
    resultantDirectionUnit,
    trackAngleDeg,
    headingUnit,
    vx,
    vy,
    reachable: false,
    duration: null,
    crossingTime: null,
    downstreamOffset: null,
    pathLength: null,
    reachesDirectOpposite: false,
    unreachableCode: null,
    unreachableReason: null,
    bounds: { xMin: -9, xMax: 9, yMin: -4.8, yMax: 67.2 },
  }

  if (errors.length > 0) {
    return {
      ...base,
      unreachableCode: 'invalid-params',
      unreachableReason: `参数不合法：${errors.join('；')}`,
    }
  }

  base.bounds = computeDisplayBounds(params, null, vx, vy)

  if (vy <= VECTOR_EPS) {
    return {
      ...base,
      unreachableCode: 'no-cross-river-speed',
      unreachableReason:
        raw.boatSpeed <= VECTOR_EPS
          ? '船速为零且横渡分速度 vy = 0，船只能随水漂流，无法在有限时间内到达对岸'
          : '船头与河岸平行（|θ| = 90°），横渡分速度 vy = 0，无法在有限时间内到达对岸',
    }
  }

  const crossingTime = raw.width / vy
  const downstreamOffset = cleanZero(vx * crossingTime)
  const pathLength = resultantSpeed * crossingTime
  base.bounds = computeDisplayBounds(params, downstreamOffset, vx, vy)

  return {
    ...base,
    reachable: true,
    duration: crossingTime,
    crossingTime,
    downstreamOffset,
    pathLength,
    reachesDirectOpposite: Math.abs(vx) <= VECTOR_EPS,
  }
}

/**
 * 任意时刻状态采样：动画、轨迹、矢量与读数必须全部取自本函数与 plan。
 * 时间限幅 [0, duration]；到达对岸时精确落在 (Δx, D) 且 finished=true。
 */
export function stateAt(plan: RiverPlan, t: number): RiverState {
  const common = {
    vBoat: plan.vBoat,
    vCurrent: plan.vCurrent,
    vResultant: plan.vResultant,
    resultantSpeed: plan.resultantSpeed,
    resultantDirectionRad: plan.resultantDirectionRad,
    resultantDirectionUnit: plan.resultantDirectionUnit,
    trackAngleDeg: plan.trackAngleDeg,
    headingUnit: plan.headingUnit,
    headingAngleDeg: plan.params.headingAngleDeg,
    crossingTime: plan.crossingTime,
    downstreamOffset: plan.downstreamOffset,
    pathLength: plan.pathLength,
    reachable: plan.reachable,
    reachesDirectOpposite: plan.reachesDirectOpposite,
    unreachableCode: plan.unreachableCode,
    unreachableReason: plan.unreachableReason,
  }

  if (!plan.valid || !plan.reachable || plan.duration === null) {
    return {
      ...common,
      t: 0,
      position: { x: 0, y: 0 },
      displacementX: 0,
      displacementY: 0,
      headingAngleDeg: plan.valid ? plan.params.headingAngleDeg : 0,
      finished: true,
    }
  }

  const safeT = Number.isFinite(t) ? t : 0
  const arrived = safeT >= plan.duration - VECTOR_EPS
  if (arrived) {
    const dx = plan.downstreamOffset ?? 0
    return {
      ...common,
      t: plan.duration,
      position: { x: dx, y: plan.params.width },
      displacementX: dx,
      displacementY: plan.params.width,
      finished: true,
    }
  }

  const clamped = Math.max(0, safeT)
  const x = cleanZero(plan.vx * clamped)
  const y = cleanZero(plan.vy * clamped)
  return {
    ...common,
    t: clamped,
    position: { x, y },
    displacementX: x,
    displacementY: y,
    finished: false,
  }
}
