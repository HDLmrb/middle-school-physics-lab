/**
 * 抛体运动统一物理核心（平抛与斜抛共用一条计算路径）。
 *
 * 坐标约定：x 水平向右为正，y 竖直向上为正，地面 y = 0，初始位置 (0, h)。
 * 重力加速度大小 g > 0，方向由公式中的负号体现，a = (0, -g)。
 * 初速度 v0 与发射角 θ ∈ [0°, 90°]（相对水平向上）：
 *   v0x = v0·cosθ，v0y = v0·sinθ
 *   x(t) = v0x·t，y(t) = h + v0y·t − ½·g·t²
 *   vx(t) = v0x，vy(t) = v0y − g·t，v(t) = √(vx² + vy²)
 * 落地时间取 y(t) = 0 的正根 tLand = (v0y + √(v0y² + 2gh)) / g。
 * 水平射程 L = v0x·tLand；等高射程 R = v0²·sin(2θ)/g 仅当 h === 0 时给出。
 *
 * 纯物理模块：仅依赖 kinematics2d 的类型与向量容差工具，
 * 不依赖 React、Canvas、DOM 或任何 UI 状态；非法输入与数值溢出均安全降级，不抛异常。
 */

import type { PlaneBounds, Vec2 } from '../../../core/kinematics2d/types'
import { cleanZero, VECTOR_EPS } from '../../../core/kinematics2d/vector'

export type ProjectileMode = 'horizontal' | 'oblique'

export interface ProjectileParams {
  /** 模式：平抛锁定 θ = 0°；斜抛 θ ∈ [0°, 90°] */
  mode: ProjectileMode
  /** 初速度大小 v0（m/s），有限且 >= 0 */
  v0: number
  /** 相对水平向上发射角 θ（°），有限且 [0, 90]；horizontal 模式须为 0 */
  angleDeg: number
  /** 初始高度 h（m），有限且 >= 0，地面为 y = 0 */
  h: number
  /** 重力加速度大小 g（m/s²），有限且 > 0 */
  g: number
}

export interface ApexInfo {
  /** 最高点时刻（s） */
  t: number
  /** 最高点水平坐标（m） */
  x: number
  /** 最高点相对地面的竖直位置 y（m） */
  y: number
  /** 最高点相对发射点的竖直位移 Δy = y − h（m） */
  deltaY: number
  /** 最高点水平分速度（m/s）；θ = 90° 时为 0，其余斜抛通常不为 0 */
  vx: number
  /** 最高点竖直分速度恒为 0 */
  vy: 0
  /** 最高点合速度大小（m/s）；仅 θ = 90° 时为 0 */
  speed: number
}

export interface ProjectilePlan {
  params: ProjectileParams
  /** 输入与全部中间计算是否安全有效；非法或溢出时为 false */
  valid: boolean
  /** 非法原因；合法时为空数组 */
  errors: string[]
  thetaRad: number
  v0x: number
  v0y: number
  /** 发射点 (0, h)；非法时为 (0, 0) */
  launch: Vec2
  /** 落地点 (L, 0)；非法时为 (0, 0) */
  land: Vec2
  /** 落地时间正根；非法或溢出时为 null，绝不使用 Infinity */
  landingTime: number | null
  /** 仿真时长；非法时为 0 */
  duration: number
  /** 初始时刻即在地面且无竖直初速度（h === 0 且 v0y === 0） */
  landedAtStart: boolean
  /** 水平射程 L = v0x·tLand；非法时为 null */
  range: number | null
  /** 等高射程 v0²·sin(2θ)/g；仅 h === 0 且合法时提供，否则为 null */
  equalHeightRange: number | null
  /** 是否严格满足等高条件 h === 0 */
  equalHeightApplicable: boolean
  /**
   * 高于发射点的最高点；仅 θ > 0° 且 v0y > 0 时存在。
   * θ = 0°（含平抛）为 null；θ = 90° 时 vx = 0、vy = 0、speed = 0。
   */
  apex: ApexInfo | null
  /** 落地前瞬时水平速度 */
  landingVx: number
  /** 落地前瞬时竖直速度（非正） */
  landingVy: number
  /** 落地前合速度大小 */
  landingSpeed: number
  /** 供等比例绘制使用的显示范围，始终为有限边界 */
  bounds: PlaneBounds
}

export interface ProjectileState {
  /** 当前时刻（s），限幅到 [0, duration] */
  t: number
  /** 位置 (x, y)，y 相对地面 */
  position: Vec2
  /** 相对发射点的位移 (x, Δy)，与 position 严格区分 */
  displacement: Vec2
  x: number
  /** 相对地面的竖直位置 y（m） */
  y: number
  /** 相对发射点的竖直位移 Δy = y − h（m） */
  deltaY: number
  vx: number
  vy: number
  speed: number
  /** 恒为 (0, -g)；非法时为 (0, 0) */
  acceleration: Vec2
  phase: 'flight' | 'landed' | 'invalid'
  finished: boolean
}

export interface ProjectileSeries {
  t: number[]
  x: number[]
  y: number[]
  deltaY: number[]
  vx: number[]
  vy: number[]
  speed: number[]
  plan: ProjectilePlan
}

/** UI 滑块建议范围；物理核心合法性校验仅要求定义域，不限制上界 */
export const LIMITS = {
  v0: { min: 0, max: 40, step: 0.5, default: 20 },
  angleDeg: { min: 0, max: 90, step: 1, default: 45 },
  h: { min: 0, max: 50, step: 0.5, default: 20 },
  g: { min: 1, max: 20, step: 0.1, default: 9.8 },
} as const

export const DEFAULT_PARAMS: Readonly<ProjectileParams> = Object.freeze({
  mode: 'oblique',
  v0: LIMITS.v0.default,
  angleDeg: LIMITS.angleDeg.default,
  h: LIMITS.h.default,
  g: LIMITS.g.default,
})

/** 容差：用于判定数值近零与落地时刻，仅作浮点误差处理，不用于等高判定 */
const EPS = VECTOR_EPS
const SAFE_BOUNDS: Readonly<PlaneBounds> = Object.freeze({
  xMin: -2,
  xMax: 2,
  yMin: -1,
  yMax: 3,
})
const MAX_SERIES_POINTS = 2000

/** 内部数值异常：仅在 buildPlan / stateAt 内部捕获，绝不向调用方抛出 */
class NumericalFailure extends Error {}

function requireFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new NumericalFailure(`计算溢出或产生非有限值：${label}`)
  return value
}

export function validateProjectileParams(p: ProjectileParams): string[] {
  const errors: string[] = []
  if (p.mode !== 'horizontal' && p.mode !== 'oblique') {
    errors.push('模式须为 horizontal 或 oblique')
  }
  if (!Number.isFinite(p.v0) || p.v0 < 0) errors.push('初速度 v0 须为非负有限数')
  if (!Number.isFinite(p.angleDeg) || p.angleDeg < 0 || p.angleDeg > 90) {
    errors.push('发射角 θ 须在 0° ~ 90°')
  }
  if (p.mode === 'horizontal' && Number.isFinite(p.angleDeg) && p.angleDeg !== 0) {
    errors.push('平抛模式发射角 θ 须为 0°')
  }
  if (!Number.isFinite(p.h) || p.h < 0) errors.push('初始高度 h 须为非负有限数')
  if (!Number.isFinite(p.g) || p.g <= 0) errors.push('重力加速度大小 g 须为有限正数')
  return errors
}

function invalidPlan(params: ProjectileParams, errors: string[]): ProjectilePlan {
  return {
    params: { ...params },
    valid: false,
    errors,
    thetaRad: 0,
    v0x: 0,
    v0y: 0,
    launch: { x: 0, y: 0 },
    land: { x: 0, y: 0 },
    landingTime: null,
    duration: 0,
    landedAtStart: true,
    range: null,
    equalHeightRange: null,
    equalHeightApplicable: false,
    apex: null,
    landingVx: 0,
    landingVy: 0,
    landingSpeed: 0,
    bounds: { ...SAFE_BOUNDS },
  }
}

/** 显示边界：纳入发射点、落地点、最高点、地面原点与矢量余量，且全部有限 */
export function computeDisplayBounds(plan: ProjectilePlan): PlaneBounds {
  const h = requireFinite(plan.params.h, '初始高度 h')
  const range = requireFinite(plan.range ?? 0, '水平射程 L')
  const apexX = plan.apex ? requireFinite(plan.apex.x, '最高点 x') : 0
  const apexY = plan.apex ? requireFinite(plan.apex.y, '最高点 y') : 0

  const maxX = Math.max(0, range, apexX)
  const maxY = Math.max(0, h, apexY)
  const ref = Math.max(maxX, maxY, 1)
  const marginX = requireFinite(Math.max(1, ref * 0.12), '显示边界横向余量')
  const marginTop = requireFinite(Math.max(1.2, maxY * 0.14), '显示边界上方余量')
  const marginBottom = requireFinite(Math.max(0.8, maxY * 0.08), '显示边界下方余量')

  const bounds: PlaneBounds = {
    xMin: requireFinite(Math.min(0, apexX) - marginX, 'bounds.xMin'),
    xMax: requireFinite(maxX + marginX, 'bounds.xMax'),
    yMin: requireFinite(-marginBottom, 'bounds.yMin'),
    yMax: requireFinite(maxY + marginTop, 'bounds.yMax'),
  }
  if (bounds.xMax <= bounds.xMin || bounds.yMax <= bounds.yMin) {
    throw new NumericalFailure('显示边界跨度非正')
  }
  return bounds
}

function computeValidPlan(params: ProjectileParams): ProjectilePlan {
  const { v0, h, g } = params
  // horizontal 模式在校验阶段已确保 angleDeg === 0，两条路径共享以下全部公式
  const thetaRad = params.mode === 'horizontal' ? 0 : (params.angleDeg * Math.PI) / 180
  requireFinite(thetaRad, '发射角弧度')

  const v0x = cleanZero(requireFinite(v0 * Math.cos(thetaRad), '初速度水平分量 v0x'))
  const v0y = cleanZero(requireFinite(v0 * Math.sin(thetaRad), '初速度竖直分量 v0y'))
  const v0Sq = requireFinite(v0 * v0, 'v0²')

  // y(t) = 0 ⇒ ½·g·t² − v0y·t − h = 0，取正根
  const disc = requireFinite(v0y * v0y + 2 * g * h, '落地时间判别式 v0y² + 2gh')
  if (disc < 0) throw new NumericalFailure('落地时间判别式为负')
  const sqrtDisc = requireFinite(Math.sqrt(disc), '判别式平方根')
  const landingTime = requireFinite(requireFinite(v0y + sqrtDisc, '落地时间分子') / g, '落地时间 tLand')
  if (landingTime < 0) throw new NumericalFailure('落地时间为负')

  const range = cleanZero(requireFinite(v0x * landingTime, '水平射程 L'))
  const landedAtStart = landingTime <= EPS
  // 等高射程严格仅在 h === 0 时提供，不使用近似零阈值
  const equalHeightApplicable = h === 0
  const equalHeightRange = equalHeightApplicable
    ? cleanZero(requireFinite((v0Sq * Math.sin(2 * thetaRad)) / g, '等高射程 R'))
    : null

  // 最高点：θ > 0° 且 v0y > 0 时存在；θ = 0°（含平抛）为 null
  let apex: ApexInfo | null = null
  if (v0y > EPS) {
    const tApex = requireFinite(v0y / g, '最高点时刻 tApex')
    const xApex = cleanZero(requireFinite(v0x * tApex, '最高点 x'))
    const deltaYApex = requireFinite((v0y * v0y) / (2 * g), '最高点相对发射点位移 Δy')
    const yApex = requireFinite(h + deltaYApex, '最高点 y')
    const apexSpeed = requireFinite(Math.hypot(v0x, 0), '最高点合速度')
    apex = {
      t: tApex,
      x: xApex,
      y: yApex,
      deltaY: cleanZero(deltaYApex),
      vx: v0x,
      vy: 0,
      speed: apexSpeed,
    }
  }

  const landingVx = v0x
  const landingVy = cleanZero(requireFinite(-sqrtDisc, '落地前竖直速度'))
  const landingSpeed = requireFinite(Math.hypot(landingVx, landingVy), '落地前合速度')

  const plan: ProjectilePlan = {
    params: { ...params },
    valid: true,
    errors: [],
    thetaRad,
    v0x,
    v0y,
    launch: { x: 0, y: requireFinite(h, '发射点 y') },
    land: { x: range, y: 0 },
    landingTime,
    duration: landedAtStart ? 0 : landingTime,
    landedAtStart,
    range,
    equalHeightRange,
    equalHeightApplicable,
    apex,
    landingVx,
    landingVy,
    landingSpeed,
    bounds: SAFE_BOUNDS,
  }
  plan.bounds = computeDisplayBounds(plan)
  assertPlanFinite(plan)
  return plan
}

/** 出口守卫：合法计划的所有数值字段必须有限，杜绝任何 NaN / Infinity 外泄 */
function assertPlanFinite(plan: ProjectilePlan): void {
  const numeric = [
    plan.thetaRad, plan.v0x, plan.v0y,
    plan.launch.x, plan.launch.y, plan.land.x, plan.land.y,
    plan.landingTime ?? 0, plan.duration, plan.range ?? 0,
    plan.equalHeightRange ?? 0, plan.landingVx, plan.landingVy, plan.landingSpeed,
    plan.bounds.xMin, plan.bounds.xMax, plan.bounds.yMin, plan.bounds.yMax,
  ]
  if (plan.apex) {
    numeric.push(plan.apex.t, plan.apex.x, plan.apex.y, plan.apex.deltaY, plan.apex.vx, plan.apex.speed)
  }
  for (const v of numeric) requireFinite(v, '计划输出字段')
}

export function buildPlan(raw: ProjectileParams): ProjectilePlan {
  const params: ProjectileParams = { ...raw }
  const errors = validateProjectileParams(params)
  if (errors.length > 0) return invalidPlan(params, errors)
  try {
    return computeValidPlan(params)
  } catch (err) {
    const reason = err instanceof NumericalFailure ? err.message : '计算过程出现数值异常'
    return invalidPlan(params, [`参数合法但计算溢出或数值异常：${reason}`])
  }
}

function invalidState(): ProjectileState {
  return {
    t: 0,
    position: { x: 0, y: 0 },
    displacement: { x: 0, y: 0 },
    x: 0,
    y: 0,
    deltaY: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    acceleration: { x: 0, y: 0 },
    phase: 'invalid',
    finished: true,
  }
}

/**
 * 任意时刻状态采样：动画、轨迹、矢量、辅助区与四图必须全部取自本函数与 plan。
 * 时间限幅 [0, duration]；落地后保持落地状态，不穿地、不反弹。
 */
export function stateAt(plan: ProjectilePlan, t: number): ProjectileState {
  if (!plan.valid || plan.landingTime === null) return invalidState()
  const { h, g } = plan.params
  try {
    const safeT = Number.isFinite(t) ? t : 0
    const landed = plan.landedAtStart || safeT >= plan.landingTime - EPS
    if (landed) {
      return {
        t: plan.duration,
        position: { x: plan.range ?? 0, y: 0 },
        displacement: { x: plan.range ?? 0, y: cleanZero(-h) },
        x: plan.range ?? 0,
        y: 0,
        deltaY: cleanZero(-h),
        vx: plan.landingVx,
        vy: plan.landingVy,
        speed: plan.landingSpeed,
        acceleration: { x: 0, y: -g },
        phase: 'landed',
        finished: true,
      }
    }
    const clamped = Math.max(0, safeT)
    const x = cleanZero(requireFinite(plan.v0x * clamped, '状态 x'))
    const rawY = requireFinite(h + plan.v0y * clamped - 0.5 * g * clamped * clamped, '状态 y')
    const y = Math.max(0, cleanZero(rawY))
    const deltaY = cleanZero(requireFinite(y - h, '状态 Δy'))
    const vx = plan.v0x
    const vy = cleanZero(requireFinite(plan.v0y - g * clamped, '状态 vy'))
    const speed = requireFinite(Math.hypot(vx, vy), '状态合速度')
    const acceleration = { x: 0, y: requireFinite(-g, '加速度 ay') }
    return {
      t: requireFinite(clamped, '状态 t'),
      position: { x, y },
      displacement: { x, y: deltaY },
      x,
      y,
      deltaY,
      vx,
      vy,
      speed,
      acceleration,
      phase: 'flight',
      finished: false,
    }
  } catch {
    return invalidState()
  }
}

/**
 * 统一样本序列：等分时间点 + 最高点与落地关键时刻，去重后逐点由 stateAt 解析计算。
 * 非法计划返回空序列；点数上限防止极端时长引发内存或计算风险。
 */
export function sampleSeries(plan: ProjectilePlan, pointsPerSecond = 60): ProjectileSeries {
  const series: ProjectileSeries = {
    t: [], x: [], y: [], deltaY: [], vx: [], vy: [], speed: [], plan,
  }
  if (!plan.valid || plan.landingTime === null) return series
  const pps = Number.isFinite(pointsPerSecond) && pointsPerSecond > 0 ? pointsPerSecond : 60
  const duration = plan.duration
  const count = Math.min(MAX_SERIES_POINTS, Math.max(24, Math.ceil(duration * pps)))
  if (!Number.isFinite(count) || count <= 0) return series

  const times: number[] = []
  for (let i = 0; i <= count; i++) times.push((duration * i) / count)
  if (plan.apex !== null && duration > EPS) times.push(plan.apex.t)
  if (duration > EPS) times.push(duration)
  const sorted = times.sort((a, b) => a - b)
  const unique: number[] = []
  for (const t of sorted) {
    if (!Number.isFinite(t)) return {
      t: [], x: [], y: [], deltaY: [], vx: [], vy: [], speed: [], plan,
    }
    if (unique.length > 0 && Math.abs(t - unique[unique.length - 1]) < 1e-6) continue
    unique.push(t)
  }

  for (const t of unique) {
    const st = stateAt(plan, t)
    if (
      st.phase === 'invalid' || ![
        st.t, st.x, st.y, st.deltaY, st.vx, st.vy, st.speed,
      ].every(Number.isFinite)
    ) {
      return { t: [], x: [], y: [], deltaY: [], vx: [], vy: [], speed: [], plan }
    }
    series.t.push(st.t)
    series.x.push(st.x)
    series.y.push(st.y)
    series.deltaY.push(st.deltaY)
    series.vx.push(st.vx)
    series.vy.push(st.vy)
    series.speed.push(st.speed)
  }
  return series
}

/**
 * 解析轨迹方程 y = h + x·tanθ − g·x²/(2·v0x²)。
 * θ = 90° 或非法计划（v0x ≈ 0）时返回 null，避免 cosθ = 0 除零；
 * 预测轨迹绘制应统一使用参数式 x(t), y(t)。
 */
export function trajectoryYAtX(plan: ProjectilePlan, x: number): number | null {
  if (!plan.valid || Math.abs(plan.v0x) <= EPS || !Number.isFinite(x)) return null
  try {
    const h = plan.params.h
    const g = plan.params.g
    const tanTheta = requireFinite(Math.tan(plan.thetaRad), 'tanθ')
    const denom = requireFinite(2 * plan.v0x * plan.v0x, '轨迹方程分母')
    return cleanZero(requireFinite(h + x * tanTheta - (g * x * x) / denom, '轨迹方程 y(x)'))
  } catch {
    return null
  }
}
