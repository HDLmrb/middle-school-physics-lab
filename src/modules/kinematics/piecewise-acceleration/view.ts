/**
 * 标尺范围与物理坐标 → 屏幕坐标映射
 *
 * 统一比例：标尺刻度、轨道、位移箭头、速度箭头全部使用同一个 scale：
 *   screenX = originX + physicalX × scale
 * 小车视觉宽度只由视口宽度决定（不随标尺缩放变化），保证尺寸稳定。
 */

import type { MotionPlan } from './physics'

export const VIEW_MARGIN_PX = 16
export const MIN_SPAN_M = 8

export interface ViewRange {
  min: number
  max: number
}

/** 目标显示范围：包含 s₀、零点与全部阶段内速度过零极值 */
export function targetRange(plan: MotionPlan): ViewRange {
  const span = Math.max(plan.sMax - plan.sMin, MIN_SPAN_M)
  const pad = span * 0.08
  return { min: plan.sMin - pad, max: plan.sMax + pad }
}

export function approachRange(cur: ViewRange, target: ViewRange, k = 0.2): ViewRange {
  const dMin = target.min - cur.min
  const dMax = target.max - cur.max
  if (Math.abs(dMin) < 1e-4 && Math.abs(dMax) < 1e-4) return target
  return { min: cur.min + dMin * k, max: cur.max + dMax * k }
}

/** 物体接近边界时平滑扩展显示范围，避免负位置或反向运动被裁切 */
export function expandToContain(
  cur: ViewRange,
  position: number,
  halfWidthM: number,
  k = 0.25,
): ViewRange {
  const lo = position - halfWidthM
  const hi = position + halfWidthM
  let { min, max } = cur
  if (lo < min) min = min + (lo - min) * k
  if (hi > max) max = max + (hi - max) * k
  return min === cur.min && max === cur.max ? cur : { min, max }
}

export function carWidthFor(viewWidth: number): number {
  return viewWidth < 420 ? 60 : 76
}

export interface Mapping {
  scale: number
  originX: number
  carW: number
  minX: number
  maxX: number
  toScreen: (physicalX: number) => number
}

export function createMapping(viewWidth: number, range: ViewRange): Mapping {
  const carW = carWidthFor(viewWidth)
  const span = Math.max(range.max - range.min, 1e-6)
  const usable = Math.max(viewWidth - carW - VIEW_MARGIN_PX * 2, 40)
  const scale = usable / span
  const minX = VIEW_MARGIN_PX + carW / 2
  const maxX = Math.max(viewWidth - VIEW_MARGIN_PX - carW / 2, minX)
  const originX = minX + (0 - range.min) * scale
  return {
    scale,
    originX,
    carW,
    minX,
    maxX,
    toScreen: (x: number) => Math.min(maxX, Math.max(minX, originX + x * scale)),
  }
}

/** 速度箭头长度：按统一比例（该速度下 τ 秒通过的距离），夹取上限避免出界 */
export function speedArrowLength(v: number, scale: number, tau = 0.5, maxLen = 150): number {
  return Math.min(Math.abs(v) * scale * tau, maxLen)
}
