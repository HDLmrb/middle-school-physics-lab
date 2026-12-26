/**
 * 阶段 E2 —— 渐进测量门禁与阶段 C 接口编排
 *
 * 严格只调用阶段 C 现有函数：generateCountPoints / deriveMapping / countDeltaT /
 * mapStudentReadings / buildIntervals / buildStudentEstimates / analyze。
 * 不复制任何物理公式，不自行指定 μ，不使用理论数据补齐学生读数。
 */

import { buildIntervals, buildStudentEstimates, analyze } from '../../analysis'
import { countDeltaT, deriveMapping } from '../../physics'
import { generateCountPoints } from '../../sampling'
import { mapStudentReadings } from '../../tape'
import type {
  AnalysisBundle,
  CountPoint,
  EstimatedVelocityPoint,
  IntervalData,
  KinematicParams,
  StudentReading,
  StudentTapePoint,
} from '../../types'
import type { ConfirmedReading, MeasurementRecordsState } from './records'

export interface CallRecord {
  api: string
  inputCount: number
  outputCount: number
}

export interface ProgressiveDerived {
  /** 自 p1 起连续成功确认的测量点数 0..10（不含 p0） */
  prefixLength: number
  /** 始终由阶段 C countPoints[0] 构造的 p0 基准（非物理分析调用） */
  originBaseline: StudentReading
  /** 含 p0 基准的连续 StudentReading[]；m=0 时为空数组 */
  studentReadings: StudentReading[]
  /** 本轮实际调用的阶段 C 接口记录，用于门禁核查与诊断 */
  callLog: CallRecord[]
  studentPoints: StudentTapePoint[] | null
  intervals: IntervalData[] | null
  estimates: EstimatedVelocityPoint[] | null
  analysis: AnalysisBundle | null
  completeReady: boolean
  derivedRevision: number
  reason: string | null
  /** 已确认但因不连续而未纳入前缀的计数点编号 */
  sparseIndices: number[]
  mappingMu: 1 | -1 | null
}

/** p0 基准：index / dotIndex / t 全部来自阶段 C countPoints[0]，dCm 固定 0 */
export function buildOriginBaseline(params: KinematicParams): StudentReading {
  const p0 = generateCountPoints(params)[0]
  return { index: p0.index, dotIndex: p0.dotIndex, t: p0.t, dCm: 0 }
}

/** 将学生已确认记录映射为阶段 C StudentReading；index/dotIndex/t 以阶段 C 为准 */
export function toStudentReading(
  record: ConfirmedReading,
  countPoints: readonly CountPoint[],
): StudentReading {
  const cp = countPoints[record.index]
  return { index: cp.index, dotIndex: cp.dotIndex, t: cp.t, dCm: record.dCm }
}

/** 调用前的完整性检查：连续序号、阶段 C 时间轴对齐、非负有限、μ 已由阶段 C 推导 */
export function assertStudentReadings(
  readings: readonly StudentReading[],
  countPoints: readonly CountPoint[],
  params: KinematicParams,
): void {
  const mapping = deriveMapping(params)
  if (mapping.mu === null || !mapping.oneWay) {
    throw new RangeError('阶段 C 未推导出有效单向 μ，禁止由非负读数恢复小车坐标')
  }
  readings.forEach((r, j) => {
    const cp = countPoints[j]
    if (r.index !== j || r.dotIndex !== cp.dotIndex || Math.abs(r.t - cp.t) > 1e-9) {
      throw new RangeError(`学生读数 ${j} 与阶段 C 计数点时间轴不对齐`)
    }
    if (!Number.isFinite(r.dCm) || r.dCm < 0) {
      throw new RangeError(`学生读数 ${j} 必须为非负有限数，实际：${String(r.dCm)}`)
    }
  })
}

export function computeDerived(state: MeasurementRecordsState): ProgressiveDerived {
  const { params, countPoints, points, derivedRevision } = state
  const mapping = deriveMapping(params)
  const prefix: ConfirmedReading[] = []
  const sparseIndices: number[] = []
  let broken = false
  for (const point of points) {
    if (point.confirmedReading) {
      if (broken) sparseIndices.push(point.index)
      else prefix.push(point.confirmedReading)
    } else if (!broken) {
      broken = true
    }
  }
  const m = prefix.length
  const origin = buildOriginBaseline(params)
  const base: ProgressiveDerived = {
    prefixLength: m,
    originBaseline: origin,
    studentReadings: [] as StudentReading[],
    callLog: [] as CallRecord[],
    studentPoints: null,
    intervals: null,
    estimates: null,
    analysis: null,
    completeReady: false,
    derivedRevision,
    reason: null as string | null,
    sparseIndices,
    mappingMu: mapping.mu,
  }

  // m = 0：不调用任何物理分析函数
  if (m === 0) {
    base.reason = '尚未完成 p1 的测量，暂时不能计算分析结果。'
    if (sparseIndices.length > 0) {
      base.reason += ` 已录入的 p${sparseIndices.join('、p')} 读数已保存，待前序点完成后纳入连续前缀。`
    }
    return base
  }

  const readings = [origin, ...prefix.map(r => toStudentReading(r, countPoints))]
  base.studentReadings = readings
  assertStudentReadings(readings, countPoints, params)

  const deltaT = countDeltaT(params.countIntervalPeriods, params.frequencyHz)
  const sparseNote = sparseIndices.length > 0
    ? ` 非连续已录入点 p${sparseIndices.join('、p')} 已保存，不纳入连续前缀计算。`
    : ''

  // m = 1：仅基础位置数据
  if (m === 1) {
    const studentPoints = mapStudentReadings(readings, params.x0, mapping)
    base.studentPoints = studentPoints
    base.callLog.push({ api: 'mapStudentReadings', inputCount: 2, outputCount: studentPoints.length })
    base.reason = `连续前缀 p0–p1 已形成 2 个位置点；完成 p2 后可形成区间数据，完成 p3 后可估算中间时刻速度。${sparseNote}`
    return base
  }

  // m = 10：唯一允许调用完整 analyze 的分支，不重复调用底层渐进接口
  if (m === 10) {
    const analysis = analyze({ params, studentReadings: readings })
    base.analysis = analysis
    base.studentPoints = analysis.student?.points ?? null
    base.intervals = analysis.student?.distances ?? null
    base.estimates = analysis.student?.estimates ?? null
    base.completeReady = true
    base.callLog.push({ api: 'analyze', inputCount: readings.length, outputCount: analysis.student?.estimates.length ?? 0 })
    return base
  }

  // m = 2：基础位置数据 + 区间数据，不调用估算
  const studentPoints = mapStudentReadings(readings, params.x0, mapping)
  const intervals = buildIntervals(studentPoints, deltaT)
  base.studentPoints = studentPoints
  base.intervals = intervals
  base.callLog.push({ api: 'mapStudentReadings', inputCount: m + 1, outputCount: studentPoints.length })
  base.callLog.push({ api: 'buildIntervals', inputCount: studentPoints.length, outputCount: intervals.length })
  if (m === 2) {
    base.reason = `连续前缀 p0–p2 已形成 3 个位置点、2 个区间数据；完成 p3 后启用中间时刻速度估算。${sparseNote}`
    return base
  }

  // m = 3..9：位置 + 区间 + 中间时刻速度估算；不调用完整 analyze
  const estimates = buildStudentEstimates(studentPoints, deltaT)
  base.estimates = estimates
  base.callLog.push({ api: 'buildStudentEstimates', inputCount: studentPoints.length, outputCount: estimates.length })
  base.reason = `连续前缀 p0–p${m} 的渐进估算可用；再完成 ${10 - m} 个计数点后即可查看完整分析结果。${sparseNote}`
  return base
}
