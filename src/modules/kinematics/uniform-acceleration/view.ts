/**
 * 标尺范围与物理坐标 → 屏幕坐标映射
 *
 * 统一比例体系：标尺刻度、轨道、小车尺寸、位移箭头、速度箭头全部使用同一个 scale
 *   screenX = originX + physicalX × scale
 * 其中 originX 是零点在屏幕上的位置，scale 是每米对应的像素数。
 */

import { motionRange, type MotionParams } from './physics'

/** 小车的物理长度（米），用于让小车视觉尺寸随标尺比例同步缩放 */
export const CAR_LENGTH_M = 2.4
export const CAR_MIN_PX = 56
export const CAR_MAX_PX = 160
export const VIEW_MARGIN_PX = 16
/** 最小显示跨度（米），保证短距离实验也有合适比例 */
export const MIN_SPAN_M = 5

export interface ViewRange {
  min: number
  max: number
}

/**
 * 目标显示范围：在实验开始前或参数发生实质变化时计算一次，
 * 运动过程中保持不变，避免标尺抖动。
 */
export function targetRange(p: MotionParams): ViewRange {
  const r = motionRange(p)
  const span = Math.max(r.max - r.min, MIN_SPAN_M)
  const pad = span * 0.08
  return { min: r.min - pad, max: r.max + pad }
}

/** 平滑逼近目标范围：参数变化时标尺平滑过渡而不是瞬间跳变 */
export function approachRange(cur: ViewRange, target: ViewRange, k = 0.2): ViewRange {
  const dMin = target.min - cur.min
  const dMax = target.max - cur.max
  if (Math.abs(dMin) < 1e-4 && Math.abs(dMax) < 1e-4) return target
  return { min: cur.min + dMin * k, max: cur.max + dMax * k }
}

/** 小车即将超出当前显示范围时的平滑扩展（保证小车不会跑出画面消失） */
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

function clampCar(px: number): number {
  return Math.min(CAR_MAX_PX, Math.max(CAR_MIN_PX, px))
}

export interface Mapping {
  /** 每米对应的像素数 */
  scale: number
  /** 零点（x=0）在屏幕上的位置 */
  originX: number
  /** 小车屏幕宽度（由统一比例决定并夹取上下限） */
  carW: number
  minX: number
  maxX: number
  toScreen: (physicalX: number) => number
}

export function createMapping(viewWidth: number, range: ViewRange): Mapping {
  const span = Math.max(range.max - range.min, 1e-6)
  // 小车宽度依赖 scale，scale 又依赖可用宽度：迭代两次即可收敛
  let carW = clampCar((CAR_LENGTH_M * (viewWidth - VIEW_MARGIN_PX * 2)) / span)
  let scale = Math.max(viewWidth - carW - VIEW_MARGIN_PX * 2, 40) / span
  carW = clampCar(CAR_LENGTH_M * scale)
  scale = Math.max(viewWidth - carW - VIEW_MARGIN_PX * 2, 40) / span

  const originX = VIEW_MARGIN_PX + carW / 2 + (0 - range.min) * scale
  const minX = VIEW_MARGIN_PX + carW / 2
  const maxX = Math.max(viewWidth - VIEW_MARGIN_PX - carW / 2, minX)
  return {
    scale,
    originX,
    carW,
    minX,
    maxX,
    toScreen: (x: number) => Math.min(maxX, Math.max(minX, originX + x * scale)),
  }
}

/** 速度箭头长度：按统一比例（该速度下 τ 秒内通过的距离），并夹取上限避免出界 */
export function speedArrowLength(v: number, scale: number, tau = 0.5, maxLen = 150): number {
  return Math.min(Math.abs(v) * scale * tau, maxLen)
}
