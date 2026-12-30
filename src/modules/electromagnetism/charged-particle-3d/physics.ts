/**
 * 匀强磁场中的带电粒子三维运动 —— 物理计算核心（最小测试版）。
 *
 * 物理模型：
 * - 右手系：X 向右、Y 向上、Z 指向观察者；匀强磁场 B = (0, B, 0) 沿 +Y。
 * - 电荷量 q = +1 C，质量 m = 1 kg；无重力、无空气阻力、无电场。
 * - 洛伦兹力 F = q (v × B) = (-qB vz, 0, qB vx)，恒垂直于 v，故速率守恒。
 * - 令 ω = qB / m，初速度分解为 v⊥ = v0 sinα（沿 +X）、v∥ = v0 cosα（沿 +Y）：
 *     vx(t) = v⊥ cos(ωt) - 0·sin(ωt) = v⊥ cos(ωt)
 *     vz(t) = v⊥ sin(ωt)
 *     x(t)  = (v⊥ / ω) sin(ωt)
 *     z(t)  = (v⊥ / ω) (1 - cos(ωt))
 *     y(t)  = y0 + v∥ t
 *   其中 y0 = -v∥ · duration / 2 使螺旋轨迹关于 y = 0 居中。
 * - α = 90° 时 v∥ = 0，轨迹为 XZ 平面内的圆；α < 90° 时为绕 +Y 的螺旋线。
 *
 * 本文件不依赖 React、Three.js 或任何 DOM API，便于独立测试与跨学科复用。
 */

export type Vec3 = [number, number, number]

export interface ParticleParams {
  /** 初速度大小 v0（m/s） */
  speed: number
  /** 初速度与磁场 +Y 的夹角 α（度），90° 为纯垂直入射 */
  angleDeg: number
  /** 磁感应强度 B（T），沿 +Y */
  magneticField: number
}

export interface ParticleLimits {
  speed: { min: number; max: number }
  angleDeg: { min: number; max: number }
  magneticField: { min: number; max: number }
}

export const CHARGE = 1 // C
export const MASS = 1 // kg
export const PERIODS = 2 // 模拟总时长为 2 个回旋周期

export const LIMITS: ParticleLimits = {
  speed: { min: 2, max: 4 },
  angleDeg: { min: 75, max: 90 },
  magneticField: { min: 1, max: 2.5 },
}

export const DEFAULT_PARAMS: ParticleParams = {
  speed: 3,
  angleDeg: 90,
  magneticField: 1.5,
}

export const HELICAL_PRESET: ParticleParams = {
  speed: 3,
  angleDeg: 78,
  magneticField: 1.5,
}

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export function validateParticleParams(params: ParticleParams): ValidationResult {
  const errors: string[] = []
  const keys = ['speed', 'angleDeg', 'magneticField'] as const
  for (const key of keys) {
    const value = params[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(`参数 ${key} 必须为有限数值`)
      continue
    }
    const range = LIMITS[key]
    if (value < range.min || value > range.max) {
      errors.push(`参数 ${key} 超出允许范围 [${range.min}, ${range.max}]`)
    }
  }
  return { valid: errors.length === 0, errors }
}

export interface ParticlePlan {
  params: ParticleParams
  omega: number
  vPerp: number
  vPar: number
  radius: number
  period: number
  duration: number
  startY: number
  pitch: number
  /** 回旋圆心在 XZ 平面的坐标 */
  centerXZ: [number, number]
  bounds: { min: Vec3; max: Vec3; suggestedDistance: number }
}

export interface ParticleState {
  t: number
  position: Vec3
  velocity: Vec3
  force: Vec3
  speed: number
  /** 到回旋轴的径向距离（圆周/螺旋半径） */
  radialDistance: number
}

export function crossProduct(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

export function buildPlan(params: ParticleParams): ParticlePlan {
  const check = validateParticleParams(params)
  if (!check.valid) {
    throw new Error(`粒子参数非法：${check.errors.join('；')}`)
  }
  const rad = (params.angleDeg * Math.PI) / 180
  const vPerp = params.speed * Math.sin(rad)
  // α = 90° 时为纯垂直入射，消除 cos(π/2) 的浮点残差
  const rawVPar = params.speed * Math.cos(rad)
  const vPar = Math.abs(rawVPar) < 1e-12 ? 0 : rawVPar
  const omega = (CHARGE * params.magneticField) / MASS
  const radius = vPerp / omega
  const period = (2 * Math.PI) / omega
  const duration = PERIODS * period
  const startY = -0.5 * vPar * duration
  const pitch = vPar * period
  const centerXZ: [number, number] = [0, radius]

  const halfHeight = Math.abs(vPar * duration) / 2
  const min: Vec3 = [-radius, -halfHeight, 0]
  const max: Vec3 = [radius, halfHeight, 2 * radius]
  const extent = Math.max(2 * radius, 2 * halfHeight, 4)
  const suggestedDistance = Math.min(30, Math.max(14, extent * 1.65))

  return {
    params: { ...params },
    omega,
    vPerp,
    vPar,
    radius,
    period,
    duration,
    startY,
    pitch,
    centerXZ,
    bounds: { min, max, suggestedDistance },
  }
}

/** 由真实物理方程求任意时刻的位置、速度与洛伦兹力 */
export function stateAt(plan: ParticlePlan, t: number): ParticleState {
  const { omega, vPerp, vPar, radius, startY } = plan
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0
  const phase = omega * safeT
  const sin = Math.sin(phase)
  const cos = Math.cos(phase)

  const position: Vec3 = [radius * sin, startY + vPar * safeT, radius * (1 - cos)]
  const velocity: Vec3 = [vPerp * cos, vPar, vPerp * sin]
  const B: Vec3 = [0, plan.params.magneticField, 0]
  const rawForce = crossProduct(velocity, B)
  const force: Vec3 = [
    CHARGE * rawForce[0],
    CHARGE * rawForce[1],
    CHARGE * rawForce[2],
  ]
  const speed = Math.hypot(velocity[0], velocity[1], velocity[2])
  const dx = position[0] - plan.centerXZ[0]
  const dz = position[2] - plan.centerXZ[1]
  const radialDistance = Math.hypot(dx, dz)

  return { t: safeT, position, velocity, force, speed, radialDistance }
}

/** 按物理状态采样轨迹（非人为绘制固定螺旋线） */
export function sampleTrajectory(plan: ParticlePlan, count = 240): Vec3[] {
  const n = Math.max(2, Math.floor(count))
  const result: Vec3[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * plan.duration
    result.push(stateAt(plan, t).position)
  }
  return result
}

export function computeDisplayBounds(plan: ParticlePlan): ParticlePlan['bounds'] {
  return plan.bounds
}
