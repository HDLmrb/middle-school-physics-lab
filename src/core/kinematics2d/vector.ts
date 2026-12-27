/**
 * 二维向量纯函数库（与场景、React、Canvas、DOM 完全解耦）。
 *
 * 提供加减、数乘、模长、方向、点积、单位化、正交分解与合成，
 * 以及面向浮点误差的容差工具。
 */

import type { Vec2 } from './types'

/** 默认容差：用于判定零矢量、零分量与平行/垂直等退化情况 */
export const VECTOR_EPS = 1e-9

export const ZERO: Readonly<Vec2> = Object.freeze({ x: 0, y: 0 })

/** 消除 cos(π/2) ≈ 6.12e-17 一类残差，避免虚假的超长渡河时间 */
export function cleanZero(value: number, eps = VECTOR_EPS): number {
  return Number.isFinite(value) && Math.abs(value) <= eps ? 0 : value
}

export function isZero(v: Vec2, eps = VECTOR_EPS): boolean {
  return Math.hypot(v.x, v.y) <= eps
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y }
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y }
}

export function scale(v: Vec2, k: number): Vec2 {
  return { x: v.x * k, y: v.y * k }
}

export function lengthSq(v: Vec2): number {
  return v.x * v.x + v.y * v.y
}

export function length(v: Vec2): number {
  return Math.hypot(v.x, v.y)
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y
}

/** 相对 +x 轴的标准数学角度（弧度），零矢量返回 null */
export function angleOf(v: Vec2, eps = VECTOR_EPS): number | null {
  return isZero(v, eps) ? null : Math.atan2(v.y, v.x)
}

/** 单位方向矢量；零矢量返回 null，不做除零 */
export function unitOf(v: Vec2, eps = VECTOR_EPS): Vec2 | null {
  const len = length(v)
  return len <= eps ? null : { x: v.x / len, y: v.y / len }
}

/** 由模长与相对 +x 轴角度（弧度）构造矢量 */
export function fromPolar(magnitude: number, angleRad: number): Vec2 {
  return { x: magnitude * Math.cos(angleRad), y: magnitude * Math.sin(angleRad) }
}

/**
 * 由模长与相对 +y 轴方位角（弧度）构造矢量。
 * 方位角向下游（+x）偏转为正、向上游（-x）偏转为负：
 * x = magnitude·sinθ，y = magnitude·cosθ。
 */
export function fromBearing(magnitude: number, bearingRad: number): Vec2 {
  return {
    x: cleanZero(magnitude * Math.sin(bearingRad)),
    y: cleanZero(magnitude * Math.cos(bearingRad)),
  }
}

/** 正交分解：返回 x、y 两个分矢量 */
export function decompose(v: Vec2): { x: Vec2; y: Vec2 } {
  return { x: { x: v.x, y: 0 }, y: { x: 0, y: v.y } }
}

/** 正交合成：由 x、y 分量合成矢量 */
export function compose(x: number, y: number): Vec2 {
  return { x, y }
}

/** 两矢量在容差内相等 */
export function equals(a: Vec2, b: Vec2, eps = VECTOR_EPS): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps
}
