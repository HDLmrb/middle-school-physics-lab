/**
 * 分阶段变加速直线运动 —— 唯一解析物理计算源
 *
 * 运动由若干连续阶段组成，每个阶段内加速度 aₖ 为常量，阶段边界处加速度可跳变，
 * 位置 s 与速度 v 必须连续。所有数值均由解析公式按当前时刻直接求得，
 * 不使用离散帧累加，避免播放倍速、时间拖动或阶段切换引入累计误差。
 *
 *   τ = t − tₖ
 *   v(t) = vₖ + aₖ·τ
 *   s(t) = sₖ + vₖ·τ + ½·aₖ·τ²
 *   a(t) = aₖ（阶段内部）
 *
 * 阶段区间左闭右开 [tₖ, tₖ₊₁)；边界时刻归属新阶段，总结束时刻归属最后阶段。
 * 动画、读数、标尺与 s-t / v-t / a-t 三图全部调用本模块，不得各自实现公式。
 */

export interface StageSpec {
  /** 阶段内常量加速度 (m/s²) */
  a: number
  /** 阶段持续时间 (s) */
  duration: number
}

export interface PiecewiseParams {
  /** 初始位置 s₀ (m)，允许正值、零与负值 */
  s0: number
  /** 初始速度 v₀ (m/s) */
  v0: number
  stages: StageSpec[]
}

export const LIMITS = {
  s0: { min: -1000, max: 1000, step: 0.1 },
  v0: { min: -10, max: 10, step: 0.1 },
  stageCount: { min: 2, max: 5, step: 1 },
  a: { min: -5, max: 5, step: 0.1 },
  duration: { min: 1, max: 10, step: 0.1 },
} as const

export const DEFAULT_PARAMS: PiecewiseParams = {
  s0: 0,
  v0: 0,
  stages: [
    { a: 2, duration: 3 },
    { a: -1, duration: 3 },
    { a: -2, duration: 3 },
  ],
}

/** 预设情境：切换后动画、读数与三图整体同步 */
export interface Preset {
  id: string
  name: string
  desc: string
  params: PiecewiseParams
}

export const PRESETS: Preset[] = [
  {
    id: 'default',
    name: '默认三段实验',
    desc: '+2 → −1 → −2 m/s²，各 3 s',
    params: DEFAULT_PARAMS,
  },
  {
    id: 'reverse',
    name: '加速后减速反向',
    desc: 'v₀ = 2，+3 → −4 → −2 m/s²',
    params: {
      s0: 0,
      v0: 2,
      stages: [
        { a: 3, duration: 2 },
        { a: -4, duration: 4 },
        { a: -2, duration: 2 },
      ],
    },
  },
  {
    id: 'negative-position',
    name: '负位置出发',
    desc: 's₀ = −12，v₀ = 4，−1 → +2 → 0 m/s²',
    params: {
      s0: -12,
      v0: 4,
      stages: [
        { a: -1, duration: 4 },
        { a: 2, duration: 3 },
        { a: 0, duration: 2 },
      ],
    },
  },
]

/** 预计算后的单个阶段，作为该阶段解析公式的起点 */
export interface StagePlan {
  index: number
  t0: number
  t1: number
  duration: number
  s0: number
  v0: number
  a: number
  /** 阶段内速度过零时刻（仅当落在 (t0, t1] 内），用于路程与 s-t 极值 */
  zeroTime: number | null
  /** 截至阶段末的累计路程 (m) */
  pathEnd: number
}

export interface MotionPlan {
  params: PiecewiseParams
  stages: StagePlan[]
  /** 总时长 */
  duration: number
  /** 位置取值范围（含各阶段内部 v=0 极值、零点与 s₀） */
  sMin: number
  sMax: number
  /** 速度取值范围（含零点） */
  vMin: number
  vMax: number
  /** 加速度取值范围（含零点） */
  aMin: number
  aMax: number
  /** 内部阶段边界时刻（不含起点与总时长） */
  boundaries: number[]
  /** 全部速度过零时刻 */
  turningTimes: number[]
}

export interface MotionState {
  t: number
  s: number
  v: number
  a: number
  /** 累计路程（始终 ≥ 0，单调不减） */
  path: number
  /** 当前时刻所属阶段索引（0 起） */
  stageIndex: number
}

/** 校验参数合法性，供输入层与计算层共同防御非法数据 */
export function validateParams(p: PiecewiseParams): string[] {
  const errors: string[] = []
  if (!Number.isFinite(p.s0) || p.s0 < LIMITS.s0.min || p.s0 > LIMITS.s0.max) {
    errors.push(`初始位置须在 ${LIMITS.s0.min} ~ ${LIMITS.s0.max} m 之间`)
  }
  if (!Number.isFinite(p.v0) || p.v0 < LIMITS.v0.min || p.v0 > LIMITS.v0.max) {
    errors.push(`初始速度须在 ${LIMITS.v0.min} ~ ${LIMITS.v0.max} m/s 之间`)
  }
  if (
    !Array.isArray(p.stages) ||
    p.stages.length < LIMITS.stageCount.min ||
    p.stages.length > LIMITS.stageCount.max
  ) {
    errors.push(`阶段数量须在 ${LIMITS.stageCount.min} ~ ${LIMITS.stageCount.max} 之间`)
    return errors
  }
  p.stages.forEach((st, i) => {
    if (!Number.isFinite(st.a) || st.a < LIMITS.a.min || st.a > LIMITS.a.max) {
      errors.push(`阶段 ${i + 1} 加速度须在 ${LIMITS.a.min} ~ ${LIMITS.a.max} m/s² 之间`)
    }
    if (!Number.isFinite(st.duration) || st.duration < LIMITS.duration.min || st.duration > LIMITS.duration.max) {
      errors.push(`阶段 ${i + 1} 持续时间须在 ${LIMITS.duration.min} ~ ${LIMITS.duration.max} s 之间`)
    }
  })
  return errors
}

function displacementFrom(s0: number, v0: number, a: number, tau: number): number {
  return s0 + v0 * tau + 0.5 * a * tau * tau
}

/**
 * 预计算全部分阶段的起点与极值。
 * 每个阶段内部 v(t)=0 的时刻可能是 s(t) 的极值，必须纳入 s-t 图与标尺范围。
 */
export function buildPlan(params: PiecewiseParams): MotionPlan {
  const errors = validateParams(params)
  if (errors.length > 0) throw new Error(`参数非法：${errors.join('；')}`)

  const stages: StagePlan[] = []
  const boundaries: number[] = []
  const turningTimes: number[] = []
  let t = 0
  let s = params.s0
  let v = params.v0
  let path = 0

  let sMin = Math.min(0, params.s0)
  let sMax = Math.max(0, params.s0)
  let vMin = Math.min(0, params.v0)
  let vMax = Math.max(0, params.v0)
  let aMin = 0
  let aMax = 0

  params.stages.forEach((spec, index) => {
    const t0 = t
    const t1 = t0 + spec.duration
    const dur = spec.duration

    // 阶段内 v(t) = v0 + a·τ 的零点，仅当严格落在 (t0, t1] 内时计入极值
    let zeroTime: number | null = null
    let sAtZero = 0
    if (spec.a !== 0) {
      const tau = -v / spec.a
      if (tau > 1e-9 && tau <= dur + 1e-9) {
        const clamped = Math.min(dur, Math.max(0, tau))
        zeroTime = t0 + clamped
        sAtZero = displacementFrom(s, v, spec.a, clamped)
        if (Math.abs(spec.a * clamped + v) < 1e-6) turningTimes.push(zeroTime)
      }
    }

    const sEnd = displacementFrom(s, v, spec.a, dur)
    const vEnd = v + spec.a * dur

    const segPath =
      zeroTime !== null
        ? Math.abs(sAtZero - s) + Math.abs(sEnd - sAtZero)
        : Math.abs(sEnd - s)
    path += segPath

    stages.push({ index, t0, t1, duration: dur, s0: s, v0: v, a: spec.a, zeroTime, pathEnd: path })

    sMin = Math.min(sMin, s, sEnd, ...(zeroTime !== null ? [sAtZero] : []))
    sMax = Math.max(sMax, s, sEnd, ...(zeroTime !== null ? [sAtZero] : []))
    vMin = Math.min(vMin, v, vEnd)
    vMax = Math.max(vMax, v, vEnd)
    aMin = Math.min(aMin, spec.a)
    aMax = Math.max(aMax, spec.a)
    if (index < params.stages.length - 1) boundaries.push(t1)

    t = t1
    s = sEnd
    v = vEnd
  })

  return {
    params: {
      s0: params.s0,
      v0: params.v0,
      stages: params.stages.map((st) => ({ ...st })),
    },
    stages,
    duration: t,
    sMin,
    sMax,
    vMin,
    vMax,
    aMin,
    aMax,
    boundaries,
    turningTimes,
  }
}

/** 某一阶段在阶段内时刻 τ 的累计路程 */
function pathInStage(st: StagePlan, tau: number): number {
  const dur = st.t1 - st.t0
  const tauClamped = Math.max(0, Math.min(dur, tau))
  const zeroTau = st.zeroTime === null ? null : st.zeroTime - st.t0
  if (zeroTau !== null && zeroTau < tauClamped - 1e-9) {
    const sZero = displacementFrom(st.s0, st.v0, st.a, zeroTau)
    const sNow = displacementFrom(st.s0, st.v0, st.a, tauClamped)
    return Math.abs(sZero - st.s0) + Math.abs(sNow - sZero)
  }
  return Math.abs(displacementFrom(st.s0, st.v0, st.a, tauClamped) - st.s0)
}

/** 按解析公式求任意时刻的完整物理状态；边界归属新阶段，终点归属末阶段 */
export function stateAt(plan: MotionPlan, t: number): MotionState {
  const tt = Math.max(0, Math.min(plan.duration, t))
  let st = plan.stages[plan.stages.length - 1]
  for (let i = 0; i < plan.stages.length; i++) {
    const candidate = plan.stages[i]
    const isLast = i === plan.stages.length - 1
    // 左闭右开 [t0, t1)；最后阶段包含总结束时刻
    if (tt < candidate.t1 || (isLast && tt <= candidate.t1)) {
      st = candidate
      break
    }
  }
  const tau = tt - st.t0
  return {
    t: tt,
    s: displacementFrom(st.s0, st.v0, st.a, tau),
    v: st.v0 + st.a * tau,
    a: st.a,
    path: (st.index > 0 ? plan.stages[st.index - 1].pathEnd : 0) + pathInStage(st, tau),
    stageIndex: st.index,
  }
}

/** 三图共用的采样序列；边界处附加加速度阶跃点（左值 + 右值） */
export interface MotionSeries {
  t: number[]
  s: number[]
  v: number[]
  a: number[]
  boundaries: number[]
  duration: number
  sMin: number
  sMax: number
  vMin: number
  vMax: number
  aMin: number
  aMax: number
}

export function sampleSeries(plan: MotionPlan, pointsPerSecond = 24): MotionSeries {
  const t: number[] = []
  const s: number[] = []
  const v: number[] = []
  const a: number[] = []

  const push = (tt: number, ss: number, vv: number, aa: number) => {
    t.push(tt)
    s.push(ss)
    v.push(vv)
    a.push(aa)
  }

  plan.stages.forEach((st, index) => {
    const dur = st.t1 - st.t0
    const n = Math.max(16, Math.ceil(dur * pointsPerSecond))
    const first = index === 0 ? 0 : 1
    for (let j = first; j <= n; j++) {
      const tau = (dur * j) / n
      push(
        st.t0 + tau,
        displacementFrom(st.s0, st.v0, st.a, tau),
        st.v0 + st.a * tau,
        st.a,
      )
    }
    // 在阶段边界添加下一阶段的加速度，形成 a-t 图的竖直阶跃
    if (index < plan.stages.length - 1) {
      const next = plan.stages[index + 1]
      push(st.t1, next.s0, next.v0, next.a)
    }
  })

  return {
    t,
    s,
    v,
    a,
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

/** 1 / 2 / 5 × 10ⁿ 形式的整齐刻度步长 */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * pow
}

export function chooseTickStep(span: number, usablePx: number, targetPx = 86): number {
  const ticks = Math.max(2, usablePx / targetPx)
  return niceStep(span / ticks)
}

export function makeTicks(min: number, max: number, step: number): number[] {
  const start = Math.ceil(min / step - 1e-9) * step
  const ticks: number[] = []
  for (let val = start; val <= max + step * 1e-6; val += step) {
    const clean = Number(val.toFixed(6))
    ticks.push(Math.abs(clean) < step * 1e-6 ? 0 : clean)
  }
  return ticks
}

export function formatTick(value: number, step: number): string {
  if (step >= 1) return value.toFixed(0)
  const decimals = Math.min(4, Math.max(1, Math.ceil(-Math.log10(step))))
  return value.toFixed(decimals)
}
