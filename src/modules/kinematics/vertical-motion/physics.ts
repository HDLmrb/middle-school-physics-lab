/**
 * 竖直运动统一物理核心（向上为正方向）。
 *
 * h(t) = h0 + v0*t - 0.5*g*t²
 * v(t) = v0 - g*t
 * a(t) = -g
 * s(t) = h(t) - h0（相对初始位置的位移，与高度 h 明确区分）
 *
 * 落地时间取正根 tLand = (v0 + sqrt(v0² + 2*g*h0)) / g；
 * 时间轴止于 tLand，落地后停止本次仿真，无穿地、无反弹。
 */

export type VerticalScenario = 'free-fall' | 'upward' | 'downward'

export interface VerticalParams {
  scenario: VerticalScenario
  h0: number
  v0: number
  g: number
}

export interface VerticalPlan {
  params: VerticalParams
  /** 落地时刻（s），h(tLand) = 0 */
  tLand: number
  /** 落地前瞬时速度（m/s，非正） */
  vLand: number
  /** 最高点时刻（s），仅 v0 > 0 时存在 */
  tApex: number | null
  /** 最高点高度（m），仅 v0 > 0 时存在 */
  hApex: number | null
  /** 落地时相对初始位置的位移（m），恒等于 -h0 */
  sLand: number
  /** 仿真总时长，等于 tLand */
  duration: number
  /** 初始时刻即在地面且无向上初速度 */
  landedAtStart: boolean
}

export interface VerticalState {
  t: number
  h: number
  s: number
  v: number
  a: number
  phase: 'flight' | 'landed'
}

export interface VerticalSeries {
  t: number[]
  h: number[]
  s: number[]
  v: number[]
  a: number[]
  plan: VerticalPlan
}

export const LIMITS = {
  h0: { min: 0, max: 50, step: 0.5 },
  v0: { min: -30, max: 30, step: 0.5 },
  g: { min: 1, max: 20, step: 0.1 },
} as const

export const SCENARIOS: ReadonlyArray<{
  id: VerticalScenario
  name: string
  desc: string
  params: VerticalParams
}> = [
  {
    id: 'free-fall',
    name: '自由落体',
    desc: 'v₀ = 0，仅受重力作用',
    params: { scenario: 'free-fall', h0: 20, v0: 0, g: 9.8 },
  },
  {
    id: 'upward',
    name: '竖直上抛',
    desc: 'v₀ > 0，上升至最高点后下落',
    params: { scenario: 'upward', h0: 0, v0: 20, g: 9.8 },
  },
  {
    id: 'downward',
    name: '竖直下抛',
    desc: 'v₀ < 0，向下加速至地面',
    params: { scenario: 'downward', h0: 20, v0: -8, g: 9.8 },
  },
]

export const DEFAULT_PARAMS: VerticalParams = { ...SCENARIOS[0].params }
const EPS = 1e-9

export function validateParams(p: VerticalParams): string[] {
  const errors: string[] = []
  if (!Number.isFinite(p.h0) || p.h0 < LIMITS.h0.min || p.h0 > LIMITS.h0.max) {
    errors.push(`初始高度需在 ${LIMITS.h0.min} ~ ${LIMITS.h0.max} m`)
  }
  if (!Number.isFinite(p.v0) || p.v0 < LIMITS.v0.min || p.v0 > LIMITS.v0.max) {
    errors.push(`初速度需在 ${LIMITS.v0.min} ~ ${LIMITS.v0.max} m/s`)
  }
  if (!Number.isFinite(p.g) || p.g < LIMITS.g.min || p.g > LIMITS.g.max) {
    errors.push(`重力加速度大小需在 ${LIMITS.g.min} ~ ${LIMITS.g.max} m/s²`)
  }
  if (p.scenario === 'free-fall' && Math.abs(p.v0) > EPS) {
    errors.push('自由落体情景初速度须为 0')
  }
  if (p.scenario === 'upward' && p.v0 <= EPS) {
    errors.push('竖直上抛情景初速度须大于 0')
  }
  if (p.scenario === 'downward' && p.v0 >= -EPS) {
    errors.push('竖直下抛情景初速度须小于 0')
  }
  return errors
}

export function buildPlan(params: VerticalParams): VerticalPlan {
  const { h0, v0, g } = params
  const tLand = (v0 + Math.sqrt(v0 * v0 + 2 * g * h0)) / g
  const vLand = v0 - g * tLand
  const hasApex = v0 > EPS
  const tApex = hasApex ? v0 / g : null
  const hApex = hasApex ? h0 + (v0 * v0) / (2 * g) : null
  return {
    params: { ...params },
    tLand,
    vLand,
    tApex,
    hApex,
    sLand: -h0,
    duration: tLand,
    landedAtStart: tLand <= EPS,
  }
}

/** 时间限幅在 [0, tLand]；落地状态保持落地前瞬时速度，不再推进位置 */
export function stateAt(plan: VerticalPlan, t: number): VerticalState {
  const { h0, v0, g } = plan.params
  const clamped = Math.min(Math.max(t, 0), plan.tLand)
  if (plan.landedAtStart || clamped >= plan.tLand - EPS) {
    return {
      t: plan.tLand,
      h: 0,
      s: -h0,
      v: plan.landedAtStart ? 0 : plan.vLand,
      a: -g,
      phase: 'landed',
    }
  }
  const h = Math.max(0, h0 + v0 * clamped - 0.5 * g * clamped * clamped)
  return {
    t: clamped,
    h,
    s: h - h0,
    v: v0 - g * clamped,
    a: -g,
    phase: 'flight',
  }
}

/** 统一样本序列：包含关键时刻 tApex / tLand，供三张图像与动画共用 */
export function sampleSeries(plan: VerticalPlan, pointsPerSecond = 60): VerticalSeries {
  const duration = plan.duration
  const count = Math.max(24, Math.ceil(duration * pointsPerSecond))
  const times: number[] = []
  for (let i = 0; i <= count; i++) times.push((duration * i) / count)
  if (plan.tApex !== null && duration > EPS) times.push(plan.tApex)
  if (duration > EPS) times.push(duration)
  const sorted = times.sort((a, b) => a - b)
  const unique: number[] = []
  for (const t of sorted) {
    if (unique.length > 0 && Math.abs(t - unique[unique.length - 1]) < 1e-6) continue
    unique.push(t)
  }

  const series: VerticalSeries = { t: [], h: [], s: [], v: [], a: [], plan }
  for (const t of unique) {
    const st = stateAt(plan, t)
    series.t.push(st.t)
    series.h.push(st.h)
    series.s.push(st.s)
    series.v.push(st.v)
    series.a.push(st.a)
  }
  return series
}

/** 视图高度上界：包含初始位置、最高点与地面 */
export function viewMaxHeight(plan: VerticalPlan): number {
  const peak = Math.max(plan.params.h0, plan.hApex ?? 0, 0)
  return Math.max(peak * 1.15 + 1, 5)
}

export function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1
  const exp = Math.floor(Math.log10(rough))
  const base = 10 ** exp
  const norm = rough / base
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * base
}

export function makeTicks(min: number, max: number, step: number): number[] {
  if (step <= 0 || max < min) return []
  const out: number[] = []
  const start = Math.ceil(min / step - 1e-9) * step
  for (let v = start, i = 0; v <= max + step * 1e-6 && i < 40; v += step, i++) {
    out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toFixed(10)))
  }
  return out
}

export function formatTick(value: number, step: number): string {
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  return value.toFixed(decimals)
}
