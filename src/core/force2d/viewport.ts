/**
 * force2d 纯数值二维视口系统（阶段 2B）。
 *
 * 不访问 DOM、window、Canvas 对象或浏览器事件；仅依赖 vector2d 的 Vec2 类型与本地纯类型。
 * 物理坐标 x 右正、y 上正；屏幕 CSS 坐标 x 右正、y 下正；横纵共用唯一 scale。
 * fit 与 fixed 共用中心定位规则：pan 不变时场景中心屏幕坐标与 scale 无关，
 * 但切换模式后物体视觉尺寸随 scale 变化（阶段 2A.2 F1）。
 */

import type { Vec2 } from '../vector2d/types'
import type {
  Insets,
  PlaneBounds,
  ScreenPoint,
  SurfaceMetrics,
  Viewport,
  ViewportMode,
  ViewportResult,
  ViewportSpec,
} from './types'

/** 零范围 contentBounds 且无有效 fixedScale 时的显示默认比例尺（非物理容差常量） */
export const DEFAULT_POINT_SCALE = 1

const ZERO_INSETS: Readonly<Insets> = Object.freeze({ left: 0, right: 0, top: 0, bottom: 0 })

function isValidMetrics(metrics: SurfaceMetrics): boolean {
  return (
    Number.isFinite(metrics.width) && metrics.width > 0 &&
    Number.isFinite(metrics.height) && metrics.height > 0 &&
    Number.isFinite(metrics.dpr) && metrics.dpr > 0 &&
    Number.isFinite(metrics.deviceWidth) && metrics.deviceWidth > 0 &&
    Number.isFinite(metrics.deviceHeight) && metrics.deviceHeight > 0
  )
}

function readInsets(raw: Partial<Insets> | undefined): Insets | null {
  const insets: Insets = { ...ZERO_INSETS, ...(raw ?? {}) }
  for (const value of [insets.left, insets.right, insets.top, insets.bottom]) {
    if (!Number.isFinite(value) || value < 0) return null
  }
  return insets
}

function isValidBounds(bounds: PlaneBounds): boolean {
  return (
    Number.isFinite(bounds.xMin) && Number.isFinite(bounds.xMax) &&
    Number.isFinite(bounds.yMin) && Number.isFinite(bounds.yMax) &&
    bounds.xMax >= bounds.xMin && bounds.yMax >= bounds.yMin
  )
}

function isValidScale(value: number | undefined): boolean {
  return value !== undefined && Number.isFinite(value) && value > 0
}

function isValidPoint(point: ScreenPoint): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y)
}

function makeViewport(
  mode: ViewportMode,
  scale: number,
  origin: ScreenPoint,
  pan: ScreenPoint,
  bounds: PlaneBounds,
  insets: Insets,
  metrics: SurfaceMetrics,
): Viewport {
  return {
    mode,
    scale,
    origin,
    pan,
    bounds,
    insets,
    metrics,
    toScreen(point: Vec2): ScreenPoint {
      return { x: origin.x + point.x * scale, y: origin.y - point.y * scale }
    },
    toPhysical(point: ScreenPoint): Vec2 {
      return { x: (point.x - origin.x) / scale, y: (origin.y - point.y) / scale }
    },
  }
}

export function createViewport(
  spec: ViewportSpec,
  contentBounds: PlaneBounds,
  metrics: SurfaceMetrics,
): ViewportResult {
  const insets = readInsets(spec.insets)
  if (!insets || !isValidMetrics(metrics)) return { ok: false, reason: 'invalid-surface' }

  const usableW = metrics.width - insets.left - insets.right
  const usableH = metrics.height - insets.top - insets.bottom
  if (usableW <= 0 || usableH <= 0) return { ok: false, reason: 'invalid-surface' }

  if (!isValidBounds(contentBounds)) return { ok: false, reason: 'invalid-bounds' }

  if (spec.mode !== 'fit' && spec.mode !== 'fixed') return { ok: false, reason: 'invalid-spec' }
  const pan: ScreenPoint = { x: spec.pan?.x ?? 0, y: spec.pan?.y ?? 0 }
  if (!isValidPoint(pan)) return { ok: false, reason: 'invalid-spec' }
  if (
    (spec.minScale !== undefined && !isValidScale(spec.minScale)) ||
    (spec.maxScale !== undefined && !isValidScale(spec.maxScale)) ||
    (spec.minScale !== undefined && spec.maxScale !== undefined && spec.minScale > spec.maxScale)
  ) {
    return { ok: false, reason: 'invalid-spec' }
  }

  const hasValidFixedScale = isValidScale(spec.fixedScale)
  if (spec.mode === 'fixed' && !hasValidFixedScale) {
    return { ok: false, reason: 'invalid-fixed-scale' }
  }

  let scale: number
  if (spec.mode === 'fixed') {
    scale = spec.fixedScale as number
  } else {
    const spanX = contentBounds.xMax - contentBounds.xMin
    const spanY = contentBounds.yMax - contentBounds.yMin
    const candidates: number[] = []
    if (spanX > 0) candidates.push(usableW / spanX)
    if (spanY > 0) candidates.push(usableH / spanY)
    scale = candidates.length > 0
      ? Math.min(...candidates)
      : (hasValidFixedScale ? (spec.fixedScale as number) : DEFAULT_POINT_SCALE)
    if (spec.minScale !== undefined) scale = Math.max(scale, spec.minScale)
    if (spec.maxScale !== undefined) scale = Math.min(scale, spec.maxScale)
  }

  const centerX = (contentBounds.xMin + contentBounds.xMax) / 2
  const centerY = (contentBounds.yMin + contentBounds.yMax) / 2
  const origin: ScreenPoint = {
    x: insets.left + usableW / 2 - centerX * scale + pan.x,
    y: insets.top + usableH / 2 + centerY * scale + pan.y,
  }
  if (!Number.isFinite(scale) || !isValidPoint(origin)) {
    return { ok: false, reason: 'non-finite-viewport' }
  }

  const bounds: PlaneBounds = { ...contentBounds }
  return { ok: true, viewport: makeViewport(spec.mode, scale, origin, pan, bounds, insets, metrics) }
}

/** 仅更新 CSS px 平移量；不改 scale、不重算 fit、不修改输入 */
export function withPan(viewport: Viewport, deltaCssPx: ScreenPoint): Viewport {
  if (!isValidPoint(deltaCssPx)) return viewport
  const pan: ScreenPoint = { x: viewport.pan.x + deltaCssPx.x, y: viewport.pan.y + deltaCssPx.y }
  const origin: ScreenPoint = {
    x: viewport.origin.x + deltaCssPx.x,
    y: viewport.origin.y + deltaCssPx.y,
  }
  if (!isValidPoint(pan) || !isValidPoint(origin)) return viewport
  return makeViewport(
    viewport.mode, viewport.scale, origin, pan, viewport.bounds, viewport.insets, viewport.metrics,
  )
}
