/**
 * 抛体运动阶段 B：交互状态、预设、对比计划与纯 TS 绘制几何。
 *
 * 一切运动数据均来自阶段 A 物理核心（buildPlan / stateAt / sampleSeries），
 * 本文件只负责参数变换、预设组合与坐标/比例尺几何，不含 React、Canvas 或 DOM 依赖。
 */

import { createPlaneMapping } from '../../../core/kinematics2d/mapping'
import type { Mapping2D, PlaneBounds } from '../../../core/kinematics2d/types'
import { cleanZero } from '../../../core/kinematics2d/vector'
import {
  buildPlan,
  DEFAULT_PARAMS,
  LIMITS,
  sampleSeries,
  stateAt,
  type ProjectileMode,
  type ProjectileParams,
  type ProjectilePlan,
  type ProjectileSeries,
  type ProjectileState,
} from './physics'

export const UI_LIMITS = LIMITS

/** 视觉配色沿用平台设计语言：x 青绿、y 紫、合速度橙、重力红 */
export const PALETTE = {
  ink: '#1e293b',
  muted: '#64748b',
  grid: '#e2e8f0',
  ground: '#475569',
  x: '#0f766e',
  y: '#7c3aed',
  resultant: '#ea580c',
  gravity: '#dc2626',
  trail: '#2563eb',
  future: '#94a3b8',
  apex: '#d97706',
  compare: ['#2563eb', '#ea580c', '#059669'],
} as const

export type PresetId = 'flat-high' | 'oblique-basic' | 'oblique-high' | 'apex-analysis' | 'angle-compare'

export interface PresetMeta {
  id: PresetId
  name: string
  desc: string
}

export const PRESETS: readonly PresetMeta[] = Object.freeze([
  { id: 'flat-high', name: '高处平抛', desc: 'v0=10 m/s，h=20 m，观察水平匀速与竖直自由落体' },
  { id: 'oblique-basic', name: '典型斜抛', desc: 'v0=20 m/s，θ=45°，h=0，等高发射与落地' },
  { id: 'oblique-high', name: '高处斜抛', desc: 'v0=20 m/s，θ=30°，h=20 m，比较落地正根与等高公式' },
  { id: 'apex-analysis', name: '最高点速度分析', desc: 'v0=25 m/s，θ=60°，h=5 m，暂停最高点观察 vy=0 而 vx≠0' },
  { id: 'angle-compare', name: '不同发射角对比', desc: '30°、45°、60° 同初速度、同高度（h=0）三条轨迹同步对比' },
])

export interface DisplayOptions {
  vectors: boolean
  components: boolean
  gravity: boolean
  projections: boolean
  equalMarks: boolean
}

export const DEFAULT_DISPLAY: Readonly<DisplayOptions> = Object.freeze({
  vectors: true,
  components: true,
  gravity: true,
  projections: true,
  equalMarks: false,
})

export interface CompareTrajectory {
  angleDeg: number
  color: string
  plan: ProjectilePlan
  series: ProjectileSeries
}

export interface InteractionState {
  mode: ProjectileMode
  params: ProjectileParams
  /** 记住最近一次斜抛角度，供从平抛切回斜抛时恢复 */
  obliqueAngle: number
  plan: ProjectilePlan
  series: ProjectileSeries
  preset: PresetId | 'custom'
  compare: boolean
  compareTrajectories: CompareTrajectory[]
  compareDuration: number
}

export const COMPARE_ANGLES = [30, 45, 60] as const

function clampToUI(key: keyof typeof LIMITS, value: number): number {
  const spec = LIMITS[key]
  const safe = Number.isFinite(value) ? value : spec.default
  return Math.min(spec.max, Math.max(spec.min, safe))
}

function normalizeParams(mode: ProjectileMode, raw: Partial<ProjectileParams>, previousAngle: number): {
  params: ProjectileParams
  obliqueAngle: number
} {
  const angle = mode === 'horizontal' ? 0 : clampToUI('angleDeg', raw.angleDeg ?? previousAngle)
  const params: ProjectileParams = {
    mode,
    v0: clampToUI('v0', raw.v0 ?? DEFAULT_PARAMS.v0),
    angleDeg: angle,
    h: clampToUI('h', raw.h ?? DEFAULT_PARAMS.h),
    g: clampToUI('g', raw.g ?? DEFAULT_PARAMS.g),
  }
  return { params, obliqueAngle: mode === 'oblique' ? angle : clampToUI('angleDeg', previousAngle) }
}

function buildCompare(v0: number, h: number, g: number): {
  trajectories: CompareTrajectory[]
  duration: number
} {
  const trajectories = COMPARE_ANGLES.map((angleDeg, i) => {
    const plan = buildPlan({ mode: 'oblique', v0, angleDeg, h, g })
    return { angleDeg, color: PALETTE.compare[i], plan, series: sampleSeries(plan, 60) }
  })
  const duration = trajectories.reduce((max, item) => Math.max(max, item.plan.duration), 0)
  return { trajectories, duration }
}

function makeState(
  mode: ProjectileMode,
  raw: Partial<ProjectileParams>,
  preset: PresetId | 'custom',
  previousAngle: number,
  compare: boolean,
): InteractionState {
  const { params, obliqueAngle } = normalizeParams(mode, raw, previousAngle)
  const plan = buildPlan(params)
  const series = sampleSeries(plan, 60)
  if (!compare) {
    return {
      mode, params, obliqueAngle, plan, series, preset,
      compare: false, compareTrajectories: [], compareDuration: 0,
    }
  }
  const cmp = buildCompare(params.v0, params.h, params.g)
  return {
    mode, params, obliqueAngle, plan, series, preset,
    compare: true, compareTrajectories: cmp.trajectories, compareDuration: cmp.duration,
  }
}

export function createInitialState(): InteractionState {
  return makeState(DEFAULT_PARAMS.mode, DEFAULT_PARAMS, 'custom', DEFAULT_PARAMS.angleDeg, false)
}

export function selectPreset(current: InteractionState, id: PresetId): InteractionState {
  switch (id) {
    case 'flat-high':
      return makeState('horizontal', { v0: 10, angleDeg: 0, h: 20, g: 9.8 }, id, current.obliqueAngle, false)
    case 'oblique-basic':
      return makeState('oblique', { v0: 20, angleDeg: 45, h: 0, g: 9.8 }, id, 45, false)
    case 'oblique-high':
      return makeState('oblique', { v0: 20, angleDeg: 30, h: 20, g: 9.8 }, id, 30, false)
    case 'apex-analysis':
      return makeState('oblique', { v0: 25, angleDeg: 60, h: 5, g: 9.8 }, id, 60, false)
    case 'angle-compare':
      return makeState('oblique', { v0: 20, angleDeg: 45, h: 0, g: 9.8 }, id, 45, true)
    default:
      return current
  }
}

export function switchMode(current: InteractionState, mode: ProjectileMode): InteractionState {
  if (mode === current.mode) return current
  if (mode === 'horizontal') {
    return makeState('horizontal', { ...current.params, angleDeg: 0 }, 'custom', current.obliqueAngle, false)
  }
  return makeState(
    'oblique',
    { ...current.params, angleDeg: current.obliqueAngle },
    'custom',
    current.obliqueAngle,
    false,
  )
}

/** 参数改变后重新构建计划；手动调角度会退出对比视图，调 v0/h/g 则同步重算对比轨迹 */
export function applyParams(
  current: InteractionState,
  patch: Partial<ProjectileParams>,
  changeAngle = false,
): InteractionState {
  const nextAnglePatch = current.mode === 'oblique' && changeAngle
    ? { angleDeg: clampToUI('angleDeg', patch.angleDeg ?? current.params.angleDeg) }
    : {}
  const next = makeState(
    current.mode,
    { ...current.params, ...patch, ...nextAnglePatch },
    'custom',
    changeAngle && current.mode === 'oblique'
      ? clampToUI('angleDeg', patch.angleDeg ?? current.params.angleDeg)
      : current.obliqueAngle,
    current.compare && !changeAngle,
  )
  return next
}

export function durationOf(state: InteractionState): number {
  return state.compare ? state.compareDuration : state.plan.duration
}

/** 主场景边界：对比模式取三条轨迹显示边界的并集，确保全部轨迹与标记完整可见 */
export function boundsOf(state: InteractionState): PlaneBounds {
  if (!state.compare || state.compareTrajectories.length === 0) return state.plan.bounds
  const all = state.compareTrajectories.map((t) => t.plan.bounds)
  const b: PlaneBounds = {
    xMin: Math.min(...all.map((v) => v.xMin)),
    xMax: Math.max(...all.map((v) => v.xMax)),
    yMin: Math.min(...all.map((v) => v.yMin)),
    yMax: Math.max(...all.map((v) => v.yMax)),
  }
  return Number.isFinite(b.xMin + b.xMax + b.yMin + b.yMax) && b.xMax > b.xMin && b.yMax > b.yMin
    ? b
    : state.plan.bounds
}

const STAGE_INSETS = { left: 52, right: 22, top: 28, bottom: 42 }

export function stageGeometry(state: InteractionState, width: number, height: number): Mapping2D {
  const w = Number.isFinite(width) && width > 10 ? width : 640
  const h = Number.isFinite(height) && height > 10 ? height : 420
  try {
    return createPlaneMapping({ width: w, height: h }, boundsOf(state), STAGE_INSETS)
  } catch {
    return createPlaneMapping(
      { width: 640, height: 420 },
      { xMin: -2, xMax: 42, yMin: -1, yMax: 22 },
      STAGE_INSETS,
    )
  }
}

/** 速度统一比例尺：vx、vy、v 共用，单位 px/(m/s) */
export function velocityScale(state: InteractionState, width: number, height: number): number {
  const mapping = stageGeometry(state, width, height)
  return Math.min(6, Math.max(1.2, mapping.scale * 0.45))
}

/**
 * 重力加速度独立显示比例尺，单位 px/(m/s²)。
 * 加速度与速度量纲不同，故意使用与 velocityScale 不同的映射并在画面标注。
 */
export function gravityScale(_state: InteractionState, width: number, height: number): number {
  const h = Number.isFinite(height) && height > 10 ? height : 420
  const w = Number.isFinite(width) && width > 10 ? width : 640
  return Math.min(3.2, Math.max(1.2, Math.min(w, h) * 0.011))
}

const NICE_STEPS = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20]

/** 等时间间隔标记：全部由 stateAt 同一运动方程生成 */
export function equalTimeMarks(plan: ProjectilePlan): ProjectileState[] {
  if (!plan.valid || plan.duration <= 1e-6) return []
  const raw = plan.duration / 10
  const step = NICE_STEPS.find((s) => s >= raw) ?? NICE_STEPS[NICE_STEPS.length - 1]
  const marks: ProjectileState[] = []
  for (let t = 0; t < plan.duration - 1e-6; t += step) {
    const st = stateAt(plan, t)
    if (
      st.phase === 'invalid' ||
      ![st.t, st.x, st.y, st.vx, st.vy, st.speed].every(Number.isFinite)
    ) break
    marks.push(st)
    if (marks.length > 40) break
  }
  return marks
}

export interface ComponentGeometry {
  /** 水平观察区轨道左右端 px 与每米像素数 */
  xTrackLeft: number
  xTrackRight: number
  xTrackY: number
  pxPerMeterX: number
  /** 竖直观察区参考线 px 与地面/最高刻度 px */
  yRefX: number
  yGroundY: number
  yTopY: number
  pxPerMeterY: number
  xMax: number
  yMax: number
}

export function componentGeometry(
  state: InteractionState,
  width: number,
  height: number,
): ComponentGeometry {
  const w = Number.isFinite(width) && width > 20 ? width : 320
  const h = Number.isFinite(height) && height > 20 ? height : 200
  const maxX = Math.max(1, cleanZero(state.plan.range ?? 0), state.plan.bounds.xMax)
  const maxY = Math.max(
    1,
    state.plan.params.h,
    state.plan.apex?.y ?? 0,
    state.compareTrajectories.reduce((m, t) => Math.max(m, t.plan.apex?.y ?? 0, t.plan.params.h), 0),
  )
  const xTrackLeft = 40
  const xTrackRight = w - 24
  const yGroundY = h - 34
  const yTopY = 28
  return {
    xTrackLeft,
    xTrackRight,
    xTrackY: h * 0.56,
    pxPerMeterX: Math.max(0.1, (xTrackRight - xTrackLeft) / maxX),
    yRefX: 50,
    yGroundY,
    yTopY,
    pxPerMeterY: Math.max(0.1, (yGroundY - yTopY) / (maxY * 1.12)),
    xMax: maxX,
    yMax: maxY,
  }
}

/** 对比模式下每个角度在同一全局时刻的真实物理状态（各自到自身落地时间即停止） */
export interface CompareStateItem {
  angleDeg: number
  color: string
  plan: ProjectilePlan
  state: ProjectileState
  localT: number
  landed: boolean
  phaseLabel: '上升' | '最高点' | '下降' | '已落地' | '无效'
}

export function compareStates(state: InteractionState, t: number): CompareStateItem[] {
  const globalT = Number.isFinite(t) ? Math.max(0, t) : 0
  return state.compareTrajectories.map((item) => {
    const duration = Number.isFinite(item.plan.duration) ? Math.max(0, item.plan.duration) : 0
    const localT = Math.min(globalT, duration)
    const st = stateAt(item.plan, localT)
    const landed = duration <= 1e-9 || localT >= duration - 1e-9
    const phaseLabel: CompareStateItem['phaseLabel'] = st.phase === 'invalid'
      ? '无效'
      : landed ? '已落地'
        : Math.abs(st.vy) <= 1e-6 ? '最高点'
          : st.vy > 0 ? '上升' : '下降'
    return { angleDeg: item.angleDeg, color: item.color, plan: item.plan, state: st, localT, landed, phaseLabel }
  })
}

/** 三角度对比辅助区几何：三条轨道共用同一原点/地面基准与同一物理比例尺，绝不各自拉伸 */
export interface CompareComponentGeometry {
  xTrackLeft: number
  xTrackRight: number
  pxPerMeterX: number
  xMax: number
  xRowYs: readonly number[]
  yGroundY: number
  yTopY: number
  pxPerMeterY: number
  yMax: number
  yColXs: readonly number[]
}

export function compareComponentGeometry(
  state: InteractionState,
  width: number,
  height: number,
): CompareComponentGeometry {
  const w = Number.isFinite(width) && width > 40 ? width : 320
  const h = Number.isFinite(height) && height > 40 ? height : 215
  const plans = state.compareTrajectories.map((item) => item.plan)
  const xMax = Math.max(
    1,
    ...plans.map((p) => Math.max(cleanZero(p.range ?? 0), p.bounds.xMax)),
  )
  const yMax = Math.max(
    1,
    ...plans.map((p) => Math.max(p.params.h, p.apex?.y ?? 0, p.bounds.yMax)),
  )
  const xTrackLeft = 56
  const xTrackRight = Math.max(xTrackLeft + 40, w - 14)
  const rowGap = (h - 46) / 3
  const xRowYs = [0, 1, 2].map((i) => 34 + rowGap * i + rowGap * 0.42)
  const yTopY = 44
  const yGroundY = Math.max(yTopY + 40, h - 42)
  const colStep = (w - 68) / 3
  const yColXs = [0, 1, 2].map((i) => 56 + colStep * (i + 0.5))
  return {
    xTrackLeft,
    xTrackRight,
    pxPerMeterX: Math.max(0.05, (xTrackRight - xTrackLeft) / xMax),
    xMax,
    xRowYs,
    yGroundY,
    yTopY,
    pxPerMeterY: Math.max(0.05, (yGroundY - yTopY) / (yMax * 1.08)),
    yMax,
    yColXs,
  }
}
