/**
 * 等比例二维物理坐标 ↔ 屏幕坐标映射（纯数学，无 Canvas/DOM 依赖）。
 *
 * 横纵使用同一 scale，避免轨迹斜率与矢量方向因屏幕宽高比而失真；
 * 屏幕 y 轴向下，故物理 y 取负号。
 */

import type { Insets, Mapping2D, PlaneBounds, ScreenPoint, Vec2, ViewportSize } from './types'

const ZERO_INSETS: Readonly<Insets> = Object.freeze({ left: 0, right: 0, top: 0, bottom: 0 })

function normalizeInsets(insets: number | Partial<Insets>): Insets {
  if (typeof insets === 'number') {
    return { left: insets, right: insets, top: insets, bottom: insets }
  }
  return { ...ZERO_INSETS, ...insets }
}

export function createPlaneMapping(
  viewport: ViewportSize,
  bounds: PlaneBounds,
  insets: number | Partial<Insets> = 0,
): Mapping2D {
  const pad = normalizeInsets(insets)
  if (!Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) || viewport.width <= 0 || viewport.height <= 0) {
    throw new RangeError('视口宽高须为有限正数')
  }
  const spanX = bounds.xMax - bounds.xMin
  const spanY = bounds.yMax - bounds.yMin
  if (![bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].every(Number.isFinite) || spanX <= 0 || spanY <= 0) {
    throw new RangeError('绘图区边界须为有限数且 xMax > xMin、yMax > yMin')
  }
  const usableW = viewport.width - pad.left - pad.right
  const usableH = viewport.height - pad.top - pad.bottom
  if (usableW <= 0 || usableH <= 0) {
    throw new RangeError('内边距不得超过视口尺寸')
  }

  const scale = Math.min(usableW / spanX, usableH / spanY)
  const offsetX = (usableW - spanX * scale) / 2
  const offsetY = (usableH - spanY * scale) / 2
  const origin: ScreenPoint = {
    x: pad.left + offsetX + (0 - bounds.xMin) * scale,
    y: pad.top + offsetY + (bounds.yMax - 0) * scale,
  }

  const mapping: Mapping2D = {
    scale,
    origin,
    viewport: { ...viewport },
    bounds: { ...bounds },
    insets: pad,
    toScreen(p: Vec2): ScreenPoint {
      return { x: origin.x + p.x * scale, y: origin.y - p.y * scale }
    },
    toPhysical(p: ScreenPoint): Vec2 {
      return { x: (p.x - origin.x) / scale, y: (origin.y - p.y) / scale }
    },
  }
  return mapping
}
