/**
 * 打点计时器虚拟实验模块 —— 类型与数据结构
 *
 * 依据：《打点计时器完整虚拟实验模块：阶段 A+B 坐标映射专项核实 V1.5》
 * 约束：理论层（解析模型）与学生测量层（非负读数 + 显式映射）严格分层保存。
 */

/** 小车运动坐标正方向约定（长木板参考系） */
export type DirectionConvention = 'away-from-timer' | 'toward-timer'

/** 标准装置几何与运动前提 */
export interface DeviceGeometry {
  /** 固定打点位置 X_T，单位 m */
  timerPosX: number
  /** 计时起点 t₀ 的小车位置 X_car(0)，单位 m；须严格位于计时器正方向一侧 */
  carStartX: number
  /** 小车坐标正方向 */
  positiveDirection: DirectionConvention
  /** 测量期间小车相对起点是否始终沿同一方向运动（S1 为 true） */
  oneWay: boolean
}

/** 理想匀变速直线运动解析参数（V1.0 主实验核心） */
export interface KinematicParams extends DeviceGeometry {
  /** 打点频率 f，单位 Hz */
  frequencyHz: number
  /** 相邻计数点跨越的打点周期数 k（正整数） */
  countIntervalPeriods: number
  /** 小车初始位置 x₀ = X_car(0)，单位 m */
  x0: number
  /** 初速度 v₀，单位 m/s */
  v0: number
  /** 加速度 a，单位 m/s²（带符号） */
  a: number
  /** 仿真总时长，单位 s */
  duration: number
}

/** 由装置几何、正方向与完整运动区间物理验证后推导的坐标映射规则 */
export interface MappingRule {
  /** 几何系数 ν = dℓ/dx_car，标准装置为 +1 */
  nu: 1 | -1
  /** 单向映射系数 μ ∈ {+1, −1}；全程静止、速度过零或可能反向时为 null（禁止用非负距离恢复带符号位移） */
  mu: 1 | -1 | null
  /** 经 v₀、a、duration 物理验证后的单向性（不再直接采用调用者标签） */
  oneWay: boolean
  /** 调用者声明的 oneWay，用于与物理验证结果对照诊断 */
  declaredOneWay: boolean
  /** [0, duration] 内速度首次过零时刻；null 表示无过零 */
  zeroCrossingTime: number | null
  /** 实际运动在长木板参考系中的符号（+1 远离计时器、−1 靠近计时器、0 静止） */
  travelDirectionSign: -1 | 0 | 1
  /** 小车坐标正方向 */
  positiveDirection: DirectionConvention
  /** 固定打点位置 X_T，单位 m */
  timerPosX: number
  /** 计时起点小车位置 X_car(0)，单位 m */
  carStartX: number
}

/** 匀变速运动 [0, duration] 区间的方向变化检查结果 */
export interface MotionDirectionCheck {
  /** (0, duration] 内速度过零时刻；null 表示无过零 */
  zeroCrossingTime: number | null
  /** 是否始终单向且具有确定运动方向（无速度过零变号；全程静止为 false） */
  oneWay: boolean
}

/** 理论解析运动状态（physics.ts 唯一公式源输出） */
export interface TheoryState {
  t: number
  /** 小车位置坐标 x_car(t)，单位 m */
  xCar: number
  /** 理论瞬时速度 v(t)，单位 m/s */
  v: number
  /** 理论加速度 a(t)，单位 m/s² */
  a: number
  /** 车端到固定打点位置的纸带长度 ℓ(t) = X_car(t) − X_T，单位 m */
  ell: number
  /** 打点对应的纸带材料坐标 ξ(t) = ℓ(t)，单位 m */
  xi: number
}

/** 第 n 个打点时刻 */
export interface DotSample {
  /** 打点序号 n（从 0 起） */
  index: number
  t: number
}

/** 第 j 个计数点（对应第 j·k 个打点） */
export interface CountPoint {
  /** 计数点序号 j（从 0 起） */
  index: number
  /** 对应打点序号 = j·k */
  dotIndex: number
  t: number
}

/** 理论层采样点（解析状态 + 纸带材料坐标） */
export interface TheoryTapePoint extends TheoryState {
  index: number
  dotIndex: number
  /** 理论纸带从 p₀ 量到 p_j 的非负长度 |ξ_j − ξ_0|，单位 m */
  dM: number
  /** 理论带符号材料坐标差 Δξ_j = ξ_j − ξ_0，单位 m */
  deltaXi: number
}

/** 学生刻度尺原始读数（输入层，仅非负长度） */
export interface StudentReading {
  index: number
  dotIndex: number
  t: number
  /** 从 p₀ 量到 p_j 的刻度尺读数，单位 cm，必须 ≥ 0 */
  dCm: number
}

/** 学生测量层数据点（经单位换算与显式 μ 映射） */
export interface StudentTapePoint {
  index: number
  dotIndex: number
  t: number
  /** 刻度尺读数，单位 cm（原始输入） */
  dCm: number
  /** 换算后的非负纸带长度，单位 m */
  dM: number
  /** 经显式映射得到的小车位置坐标 x_car,j，单位 m */
  xCar: number
}

/** 相邻计数点之间的区间数据（带符号位移与非负路程分离） */
export interface IntervalData {
  /** 区间终点计数点序号 j */
  index: number
  fromIndex: number
  toIndex: number
  tFrom: number
  tTo: number
  /** 区间位移 Δx_j = x_j − x_{j−1}，带符号，单位 m */
  deltaX: number
  /** 区间路程 ΔL_j = |Δx_j|，非负，单位 m */
  deltaL: number
  /** 累计路程 L_j = L_{j−1} + |Δx_j|，非负，单位 m */
  cumulativeL: number
  /** 区间平均速度 v̄_j = Δx_j / Δt，与 Δx_j 同号，单位 m/s */
  avgVelocity: number
}

/** 理论瞬时速度点（仅理论层，标「模型值」） */
export interface TheoryVelocityPoint {
  index: number
  dotIndex: number
  t: number
  vTrue: number
  source: 'theory-instantaneous'
}

/** 中间时刻速度估算点（仅学生测量层，标「估算值」） */
export interface EstimatedVelocityPoint {
  index: number
  dotIndex: number
  t: number
  /** v_est,j = (x_{j+1} − x_{j−1}) / (2·Δt_count)，单位 m/s */
  vEst: number
  source: 'student-estimate'
}

/** 最小二乘线性拟合参数与只读残差诊断 */
export interface LinearFit {
  /** 拟合直线斜率（学生拟合加速度），单位 m/s² */
  aFit: number
  /** 拟合直线截距，单位 m/s */
  v0Fit: number
  pointCount: number
  /** 各点残差 r_i = v_i − (v_(0,fit) + a_fit·t_i)，单位 m/s */
  residuals: number[]
  /** 只读标记的点序号（「待核对」，不自动删点） */
  markedForCheck: number[]
}

/** v-t 图所需分层数据结构（理论层与学生层不互相覆盖） */
export interface VChartData {
  deltaTCount: number
  theory: TheoryVelocityPoint[]
  student: EstimatedVelocityPoint[]
  studentFit: LinearFit | null
}

/** 完整分析结果包 */
export interface AnalysisBundle {
  params: KinematicParams
  mapping: MappingRule
  tDot: number
  deltaTCount: number
  dots: DotSample[]
  countPoints: CountPoint[]
  theory: {
    points: TheoryTapePoint[]
    distances: IntervalData[]
    /** 理论带符号材料坐标差序列（反向边界的理论层保留量） */
    signedMaterialDeltas: number[]
  }
  student: {
    points: StudentTapePoint[]
    distances: IntervalData[]
    estimates: EstimatedVelocityPoint[]
  } | null
  vChart: VChartData
}
