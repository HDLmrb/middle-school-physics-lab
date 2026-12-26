/**
 * 阶段 E3 —— 展示层数据编排（纯函数，不复制物理公式）
 *
 * 仅调用阶段 C leastSquaresFit；按估算点 index 管理手动排除与残差映射。
 * 聚焦范围只影响可见纵轴边界，不修改学生原始数据、排除集合或拟合输入。
 */

import { leastSquaresFit } from '../../physics'
import type {
  EstimatedVelocityPoint,
  LinearFit,
  TheoryVelocityPoint,
} from '../../types'
import type { ProgressiveDerived } from './derived'
import type { MeasurementRecordsState } from './records'

export interface FocusRange {
  min: number
  max: number
}

export interface FitSelectionResult {
  /** 实际参与拟合的估算点（按原顺序） */
  points: EstimatedVelocityPoint[]
  fit: LinearFit | null
  /** 按估算点 index 映射的残差，避免按原始数组下标错配 */
  residualsByIndex: Record<number, number>
  /** 排除集合中不存在的 index（自动忽略） */
  ignoredExcludedIndices: number[]
  status: 'no-estimates' | 'insufficient-after-exclude' | 'two-points' | 'ready'
}

/** 按 index 过滤拟合输入；不存在的 index 自动忽略 */
export function selectFitPoints(
  estimates: readonly EstimatedVelocityPoint[],
  excludedIndices: readonly number[],
): { points: EstimatedVelocityPoint[]; ignored: number[] } {
  const validIndices = new Set(estimates.map(e => e.index))
  const ignored = excludedIndices.filter(i => !validIndices.has(i))
  const excluded = new Set(excludedIndices.filter(i => validIndices.has(i)))
  return {
    points: estimates.filter(e => !excluded.has(e.index)),
    ignored,
  }
}

/** 默认不传 threshold；少于 2 点不拟合 */
export function computeFitSelection(
  estimates: readonly EstimatedVelocityPoint[] | null,
  excludedIndices: readonly number[],
): FitSelectionResult {
  const { points, ignored } = selectFitPoints(estimates ?? [], excludedIndices)
  const residualsByIndex: Record<number, number> = {}
  if (points.length < 2) {
    return {
      points,
      fit: null,
      residualsByIndex,
      ignoredExcludedIndices: ignored,
      status: estimates && estimates.length > 0 ? 'insufficient-after-exclude' : 'no-estimates',
    }
  }
  const fit = leastSquaresFit(points)
  points.forEach((p, i) => { residualsByIndex[p.index] = fit.residuals[i] })
  return {
    points,
    fit,
    residualsByIndex,
    ignoredExcludedIndices: ignored,
    status: points.length === 2 ? 'two-points' : 'ready',
  }
}

/** 完整范围：包含全部理论速度与全部有效学生估算点，并留 10% 边距 */
export function fullRangeBounds(
  theory: readonly TheoryVelocityPoint[],
  estimates: readonly EstimatedVelocityPoint[],
): FocusRange {
  const values = [...theory.map(p => p.vTrue), ...estimates.map(p => p.vEst)]
  if (values.length === 0) return { min: 0, max: 1 }
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const span = rawMax - rawMin || Math.max(Math.abs(rawMax), 1)
  const pad = span * 0.1
  return { min: rawMin - pad, max: rawMax + pad }
}

/** 校验学生输入的聚焦纵轴范围：必须为有限数且 min < max */
export function validateFocusRange(
  minText: string,
  maxText: string,
): { valid: boolean; range: FocusRange | null; message: string | null } {
  const min = Number(minText.trim())
  const max = Number(maxText.trim())
  if (minText.trim() === '' || maxText.trim() === '' || !Number.isFinite(min) || !Number.isFinite(max)) {
    return { valid: false, range: null, message: '请输入有效的纵轴最小值与最大值。' }
  }
  if (!(min < max)) {
    return { valid: false, range: null, message: '纵轴最小值必须小于最大值。' }
  }
  return { valid: true, range: { min, max }, message: null }
}

/** 仅统计可见纵轴窗口之外的学生数据点，不修改任何数据 */
export function outsideFocusEstimates(
  estimates: readonly EstimatedVelocityPoint[],
  range: FocusRange,
): EstimatedVelocityPoint[] {
  return estimates.filter(e => e.vEst < range.min || e.vEst > range.max)
}

export interface ResultTableRow {
  index: number
  dotIndex: number | null
  t: number
  /** 学生确认原文；p0 为固定零点约定 */
  rawReading: string | null
  dCm: number | null
  origin: boolean
  sparse: boolean
  xCar: number | null
  deltaX: number | null
  deltaL: number | null
  avgVelocity: number | null
  vEst: number | null
}

/** 按计数点 index 从 E2 记录与阶段 C 派生数据中组装表格行，不填充理论值 */
export function buildResultRows(
  state: MeasurementRecordsState,
  derived: ProgressiveDerived,
): ResultTableRow[] {
  const sparse = new Set(derived.sparseIndices)
  const pointByIndex = new Map((derived.studentPoints ?? []).map(p => [p.index, p]))
  const intervalByIndex = new Map((derived.intervals ?? []).map(d => [d.index, d]))
  const estimateByIndex = new Map((derived.estimates ?? []).map(e => [e.index, e]))

  return state.countPoints.map(cp => {
    const j = cp.index
    if (j === 0) {
      const originPoint = pointByIndex.get(0)
      return {
        index: 0,
        dotIndex: cp.dotIndex,
        t: cp.t,
        rawReading: '0.00',
        dCm: 0,
        origin: true,
        sparse: false,
        xCar: originPoint?.xCar ?? null,
        deltaX: null,
        deltaL: null,
        avgVelocity: null,
        vEst: null,
      }
    }
    const record = state.points[j - 1]?.confirmedReading ?? null
    const isSparse = sparse.has(j)
    const pt = isSparse ? undefined : pointByIndex.get(j)
    const interval = isSparse ? undefined : intervalByIndex.get(j)
    const est = isSparse ? undefined : estimateByIndex.get(j)
    return {
      index: j,
      dotIndex: cp.dotIndex,
      t: cp.t,
      rawReading: record?.rawReading ?? null,
      dCm: record?.dCm ?? null,
      origin: false,
      sparse: isSparse,
      xCar: pt?.xCar ?? null,
      deltaX: interval?.deltaX ?? null,
      deltaL: interval?.deltaL ?? null,
      avgVelocity: interval?.avgVelocity ?? null,
      vEst: est?.vEst ?? null,
    }
  })
}

/** m=10 时核对 E3 理论数据与 derived.analysis 的理论数据一致 */
export function theoryMatchesAnalysis(
  theoryBundle: { theory: { points: readonly { index: number; dM: number }[] }; vChart: { theory: readonly TheoryVelocityPoint[] } },
  analysis: { theory: { points: readonly { index: number; dM: number }[] }; vChart: { theory: readonly TheoryVelocityPoint[] } } | null | undefined,
): boolean {
  if (!analysis) return false
  if (theoryBundle.theory.points.length !== analysis.theory.points.length) return false
  if (theoryBundle.vChart.theory.length !== analysis.vChart.theory.length) return false
  return theoryBundle.theory.points.every((p, i) => {
    const q = analysis.theory.points[i]
    return p.index === q.index && Math.abs(p.dM - q.dM) < 1e-9
  }) && theoryBundle.vChart.theory.every((p, i) => {
    const q = analysis.vChart.theory[i]
    return p.index === q.index && Math.abs(p.t - q.t) < 1e-9 && Math.abs(p.vTrue - q.vTrue) < 1e-9
  })
}
