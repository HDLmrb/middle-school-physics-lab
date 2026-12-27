/**
 * 双车三张物理图像的数据与坐标映射模型（阶段 D）
 *
 * 所有物理量均来自 physics.ts（sampleDualSeries / stateAt / solveCoincidences /
 * carTurningTime / relativeCoefficients），绘制层不重新实现任何运动学公式。
 *
 * 性能约定：
 *  - buildChartData 只在参数变化时调用一次，完成全量采样、纵轴范围与关键事件整理；
 *  - 播放帧只传入 stateAt(params, sim.t) 的精确状态，不重复采样与计算范围。
 */

import {
  carTurningTime,
  relativeCoefficients,
  sampleDualSeries,
  solveCoincidences,
  stateAt,
  TOLERANCE,
  type CoincidenceEvent,
  type CoincidenceResult,
  type DualCarParams,
  type DualCarSeries,
} from '../physics'

export type DualChartKind = 'x' | 'v' | 'a'

export interface ChartYRange {
  min: number
  max: number
}

export interface ChartCoincidenceMarker extends CoincidenceEvent {
  /** 1 起顺序编号（仅用于多事件区分，不改变真实坐标） */
  index: number
  label: string
}

export interface ChartTurningPoint {
  car: 'A' | 'B'
  /** 严格位于 (0, duration) 内的速度过零并反向时刻 */
  t: number
  v: number
}

export interface DualChartData {
  params: DualCarParams
  duration: number
  series: DualCarSeries
  result: CoincidenceResult
  ranges: Record<DualChartKind, ChartYRange>
  /** x-t 图真实事件标记；持续重合时不生成离散标记 */
  coincidenceMarkers: ChartCoincidenceMarker[]
  /** v-t 图速度过零且发生反向的时刻 */
  turningPoints: ChartTurningPoint[]
  /** v-t 图两车速度相等的严格内部时刻（位置未必重合） */
  velocityEqualTime: number | null
  /** v-t 图两车速度在全时段始终相等 */
  velocityAlwaysEqual: boolean
  /** a-t 图两车加速度相等 */
  sameAccel: boolean
  /** x-t 图两车轨迹在全时段重合 */
  curvesOverlapX: boolean
}

export const CHART_PAD = { left: 46, right: 14, top: 36, bottom: 32 } as const

/** 纵轴最小跨度，避免全零加速度等情况下除零、NaN 或空白画布 */
export const MIN_AXIS_SPAN = 1

export function markerLabel(event: CoincidenceEvent, index: number): string {
  const prefix = `#${index} `
  if (event.kind === 'continuous') return '持续重合'
  if (event.kind === 'initial') return '初始重合'
  if (event.tangent) return `${prefix}临界接触`
  return `${prefix}相遇`
}

/** 依据采样值与真实极值确定纵轴范围（始终包含零线，留 18% 视觉余量） */
export function computeYRange(values: readonly number[]): ChartYRange {
  let min = 0
  let max = 0
  for (const v of values) {
    if (!Number.isFinite(v)) continue
    if (v < min) min = v
    if (v > max) max = v
  }
  if (!Number.isFinite(min)) min = -MIN_AXIS_SPAN / 2
  if (!Number.isFinite(max)) max = MIN_AXIS_SPAN / 2

  let span = max - min
  if (span < MIN_AXIS_SPAN) {
    const mid = (min + max) / 2
    min = mid - MIN_AXIS_SPAN / 2
    max = mid + MIN_AXIS_SPAN / 2
    span = MIN_AXIS_SPAN
  }
  const pad = span * 0.18
  return { min: min - pad, max: max + pad }
}

/** 构建三图共享的数据模型（参数变化时调用） */
export function buildChartData(
  params: DualCarParams,
  result: CoincidenceResult = solveCoincidences(params),
  samples = 240,
): DualChartData {
  const series = sampleDualSeries(params, samples)
  const duration = params.duration

  // 位置极值：除采样点外纳入两车速度过零点与真实事件位置，避免极端参数下曲线超出纵轴
  const xValues: number[] = [0, ...series.xA, ...series.xB]
  const tTurnA = carTurningTime(params.carA, duration)
  const tTurnB = carTurningTime(params.carB, duration)
  if (tTurnA !== null) xValues.push(stateAt(params, tTurnA).carA.x)
  if (tTurnB !== null) xValues.push(stateAt(params, tTurnB).carB.x)
  for (const ev of result.events) xValues.push(ev.x)

  const coincidenceMarkers: ChartCoincidenceMarker[] = result.alwaysCoincident
    ? []
    : result.events.map((ev, i) => ({ ...ev, index: i + 1, label: markerLabel(ev, i + 1) }))

  const turningPoints: ChartTurningPoint[] = []
  if (tTurnA !== null) turningPoints.push({ car: 'A', t: tTurnA, v: 0 })
  if (tTurnB !== null) turningPoints.push({ car: 'B', t: tTurnB, v: 0 })
  turningPoints.sort((p, q) => p.t - q.t)

  const { u0, alpha } = relativeCoefficients(params)
  const velocityAlwaysEqual =
    Math.abs(u0) <= TOLERANCE.velocity && Math.abs(alpha) <= TOLERANCE.acceleration
  let velocityEqualTime: number | null = null
  if (!velocityAlwaysEqual && Math.abs(alpha) > TOLERANCE.acceleration) {
    const t = -u0 / alpha
    if (t > TOLERANCE.time && t < duration - TOLERANCE.time) velocityEqualTime = t
  }

  const maxGap = series.gap.reduce((m, g) => (g > m ? g : m), 0)
  return {
    params,
    duration,
    series,
    result,
    ranges: {
      x: computeYRange(xValues),
      v: computeYRange([0, ...series.vA, ...series.vB]),
      a: computeYRange([0, ...series.aA, ...series.aB]),
    },
    coincidenceMarkers,
    turningPoints,
    velocityEqualTime,
    velocityAlwaysEqual,
    sameAccel: Math.abs(params.carA.a - params.carB.a) <= TOLERANCE.acceleration,
    curvesOverlapX: result.alwaysCoincident || maxGap <= TOLERANCE.position,
  }
}

/** 统一时间映射：三图横轴均为 [0, duration] */
export function chartTimeToX(t: number, duration: number, width: number): number {
  const plotW = Math.max(width - CHART_PAD.left - CHART_PAD.right, 10)
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 1
  const safeT = Number.isFinite(t) ? t : 0
  return CHART_PAD.left + (safeT / safeDuration) * plotW
}

/** 统一数值映射：使用对应图像独立自适应的纵轴范围 */
export function chartValueToY(value: number, range: ChartYRange, height: number): number {
  const plotH = Math.max(height - CHART_PAD.top - CHART_PAD.bottom, 10)
  const validRange =
    Number.isFinite(range.min) && Number.isFinite(range.max) && range.max > range.min
  const safeMin = validRange ? range.min : -MIN_AXIS_SPAN / 2
  const safeMax = validRange ? range.max : MIN_AXIS_SPAN / 2
  const safeValue = Number.isFinite(value) ? value : (safeMin + safeMax) / 2
  return CHART_PAD.top + ((safeMax - safeValue) / (safeMax - safeMin)) * plotH
}

export function chartRangeFor(data: DualChartData, kind: DualChartKind): ChartYRange {
  return data.ranges[kind]
}

/** 当前时刻的精确追踪值：直接来自 stateAt，不使用采样点近似 */
export function chartCurrentValues(
  state: ReturnType<typeof stateAt>,
  kind: DualChartKind,
): { a: number; b: number } {
  if (kind === 'x') return { a: state.carA.x, b: state.carB.x }
  if (kind === 'v') return { a: state.carA.v, b: state.carB.v }
  return { a: state.carA.a, b: state.carB.a }
}

/** 曲线值数组（全部取自 buildChartData 的真实采样序列） */
export function chartSeriesValues(
  data: DualChartData,
  kind: DualChartKind,
): { a: readonly number[]; b: readonly number[] } {
  if (kind === 'x') return { a: data.series.xA, b: data.series.xB }
  if (kind === 'v') return { a: data.series.vA, b: data.series.vB }
  return { a: data.series.aA, b: data.series.aB }
}
