/**
 * 通用二维向量数学运算（纯函数、确定性，无 React / Canvas / DOM 依赖）。
 *
 * 基础算术复用 src/core/kinematics2d/vector.ts，不复制第二套实现，也不修改该文件。
 * 通用向量的零判定使用严格零（x === 0 且 y === 0）与非有限输入检查，
 * 不套用力学零力容差 F_ZERO_EPS，以保证方向计算对向量尺度不变。
 * 本模块不含力的 line/ray 语义、解的分类、参数化或教学提示。
 */

import type { Vec2 } from './types'
import {
  CLOSURE_ABS_EPS,
  CLOSURE_REL_EPS,
  DIR_PARALLEL_EPS,
} from './tolerance'
import {
  add,
  dot,
  length as magnitude,
  scale,
  sub as subtract,
} from '../kinematics2d/vector'

export { add, subtract, scale, dot, magnitude }

/** 投影成功：value = scalar × onto（onto 的单位方向） */
export interface ProjectionSuccess {
  ok: true
  value: Vec2
  scalar: number
}

/** 投影失败原因：零方向、非有限输入、结果不可表示 */
export type ProjectionFailureReason =
  | 'zero-direction'
  | 'non-finite-input'
  | 'non-finite-result'

export interface ProjectionFailure {
  ok: false
  reason: ProjectionFailureReason
}

export type ProjectionResult = ProjectionSuccess | ProjectionFailure

/** 两方向线性组合求解成功：target = coefficient1 × direction1 + coefficient2 × direction2 */
export interface LinearCombinationSuccess {
  ok: true
  coefficient1: number
  coefficient2: number
}

/** 两方向线性组合求解失败原因：零方向、平行方向、非有限输入、结果不可表示 */
export type LinearCombinationFailureReason =
  | 'degenerate-direction'
  | 'parallel-directions'
  | 'non-finite-input'
  | 'non-finite-result'

export interface LinearCombinationFailure {
  ok: false
  reason: LinearCombinationFailureReason
}

export type LinearCombinationResult =
  | LinearCombinationSuccess
  | LinearCombinationFailure

/** 矢量闭合判断结果；epsilon 与 threshold 与调用方输入采用同一数值单位 */
export interface ClosedResult {
  epsilon: number
  threshold: number
  closed: boolean
}

const isFiniteVec = (v: Vec2): boolean =>
  Number.isFinite(v.x) && Number.isFinite(v.y)

const isZeroVec = (v: Vec2): boolean => v.x === 0 && v.y === 0

const maxAbs = (v: Vec2): number => Math.max(Math.abs(v.x), Math.abs(v.y))

/** 二维叉积（标量）：a.x·b.y − a.y·b.x */
export function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x
}

/**
 * 单位方向矢量；严格零向量或非有限输入返回 null（唯一语义：方向不可定义）。
 * 通过最大分量缩放计算模长，避免平方溢出/下溢；极小与极大非零向量保持尺度不变。
 */
export function normalize(v: Vec2): Vec2 | null {
  if (!isFiniteVec(v) || isZeroVec(v)) return null
  const m = maxAbs(v)
  const sx = v.x / m
  const sy = v.y / m
  const h = Math.hypot(sx, sy)
  return { x: sx / h, y: sy / h }
}

/** 相对 +x 轴的弧度方向角，取值 (−π, π]；严格零向量或非有限输入返回 null */
export function angle(v: Vec2): number | null {
  if (!isFiniteVec(v) || isZeroVec(v)) return null
  return Math.atan2(v.y, v.x)
}

/** 绕原点逆时针旋转 angleRad 弧度 */
export function rotate(v: Vec2, angleRad: number): Vec2 {
  const c = Math.cos(angleRad)
  const s = Math.sin(angleRad)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

/**
 * 正交投影：将 v 投影到 onto 所在方向。
 * value 为投影矢量（尺度不变），scalar 为相对原始 onto 的倍数（随 onto 尺度反比变化）；
 * 通过单位方向计算避免 dot(onto,onto) 的平方溢出/下溢。
 * onto 严格为零返回 'zero-direction'；非有限输入返回 'non-finite-input'；
 * 结果超出 double 可表示范围返回 'non-finite-result'。不修改输入。
 */
export function project(v: Vec2, onto: Vec2): ProjectionResult {
  if (!isFiniteVec(v) || !isFiniteVec(onto)) {
    return { ok: false, reason: 'non-finite-input' }
  }
  if (isZeroVec(onto)) return { ok: false, reason: 'zero-direction' }
  const u = normalize(onto)
  if (u === null) return { ok: false, reason: 'zero-direction' }
  const projectionLength = dot(v, u)
  const value = scale(u, projectionLength)
  const scalar = projectionLength / magnitude(onto)
  if (
    !Number.isFinite(projectionLength) ||
    !isFiniteVec(value) ||
    !Number.isFinite(scalar)
  ) {
    return { ok: false, reason: 'non-finite-result' }
  }
  return { ok: true, scalar, value }
}

const scaledCoefficient = (
  unitCoeff: number,
  targetScale: number,
  dirLength: number,
): number => {
  const ratio = targetScale / dirLength
  return Number.isFinite(ratio)
    ? unitCoeff * ratio
    : (unitCoeff / dirLength) * targetScale
}

/**
 * 两方向线性组合纯数学求解：target = a × direction1 + b × direction2，a、b ∈ ℝ。
 *
 * 先对两方向单位化，再以无量纲 |sinΔ| = |cross(û₁,û₂)| ≤ DIR_PARALLEL_EPS 判平行；
 * 方向尺度变化只改变系数，不改变方向关系判定。
 * 严格零方向返回 'degenerate-direction'，非有限输入返回 'non-finite-input'，
 * 系数不可表示返回 'non-finite-result'。
 * 不含 line/ray 语义、候选枚举、参数化或教学文案，不修改输入。
 */
export function solveLinearCombination2D(
  target: Vec2,
  direction1: Vec2,
  direction2: Vec2,
): LinearCombinationResult {
  if (!isFiniteVec(target) || !isFiniteVec(direction1) || !isFiniteVec(direction2)) {
    return { ok: false, reason: 'non-finite-input' }
  }
  if (isZeroVec(direction1) || isZeroVec(direction2)) {
    return { ok: false, reason: 'degenerate-direction' }
  }
  const u1 = normalize(direction1)
  const u2 = normalize(direction2)
  if (u1 === null || u2 === null) {
    return { ok: false, reason: 'degenerate-direction' }
  }
  const det = cross(u1, u2)
  if (Math.abs(det) <= DIR_PARALLEL_EPS) {
    return { ok: false, reason: 'parallel-directions' }
  }
  if (isZeroVec(target)) {
    return { ok: true, coefficient1: 0, coefficient2: 0 }
  }
  const m = maxAbs(target)
  const ts = { x: target.x / m, y: target.y / m }
  const a1s = cross(ts, u2) / det
  const a2s = cross(u1, ts) / det
  const coefficient1 = scaledCoefficient(a1s, m, magnitude(direction1))
  const coefficient2 = scaledCoefficient(a2s, m, magnitude(direction2))
  if (!Number.isFinite(coefficient1) || !Number.isFinite(coefficient2)) {
    return { ok: false, reason: 'non-finite-result' }
  }
  return { ok: true, coefficient1, coefficient2 }
}

/**
 * 统一矢量闭合判断：ε = |resultant − Σparts|，
 * 闭合判据 ε ≤ max(CLOSURE_ABS_EPS, CLOSURE_REL_EPS × max(1, |resultant|))。
 *
 * 始终使用传入的原始 resultant 与实际 parts：不把近零合力归零，
 * 不把近似共线当作严格共线，不生成业务警告，不修改输入。
 * 非有限输入返回 { epsilon: Infinity, threshold: Infinity, closed: false }。
 */
export function isClosed(resultant: Vec2, parts: readonly Vec2[]): ClosedResult {
  if (!isFiniteVec(resultant) || parts.some((part) => !isFiniteVec(part))) {
    return { epsilon: Infinity, threshold: Infinity, closed: false }
  }
  let sumX = 0
  let sumY = 0
  for (const part of parts) {
    sumX += part.x
    sumY += part.y
  }
  const epsilon = magnitude({
    x: resultant.x - sumX,
    y: resultant.y - sumY,
  })
  const threshold = Math.max(
    CLOSURE_ABS_EPS,
    CLOSURE_REL_EPS * Math.max(1, magnitude(resultant)),
  )
  // 中间求和或模长溢出时 epsilon / threshold 可能为 Infinity；
  // 禁止 Infinity <= Infinity 误报闭合，不可可靠表示时保守判 false。
  const closed =
    Number.isFinite(epsilon) && Number.isFinite(threshold) && epsilon <= threshold
  return { epsilon, threshold, closed }
}
