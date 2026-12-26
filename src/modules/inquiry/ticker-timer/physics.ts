/**
 * 打点计时器虚拟实验模块 —— 物理计算唯一公式源
 *
 * 依据：《打点计时器完整虚拟实验模块：阶段 A+B 坐标映射专项核实 V1.5》
 * 与《阶段 A+B 审核修订补充 V1.2（精简版）》第五节。
 *
 * 公式索引：
 *   T_dot = 1 / f                                         （打点周期）
 *   t_n   = n · T_dot                                     （第 n 个打点时刻）
 *   Δt    = k · T_dot                                     （计数点时间间隔）
 *   x_car(t) = x₀ + v₀·t + ½·a·t²                          （理论解析位置）
 *   v(t)     = v₀ + a·t,  a(t) = a                         （理论瞬时速度、加速度）
 *   ℓ(t) = X_car(t) − X_T,  ξ_n = ℓ(t_n)                   （纸带材料坐标）
 *   d_n  = |ξ_n − ξ_0| = |Δℓ_n| = |Δx_car,n|               （刻度尺非负读数）
 *   Δξ_n = ξ_n − ξ_0,  Δx_car,n = Δξ_n                     （反向边界，带符号）
 *   x_car,n = x_car,0 + μ·d_n（仅单向；标准装置远离计时器 μ = +1）
 *   Δx_j = x_j − x_{j−1},  ΔL_j = |Δx_j|,  L_j = L_{j−1} + |Δx_j|
 *   v̄_j = Δx_j / Δt
 *   v_est,j = (x_{j+1} − x_{j−1}) / (2·Δt)                  （中间时刻速度估算值）
 *   v_fit(t) = v_(0,fit) + a_fit·t                         （最小二乘：a_fit 斜率，v_(0,fit) 截距）
 */

import type {
  EstimatedVelocityPoint,
  KinematicParams,
  LinearFit,
  MappingRule,
  MotionDirectionCheck,
  TheoryState,
} from './types'

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

/** 边界接触浮点容差（ℓ = 0 视为恰好到达打点位置） */
export const BOUNDARY_EPS = 1e-9

/** 打点周期 T_dot = 1 / f（s） */
export function dotPeriod(frequencyHz: number): number {
  if (!isFiniteNumber(frequencyHz) || frequencyHz <= 0) {
    throw new RangeError(`打点频率必须为正有限数，实际：${String(frequencyHz)}`)
  }
  const period = 1 / frequencyHz
  if (!Number.isFinite(period)) {
    throw new RangeError(`打点周期溢出，频率：${frequencyHz}`)
  }
  return period
}

/** 第 n 个打点时刻 t_n = n · T_dot（s） */
export function dotTime(index: number, frequencyHz: number): number {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`打点序号必须为非负整数，实际：${String(index)}`)
  }
  return index * dotPeriod(frequencyHz)
}

/** 计数点时间间隔 Δt = k · T_dot（s） */
export function countDeltaT(countIntervalPeriods: number, frequencyHz: number): number {
  if (!Number.isInteger(countIntervalPeriods) || countIntervalPeriods < 1) {
    throw new RangeError(`计数点间隔 k 必须为正整数，实际：${String(countIntervalPeriods)}`)
  }
  return countIntervalPeriods * dotPeriod(frequencyHz)
}

/**
 * 全区间 [0, duration] 纸带长度 ℓ(t) 的最小值（纯算术，调用前须已校验参数有限性）
 * ℓ(t) = ℓ₀ + v₀·t + ½·a·t²，为二次曲线：极值只可能在端点或 v(t)=0（即 −v₀/a）处。
 */
export function minTapeLength(params: KinematicParams): number {
  const ell0 = params.x0 - params.timerPosX
  const candidates = [
    ell0,
    ell0 + params.v0 * params.duration + 0.5 * params.a * params.duration * params.duration,
  ]
  if (params.a !== 0) {
    const tExtreme = -params.v0 / params.a
    if (tExtreme > 0 && tExtreme < params.duration) {
      candidates.push(ell0 + params.v0 * tExtreme + 0.5 * params.a * tExtreme * tExtreme)
    }
  }
  return Math.min(...candidates)
}

/**
 * 检查匀变速 v(t) = v₀ + a·t 在 [0, duration] 内是否发生速度过零/方向改变
 * 全程静止（v₀=0 且 a=0，或 duration=0）无运动方向，不判为有效单向运动。
 */
export function checkDirectionChange(params: KinematicParams): MotionDirectionCheck {
  assertParams(params)
  if (params.duration === 0 || (params.v0 === 0 && params.a === 0)) {
    return { zeroCrossingTime: null, oneWay: false }
  }
  if (params.a === 0) {
    return { zeroCrossingTime: null, oneWay: true }
  }
  const tZero = -params.v0 / params.a
  if (tZero > BOUNDARY_EPS && tZero <= params.duration + BOUNDARY_EPS) {
    return { zeroCrossingTime: Math.min(tZero, params.duration), oneWay: false }
  }
  return { zeroCrossingTime: null, oneWay: true }
}

/**
 * 校验解析参数、标准装置几何前提及全区间纸带长度有效性（ℓ(t) ≥ 0）
 * 仅检查 ℓ(0) > 0 不足以保证全程有效，故对 [0, duration] 求 ℓ(t) 最小值（含内部极值）。
 */
export function assertParams(params: KinematicParams): void {
  if (!isFiniteNumber(params.x0) || !isFiniteNumber(params.v0) || !isFiniteNumber(params.a)) {
    throw new RangeError('x₀、v₀、a 必须为有限数')
  }
  if (!isFiniteNumber(params.duration) || params.duration < 0) {
    throw new RangeError(`仿真时长必须为非负有限数，实际：${String(params.duration)}`)
  }
  if (!isFiniteNumber(params.timerPosX) || !isFiniteNumber(params.carStartX)) {
    throw new RangeError('X_T 与 X_car(0) 必须为有限数')
  }
  if (Math.abs(params.carStartX - params.x0) > 1e-12) {
    throw new RangeError('标准装置要求 x₀ 与 X_car(0) 一致（车端固定于小车）')
  }
  if (params.carStartX <= params.timerPosX) {
    throw new RangeError('标准装置要求小车起点位于固定打点位置正方向一侧，即 X_car(0) > X_T')
  }
  if (params.positiveDirection !== 'away-from-timer' && params.positiveDirection !== 'toward-timer') {
    throw new RangeError('小车正方向必须为 away-from-timer 或 toward-timer')
  }
  if (typeof params.oneWay !== 'boolean') {
    throw new RangeError('oneWay 必须显式声明测量期间是否单向运动')
  }
  dotPeriod(params.frequencyHz)
  countDeltaT(params.countIntervalPeriods, params.frequencyHz)
  const minEll = minTapeLength(params)
  if (minEll < -BOUNDARY_EPS) {
    throw new RangeError(
      `轨迹使纸带长度 ℓ(t) 在区间内部变为负值（最小值 ${minEll} m），违反 ℓ(t) ≥ 0`,
    )
  }
}

/**
 * 区间中点速度符号，表示单向运动在长木板参考系中的实际方向
 * （+1 远离计时器、−1 靠近计时器、0 静止或反向无单一方向）
 */
export function travelDirectionSign(params: KinematicParams): -1 | 0 | 1 {
  if (params.duration === 0) return 0
  const vMid = params.v0 + params.a * (params.duration / 2)
  return vMid > 0 ? +1 : vMid < 0 ? -1 : 0
}

/**
 * 由装置几何、正方向与完整运动区间物理验证后推导映射规则（不得预设 μ、不得盲信 oneWay 标签）
 *
 * 标准装置 ℓ(t) = X_car(t) − X_T ⇒ ν = dℓ/dx_car = +1（程序内部 xCar 为长木板参考系坐标）。
 * 由 v(t)=v₀+a·t 检查完整 [0, duration] 是否过零：一旦过零即判为非单向，μ = null。
 * 单向运动时按 V1.5 §2.3 一般判定式 μ = Δx_car,n / d_n =（所选正方向符号）·（实际运动方向符号）：
 *   正方向远离计时器 + 单向远离 ⇒ μ = +1；正方向远离计时器 + 单向靠近 ⇒ μ = −1；
 *   正方向靠近计时器 + 单向远离 ⇒ μ = −1；正方向靠近计时器 + 单向靠近 ⇒ μ = +1。
 * 全程静止（sEll = 0）无实际运动方向，不赋予 μ；μ = null 时禁止用非负 d_n 恢复带符号位移。
 */
export function deriveMapping(params: KinematicParams): MappingRule {
  const check = checkDirectionChange(params)
  const nu: 1 | -1 = +1
  const sEll = check.oneWay ? travelDirectionSign(params) : 0
  const coordSign = params.positiveDirection === 'away-from-timer' ? +1 : -1
  const mu: 1 | -1 | null = check.oneWay && sEll !== 0
    ? (coordSign * sEll >= 0 ? +1 : -1)
    : null
  return {
    nu,
    mu,
    oneWay: check.oneWay,
    declaredOneWay: params.oneWay,
    zeroCrossingTime: check.zeroCrossingTime,
    travelDirectionSign: sEll,
    positiveDirection: params.positiveDirection,
    timerPosX: params.timerPosX,
    carStartX: params.carStartX,
  }
}

/** 理论解析运动状态（不使用逐帧累积积分） */
export function stateAt(params: KinematicParams, t: number): TheoryState {
  assertParams(params)
  if (!isFiniteNumber(t) || t < 0) {
    throw new RangeError(`采样时刻必须为非负有限数，实际：${String(t)}`)
  }
  const xCar = params.x0 + params.v0 * t + 0.5 * params.a * t * t
  const v = params.v0 + params.a * t
  const ell = xCar - params.timerPosX
  if (ell < -BOUNDARY_EPS) {
    throw new RangeError(`该时刻纸带长度 ℓ(t) = ${ell} m < 0，无法生成有效纸带材料坐标`)
  }
  return { t, xCar, v, a: params.a, ell, xi: ell }
}

/**
 * 固定打点位置对应的纸带材料坐标 ξ_n = ℓ(t_n) = X_car(t_n) − X_T（m）
 * assertParams 已保证 [0, duration] 内 ℓ(t) ≥ 0；stateAt 再校验 0 ≤ t ≤ duration 的有效性由调用链保证。
 */
export function materialPosition(params: KinematicParams, t: number): number {
  return stateAt(params, t).xi
}

/** 带符号纸带材料坐标差 Δξ_n = ξ_n − ξ_0（m） */
export function signedMaterialDelta(params: KinematicParams, t: number): number {
  return materialPosition(params, t) - materialPosition(params, 0)
}

/**
 * 反向边界用：标准装置、远离计时器为正方向时 Δx_car,n = Δξ_n（带符号材料坐标差）。
 * 明确不使用非负距离 d_n = |Δξ_n|；V1.0 不将其作为 S1 纸带测量交互功能。
 */
export function signedCarDisplacementFromMaterial(params: KinematicParams, t: number): number {
  const mapping = deriveMapping(params)
  if (mapping.nu !== +1 || mapping.positiveDirection !== 'away-from-timer') {
    throw new RangeError('Δx_car,n = Δξ_n 仅适用于标准装置且小车远离计时器为正方向')
  }
  return signedMaterialDelta(params, t)
}

/**
 * 单向映射：x_car,n = x_car,0 + μ·d_n
 * d_n 为换算为米后的非负纸带长度；μ 必须由 deriveMapping 推导，可能反向时禁止调用。
 */
export function distanceToCarPosition(dM: number, xCar0: number, mu: 1 | -1 | null): number {
  if (!isFiniteNumber(dM) || dM < 0) {
    throw new RangeError(`纸带长度 d_n 必须为非负有限数，实际：${String(dM)}`)
  }
  if (!isFiniteNumber(xCar0)) {
    throw new RangeError(`小车原点坐标必须有限，实际：${String(xCar0)}`)
  }
  if (mu !== +1 && mu !== -1) {
    throw new RangeError('非负距离 d_n 不能用于恢复可能反向运动的带符号位移（μ 未确定）')
  }
  return xCar0 + mu * dM
}

/** 刻度尺非负读数 d_n = |ξ_n − ξ_0|（m） */
export function tapeDistance(xi: number, xi0: number): number {
  if (!isFiniteNumber(xi) || !isFiniteNumber(xi0)) {
    throw new RangeError('纸带材料坐标必须为有限数')
  }
  return Math.abs(xi - xi0)
}

/** cm → m 单位换算（学生输入层必须显式换算） */
export function cmToMeters(dCm: number): number {
  if (!isFiniteNumber(dCm) || dCm < 0) {
    throw new RangeError(`刻度尺读数必须为非负有限数（cm），实际：${String(dCm)}`)
  }
  return dCm / 100
}

/** 区间位移 Δx_j = x_j − x_{j−1}（带符号，m） */
export function intervalDisplacement(xPrev: number, xCurr: number): number {
  if (!isFiniteNumber(xPrev) || !isFiniteNumber(xCurr)) {
    throw new RangeError('位置坐标必须为有限数')
  }
  return xCurr - xPrev
}

/** 区间路程 ΔL_j = |Δx_j|（非负，m） */
export function intervalPathLength(deltaX: number): number {
  if (!isFiniteNumber(deltaX)) {
    throw new RangeError('区间位移必须为有限数')
  }
  return Math.abs(deltaX)
}

/** 累计路程 L_j = L_{j−1} + |Δx_j|（非负，m） */
export function cumulativePathLength(prevL: number, deltaX: number): number {
  if (!isFiniteNumber(prevL) || prevL < 0) {
    throw new RangeError(`累计路程必须为非负有限数，实际：${String(prevL)}`)
  }
  return prevL + intervalPathLength(deltaX)
}

/** 区间平均速度 v̄_j = Δx_j / Δt（m/s，与 Δx_j 同号） */
export function averageVelocity(deltaX: number, deltaT: number): number {
  if (!isFiniteNumber(deltaT) || deltaT <= 0) {
    throw new RangeError(`计数点时间间隔必须为正有限数，实际：${String(deltaT)}`)
  }
  return deltaX / deltaT
}

/**
 * 中间时刻速度估算值 v_est,j = (x_{j+1} − x_{j−1}) / (2·Δt)
 * 仅用于学生纸带测量数据；匀变速条件下等于中间时刻瞬时速度，一般运动为近似估算。
 */
export function midpointVelocityEstimate(xPrev: number, xNext: number, deltaTCount: number): number {
  if (!isFiniteNumber(deltaTCount) || deltaTCount <= 0) {
    throw new RangeError(`计数点时间间隔必须为正有限数，实际：${String(deltaTCount)}`)
  }
  if (!isFiniteNumber(xPrev) || !isFiniteNumber(xNext)) {
    throw new RangeError('位置坐标必须为有限数')
  }
  return (xNext - xPrev) / (2 * deltaTCount)
}

/**
 * 最小二乘线性拟合 v_fit(t) = v_(0,fit) + a_fit·t
 * a_fit 为斜率（学生拟合加速度），v_(0,fit) 为截距；严禁自动删除异常点。
 * resids 始终按输入顺序返回；threshold 仅用于只读标记「待核对」。
 */
export function leastSquaresFit(
  points: ReadonlyArray<Pick<EstimatedVelocityPoint, 'index' | 't' | 'vEst'>>,
  threshold?: number,
): LinearFit {
  if (points.length < 2) {
    throw new RangeError('线性拟合至少需要 2 个数据点')
  }
  if (threshold !== undefined && (!isFiniteNumber(threshold) || threshold < 0)) {
    throw new RangeError(`残差标记阈值必须为非负有限数，实际：${String(threshold)}`)
  }
  let sumT = 0
  let sumV = 0
  for (const p of points) {
    if (!isFiniteNumber(p.t) || !isFiniteNumber(p.vEst)) {
      throw new RangeError('拟合输入的时刻与速度估算值必须为有限数')
    }
    sumT += p.t
    sumV += p.vEst
  }
  const n = points.length
  const tMean = sumT / n
  const vMean = sumV / n
  let sxx = 0
  let sxy = 0
  for (const p of points) {
    const dt = p.t - tMean
    sxx += dt * dt
    sxy += dt * (p.vEst - vMean)
  }
  if (sxx <= 0) {
    throw new RangeError('所有拟合数据时刻相同，无法确定拟合直线')
  }
  const aFit = sxy / sxx
  const v0Fit = vMean - aFit * tMean
  const residuals = points.map(p => p.vEst - (v0Fit + aFit * p.t))
  const markedForCheck = threshold === undefined
    ? []
    : points.filter((_, i) => Math.abs(residuals[i]) > threshold).map(p => p.index)
  return { aFit, v0Fit, pointCount: n, residuals, markedForCheck }
}
