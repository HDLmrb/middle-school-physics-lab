/**
 * 打点计时器虚拟实验模块 —— 速度、加速度与 v-t 图分层数据处理
 *
 * 仅做数据编排，全部物理公式调用 physics.ts（唯一公式源）。
 * 理论瞬时速度与学生测量估算速度严格分层，不互相覆盖，不自动删异常点。
 */

import {
  averageVelocity,
  assertParams,
  countDeltaT,
  cumulativePathLength,
  deriveMapping,
  intervalDisplacement,
  intervalPathLength,
  leastSquaresFit,
  midpointVelocityEstimate,
  stateAt,
} from './physics'
import { generateCountPoints, generateDotTimes } from './sampling'
import { buildTheoryTape, mapStudentReadings } from './tape'
import type {
  AnalysisBundle,
  EstimatedVelocityPoint,
  IntervalData,
  KinematicParams,
  StudentReading,
  TheoryVelocityPoint,
} from './types'

type PositionedPoint = { index: number; dotIndex?: number; t: number; xCar: number }

/** 区间位移/路程/累计路程/平均速度（带符号位移与非负路程分离） */
export function buildIntervals(points: readonly PositionedPoint[], deltaT: number): IntervalData[] {
  if (!Number.isFinite(deltaT) || deltaT <= 0) {
    throw new RangeError(`计数点时间间隔必须为正有限数，实际：${String(deltaT)}`)
  }
  const result: IntervalData[] = []
  let cumulativeL = 0
  for (let j = 1; j < points.length; j += 1) {
    const prev = points[j - 1]
    const curr = points[j]
    const deltaX = intervalDisplacement(prev.xCar, curr.xCar)
    const deltaL = intervalPathLength(deltaX)
    cumulativeL = cumulativePathLength(cumulativeL, deltaX)
    result.push({
      index: j,
      fromIndex: prev.index,
      toIndex: curr.index,
      tFrom: prev.t,
      tTo: curr.t,
      deltaX,
      deltaL,
      cumulativeL,
      avgVelocity: averageVelocity(deltaX, deltaT),
    })
  }
  return result
}

/** 学生测量层中间时刻速度估算值：v_est,j = (x_{j+1} − x_{j−1}) / (2·Δt) */
export function buildStudentEstimates(
  points: readonly PositionedPoint[],
  deltaT: number,
): EstimatedVelocityPoint[] {
  if (!Number.isFinite(deltaT) || deltaT <= 0) {
    throw new RangeError(`计数点时间间隔必须为正有限数，实际：${String(deltaT)}`)
  }
  const result: EstimatedVelocityPoint[] = []
  for (let j = 1; j < points.length - 1; j += 1) {
    result.push({
      index: points[j].index,
      dotIndex: points[j].dotIndex ?? points[j].index,
      t: points[j].t,
      vEst: midpointVelocityEstimate(points[j - 1].xCar, points[j + 1].xCar, deltaT),
      source: 'student-estimate',
    })
  }
  return result
}

/** 理论层瞬时速度（解析式 v(t)，标「模型值」，与估算值分层） */
export function buildTheoryVelocities(
  params: KinematicParams,
  points: readonly { index: number; dotIndex: number; t: number }[],
): TheoryVelocityPoint[] {
  return points.map(p => ({
    index: p.index,
    dotIndex: p.dotIndex,
    t: p.t,
    vTrue: stateAt(params, p.t).v,
    source: 'theory-instantaneous' as const,
  }))
}

export interface AnalyzeOptions {
  params: KinematicParams
  /** 学生刻度尺读数（cm）；缺省则仅生成理论层 */
  studentReadings?: readonly StudentReading[]
  /** 残差只读标记阈值（m/s）；不传则不标记，任何情况下不删点 */
  residualThreshold?: number
}

/** 完整分层数据链总入口 */
export function analyze(options: AnalyzeOptions): AnalysisBundle {
  const { params, studentReadings, residualThreshold } = options
  assertParams(params)
  const mapping = deriveMapping(params)
  const tDot = 1 / params.frequencyHz
  const deltaT = countDeltaT(params.countIntervalPeriods, params.frequencyHz)
  const dots = generateDotTimes(params)
  const countPoints = generateCountPoints(params, dots)
  const theoryPoints = buildTheoryTape(params, countPoints)

  const theoryVelocities = buildTheoryVelocities(params, countPoints)
  const theoryDistances = buildIntervals(theoryPoints, deltaT)
  const signedMaterialDeltas = theoryPoints.map(p => p.deltaXi)

  let student: AnalysisBundle['student'] = null
  let studentEstimates: EstimatedVelocityPoint[] = []

  if (studentReadings !== undefined) {
    if (studentReadings.length !== countPoints.length) {
      throw new RangeError(
        `学生读数数量 ${studentReadings.length} 与计数点数量 ${countPoints.length} 不一致`,
      )
    }
    studentReadings.forEach((r, j) => {
      const cp = countPoints[j]
      if (r.index !== cp.index || r.dotIndex !== cp.dotIndex || Math.abs(r.t - cp.t) > 1e-9) {
        throw new RangeError(`学生读数 ${j} 与统一计数点时间轴不对齐`)
      }
    })
    const studentPoints = mapStudentReadings(studentReadings, params.x0, mapping)
    studentEstimates = buildStudentEstimates(studentPoints, deltaT)
    student = {
      points: studentPoints,
      distances: buildIntervals(studentPoints, deltaT),
      estimates: studentEstimates,
    }
  }

  const studentFit = studentEstimates.length >= 2
    ? leastSquaresFit(studentEstimates, residualThreshold)
    : null

  return {
    params,
    mapping,
    tDot,
    deltaTCount: deltaT,
    dots,
    countPoints,
    theory: {
      points: theoryPoints,
      distances: theoryDistances,
      signedMaterialDeltas,
    },
    student,
    vChart: {
      deltaTCount: deltaT,
      theory: theoryVelocities,
      student: studentEstimates,
      studentFit,
    },
  }
}
