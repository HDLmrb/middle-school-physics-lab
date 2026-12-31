/**
 * force2d 通用 Canvas 2D 绘图原语（阶段 2C）。
 *
 * 边界：只通过传入的 CanvasRenderingContext2D 绘图；所有坐标与尺寸均为 CSS px。
 * 不实现物理↔屏幕坐标映射（由 viewport.ts 负责），不管理 Canvas 生命周期、DOM 事件、
 * 动画循环或 React 状态；不含模型专属颜色、教学状态或物理计算。
 *
 * 状态保护：每个公开绘制函数成对调用 save/restore，并在 restore 前显式复位 lineDash；
 * 绝不调用 setTransform / scale / translate / rotate 修改调用方变换矩阵。
 */

import type { ScreenPoint } from './types'
import { validateArrowGeometry } from './geometry'

export const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
export const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

/** 以下均为显示默认值（CSS px），非物理容差常量 */
export const DEFAULT_STROKE_COLOR = '#000000'
export const DEFAULT_FONT = `600 12px ${SANS}`
export const DEFAULT_LINE_WIDTH = 2
export const DEFAULT_ARROW_HEAD = 10
export const DEFAULT_DASH: readonly number[] = [6, 5]
export const DEFAULT_HANDLE_RADIUS = 5

export interface LineStyle {
  color?: string
  /** CSS px，默认 DEFAULT_LINE_WIDTH */
  lineWidth?: number
  /** CSS px 虚线间隔；undefined 表示实线，null 或 [] 表示实线 */
  dash?: readonly number[] | null
  /** [0,1]，默认 1；非法值回退 1 */
  alpha?: number
  lineCap?: CanvasLineCap
  lineJoin?: CanvasLineJoin
}

export interface ArrowStyle extends LineStyle {
  /** 箭头翼长 CSS px，默认 DEFAULT_ARROW_HEAD；短矢量自动收窄至 len*0.45 */
  head?: number
  /** 快捷虚线开关；显式 dash 优先 */
  dashed?: boolean
}

export interface ArcStyle extends LineStyle {
  /** Canvas 角度约定：0 指向 +x，正角沿屏幕 y 向下方向；默认 false */
  anticlockwise?: boolean
}

export interface AngleArcGeometry {
  startAngle: number
  endAngle: number
  anticlockwise: boolean
}

export interface AngleArcOptions extends Omit<ArcStyle, 'anticlockwise'> {
  /** 是否同时绘制 center→from / center→to 的参考射线，默认 false */
  rays?: boolean
  rayStyle?: LineStyle
}

export interface AxesSpec {
  /** 绘图区 CSS px 边界 */
  left: number
  right: number
  top: number
  bottom: number
  /** 物理原点对应的屏幕 CSS px 坐标 */
  origin: ScreenPoint
  /** 是否在 x 正向右端、y 正向上端绘制箭头，默认 true */
  showArrows?: boolean
  /** 坐标轴箭头 CSS px 长度，默认 8 */
  arrowHead?: number
  style?: LineStyle
}

export interface ProjectionSpec {
  point: ScreenPoint
  axisFrom: ScreenPoint
  axisTo: ScreenPoint
  style?: LineStyle
}

export interface CircleStyle {
  fill?: string
  stroke?: string
  lineWidth?: number
  alpha?: number
  dash?: readonly number[] | null
}

export interface HandleStyle {
  fill?: string
  stroke?: string
  /** CSS px，默认 DEFAULT_HANDLE_RADIUS */
  radius?: number
  lineWidth?: number
  alpha?: number
}

export interface TextStyle {
  color?: string
  font?: string
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  alpha?: number
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isValidPoint(point: ScreenPoint | undefined | null): point is ScreenPoint {
  return !!point && isFiniteNumber(point.x) && isFiniteNumber(point.y)
}

/** 保守的颜色格式白名单，避免把非法值直接交给 Canvas 造成沿用旧样式的异常绘制 */
function isValidColor(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return trimmed.length > 0 && /^[a-zA-Z0-9#(),.\s%+-/]+$/.test(trimmed)
}

/** 仅 undefined 使用默认色；null 等显式非法值交 isValidColor 拒绝 */
function colorOr(value: string | undefined, fallback: string): string {
  return value === undefined ? fallback : value
}

function positiveOr(value: number | undefined, fallback: number): number {
  return isFiniteNumber(value) && value > 0 ? value : fallback
}

function alphaOr(value: number | undefined): number {
  return isFiniteNumber(value) && value >= 0 && value <= 1 ? value : 1
}

function safeDash(dash: readonly number[] | null | undefined): number[] | null {
  if (dash === undefined) return null
  if (dash === null) return []
  if (!Array.isArray(dash)) return []
  for (const value of dash) {
    if (!isFiniteNumber(value) || value < 0) return []
  }
  return [...dash]
}

function applyLineStyle(
  ctx: CanvasRenderingContext2D,
  style: LineStyle,
  fallbackColor = DEFAULT_STROKE_COLOR,
  defaultDash: readonly number[] | null = null,
): boolean {
  const color = colorOr(style.color, fallbackColor)
  if (!isValidColor(color)) return false
  ctx.strokeStyle = color
  ctx.lineWidth = positiveOr(style.lineWidth, DEFAULT_LINE_WIDTH)
  ctx.lineCap = style.lineCap ?? 'round'
  ctx.lineJoin = style.lineJoin ?? 'round'
  ctx.globalAlpha = alphaOr(style.alpha)
  const dash = safeDash(style.dash) ?? (defaultDash ? [...defaultDash] : [])
  ctx.setLineDash(dash)
  return true
}

/** 统一的状态保护：save → 绘制 → 显式清空虚线 → restore */
function withContext(ctx: CanvasRenderingContext2D, draw: () => void): void {
  ctx.save()
  try {
    draw()
  } finally {
    ctx.setLineDash([])
    ctx.restore()
  }
}

/** 普通线段（CSS px）；非有限坐标或非法颜色不绘制，零长度线段不产生 NaN */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  style: LineStyle = {},
): void {
  if (!isValidPoint(from) || !isValidPoint(to)) return
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return
  withContext(ctx, () => {
    if (!applyLineStyle(ctx, style)) return
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  })
}

/** 虚线线段；默认间隔 DEFAULT_DASH，可被 style.dash 覆盖 */
export function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  style: LineStyle = {},
): void {
  drawLine(ctx, from, to, { ...style, dash: safeDash(style.dash) ?? [...DEFAULT_DASH] })
}

/**
 * 箭头：从 from 指向 to，箭尖精确落在 to。
 * 方向由 (to-from) 计算；零长度或非有限输入不绘制，不产生 NaN/Infinity。
 */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  style: ArrowStyle = {},
): void {
  if (!isValidPoint(from) || !isValidPoint(to)) return
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  if (!Number.isFinite(len) || len <= 0) return

  const ux = dx / len
  const uy = dy / len
  const head = Math.min(positiveOr(style.head, DEFAULT_ARROW_HEAD), len * 0.45)
  const nx = -uy
  const ny = ux
  const baseX = to.x - ux * head
  const baseY = to.y - uy * head
  const wing = head * 0.45
  const wing1X = baseX + nx * wing
  const wing1Y = baseY + ny * wing
  const wing2X = baseX - nx * wing
  const wing2Y = baseY - ny * wing

  const color = colorOr(style.color, DEFAULT_STROKE_COLOR)
  if (!isValidColor(color)) return
  const dash = safeDash(style.dash) ?? (style.dashed ? [...DEFAULT_DASH] : [])

  withContext(ctx, () => {
    if (!applyLineStyle(ctx, { ...style, color, dash })) return
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(baseX, baseY)
    ctx.stroke()

    ctx.setLineDash([])
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(to.x, to.y)
    ctx.lineTo(wing1X, wing1Y)
    ctx.lineTo(wing2X, wing2Y)
    ctx.closePath()
    ctx.fill()
  })
}

/** 圆弧（CSS px 半径与 Canvas 角度）；radius<=0 或非有限角度不绘制 */
export function drawArc(
  ctx: CanvasRenderingContext2D,
  center: ScreenPoint,
  radius: number,
  startAngle: number,
  endAngle: number,
  style: ArcStyle = {},
): void {
  if (!isValidPoint(center) || !isFiniteNumber(radius) || radius <= 0) return
  if (!isFiniteNumber(startAngle) || !isFiniteNumber(endAngle)) return
  withContext(ctx, () => {
    if (!applyLineStyle(ctx, style)) return
    ctx.beginPath()
    ctx.arc(center.x, center.y, radius, startAngle, endAngle, style.anticlockwise ?? false)
    ctx.stroke()
  })
}

/**
 * 角度弧：由 center、from、to 三点确定最短扫掠方向（确定性）。
 * 返回实际弧几何供调用方复用；输入非法时返回 null 且不绘制。
 */
export function drawAngleArc(
  ctx: CanvasRenderingContext2D,
  center: ScreenPoint,
  from: ScreenPoint,
  to: ScreenPoint,
  options: AngleArcOptions & { radius?: number } = {},
): AngleArcGeometry | null {
  if (!isValidPoint(center) || !isValidPoint(from) || !isValidPoint(to)) return null
  const r0 = Math.hypot(from.x - center.x, from.y - center.y)
  const r1 = Math.hypot(to.x - center.x, to.y - center.y)
  if (!Number.isFinite(r0) || !Number.isFinite(r1) || r0 <= 0 || r1 <= 0) return null

  const radius = positiveOr(options.radius, Math.min(r0, r1))
  if (!Number.isFinite(radius) || radius <= 0) return null

  const startAngle = Math.atan2(from.y - center.y, from.x - center.x)
  const endAngleRaw = Math.atan2(to.y - center.y, to.x - center.x)
  let delta = endAngleRaw - startAngle
  while (delta <= -Math.PI) delta += 2 * Math.PI
  while (delta > Math.PI) delta -= 2 * Math.PI
  const anticlockwise = delta < 0
  const endAngle = startAngle + delta

  const { rays, rayStyle, radius: _radius, ...arcStyle } = options
  void _radius
  drawArc(ctx, center, radius, startAngle, endAngle, { ...arcStyle, anticlockwise })

  if (rays) {
    const rayEnd1 = { x: center.x + Math.cos(startAngle) * radius, y: center.y + Math.sin(startAngle) * radius }
    const rayEnd2 = { x: center.x + Math.cos(endAngle) * radius, y: center.y + Math.sin(endAngle) * radius }
    const style: LineStyle = rayStyle ?? { dash: [...DEFAULT_DASH], lineWidth: 1 }
    drawLine(ctx, center, rayEnd1, style)
    drawLine(ctx, center, rayEnd2, style)
  }
  return { startAngle, endAngle, anticlockwise }
}

/** 坐标轴：x 正向向右、y 正向向上（屏幕 y 递减），仅在绘图区内绘制 */
export function drawAxes(ctx: CanvasRenderingContext2D, spec: AxesSpec): void {
  const { left, right, top, bottom, origin } = spec
  if (!isValidPoint(origin)) return
  if (![left, right, top, bottom].every(isFiniteNumber) || left >= right || top >= bottom) return

  const style = spec.style ?? {}
  const showArrows = spec.showArrows !== false
  const head = Math.min(positiveOr(spec.arrowHead, 8), (right - left) / 2, (bottom - top) / 2)
  const color = colorOr(style.color, DEFAULT_STROKE_COLOR)
  if (!isValidColor(color)) return

  if (origin.y >= top && origin.y <= bottom) {
    drawLine(ctx, { x: left, y: origin.y }, { x: right, y: origin.y }, style)
    if (showArrows && head > 0) {
      drawArrow(ctx, { x: right - head, y: origin.y }, { x: right, y: origin.y }, { ...style, color, head })
    }
  }
  if (origin.x >= left && origin.x <= right) {
    drawLine(ctx, { x: origin.x, y: bottom }, { x: origin.x, y: top }, style)
    if (showArrows && head > 0) {
      drawArrow(ctx, { x: origin.x, y: top + head }, { x: origin.x, y: top }, { ...style, color, head })
    }
  }
}

/** 点到轴线段的垂足；绘制虚线投影并返回垂足 CSS px 坐标，轴退化时返回 null */
export function drawProjection(ctx: CanvasRenderingContext2D, spec: ProjectionSpec): ScreenPoint | null {
  const { point, axisFrom, axisTo } = spec
  if (!isValidPoint(point) || !isValidPoint(axisFrom) || !isValidPoint(axisTo)) return null
  const dx = axisTo.x - axisFrom.x
  const dy = axisTo.y - axisFrom.y
  const len = Math.hypot(dx, dy)
  if (!Number.isFinite(len) || len <= 0) return null

  const ux = dx / len
  const uy = dy / len
  const t = Math.max(0, Math.min(len, (point.x - axisFrom.x) * ux + (point.y - axisFrom.y) * uy))
  const foot: ScreenPoint = { x: axisFrom.x + ux * t, y: axisFrom.y + uy * t }
  if (!Number.isFinite(foot.x) || !Number.isFinite(foot.y)) return null

  if (foot.x !== point.x || foot.y !== point.y) {
    drawDashedLine(ctx, point, foot, spec.style ?? { lineWidth: 1 })
  }
  return foot
}

/** 圆形绘制基础能力（可填充、可描边） */
export function drawCircle(
  ctx: CanvasRenderingContext2D,
  center: ScreenPoint,
  radius: number,
  style: CircleStyle = {},
): void {
  if (!isValidPoint(center) || !isFiniteNumber(radius) || radius <= 0) return
  const fill = style.fill
  const stroke = style.stroke
  const hasFill = isValidColor(fill)
  const hasStroke = isValidColor(stroke)
  if (!hasFill && !hasStroke) return

  withContext(ctx, () => {
    ctx.globalAlpha = alphaOr(style.alpha)
    if (hasFill) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.arc(center.x, center.y, radius, 0, Math.PI * 2, false)
      ctx.fill()
    }
    if (hasStroke) {
      applyLineStyle(ctx, { color: stroke, lineWidth: style.lineWidth, dash: style.dash }, stroke)
      ctx.beginPath()
      ctx.arc(center.x, center.y, radius, 0, Math.PI * 2, false)
      ctx.stroke()
    }
  })
}

/** 拖拽手柄圆点；视觉尺寸仅由本函数样式控制，与命中半径无关（阶段 2A.2 F3） */
export function drawHandle(ctx: CanvasRenderingContext2D, center: ScreenPoint, style: HandleStyle = {}): void {
  if (style.radius !== undefined && (!isFiniteNumber(style.radius) || style.radius <= 0)) return
  drawCircle(ctx, center, positiveOr(style.radius, DEFAULT_HANDLE_RADIUS), {
    fill: colorOr(style.fill, DEFAULT_STROKE_COLOR),
    stroke: style.stroke,
    lineWidth: style.lineWidth,
    alpha: style.alpha,
  })
}

/** 文本绘制（不测量文本、不做布局；尺寸由调用方预先提供） */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TextStyle = {},
): void {
  if (typeof text !== 'string' || !isFiniteNumber(x) || !isFiniteNumber(y)) return
  const color = colorOr(style.color, DEFAULT_STROKE_COLOR)
  if (!isValidColor(color)) return
  withContext(ctx, () => {
    ctx.font = style.font ?? DEFAULT_FONT
    ctx.fillStyle = color
    ctx.textAlign = style.align ?? 'left'
    ctx.textBaseline = style.baseline ?? 'middle'
    ctx.globalAlpha = alphaOr(style.alpha)
    ctx.fillText(text, x, y)
  })
}

/** 文字测量尺寸（CSS px）：失败统一返回 { width: 0, height: 0 } */
export interface LabelSize {
  width: number
  height: number
}

/**
 * Canvas 文字测量适配（阶段 2D 仅追加）。
 * 正常测量仅在 save、字体设置、measureText、restore 全部成功且尺寸合法时返回有效 LabelSize；
 * 任意环节失败返回零尺寸，restore 异常不向调用方传播，且不保证失败后 Canvas 状态已恢复。
 */
export function measureLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  font?: string,
): LabelSize {
  const zero: LabelSize = { width: 0, height: 0 }
  if (
    !ctx || typeof text !== 'string' || text === '' ||
    typeof ctx.save !== 'function' || typeof ctx.restore !== 'function' ||
    typeof ctx.measureText !== 'function'
  ) {
    return zero
  }

  const fontToUse = typeof font === 'string' && font.trim() !== '' ? font : DEFAULT_FONT
  let saved = false
  let failed = false
  let metrics: TextMetrics | null = null

  try {
    ctx.save()
    saved = true
    try {
      ctx.font = fontToUse
      metrics = ctx.measureText(text)
    } catch {
      failed = true
    }
  } catch {
    failed = true
  } finally {
    if (saved) {
      try {
        ctx.restore()
      } catch {
        failed = true
      }
    }
  }

  if (failed || !metrics) return zero
  const width = metrics.width
  if (!isFiniteNumber(width) || width < 0) return zero

  const ascent = metrics.actualBoundingBoxAscent
  const descent = metrics.actualBoundingBoxDescent
  let height: number
  if (isFiniteNumber(ascent) && isFiniteNumber(descent) && ascent + descent > 0) {
    height = ascent + descent
  } else {
    const match = fontToUse.match(/(?:^|\s)(\d+(?:\.\d+)?)px(?:\s|$)/)
    const parsed = match ? Number(match[1]) : NaN
    height = isFiniteNumber(parsed) && parsed > 0 ? parsed : 12
  }
  if (!isFiniteNumber(height) || height <= 0) return zero
  return { width, height }
}

/** 预计算箭头几何（由 geometry.ts:projectScene 唯一计算，primitives 不重算） */
export interface ArrowGeometry {
  tail: ScreenPoint
  tip: ScreenPoint
  shaftEnd: ScreenPoint
  wings: readonly [ScreenPoint, ScreenPoint] | null
  head: number | null
}

/** 消费预计算箭头几何；合法性判断唯一来源为 geometry.ts:validateArrowGeometry */
export function drawArrowGeometry(
  ctx: CanvasRenderingContext2D,
  geometry: ArrowGeometry,
  style: ArrowStyle = {},
): void {
  if (!ctx || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') return
  const validation = validateArrowGeometry(geometry)
  if (validation.status === 'invalid' || validation.status === 'zero-length') return
  if (validation.status === 'valid-no-arrow') {
    drawLine(ctx, validation.tail, validation.tip, style)
    return
  }

  const { tail, tip, shaftEnd, wings } = validation
  const color = colorOr(style.color, DEFAULT_STROKE_COLOR)
  if (!isValidColor(color)) return
  const dash = safeDash(style.dash) ?? (style.dashed ? [...DEFAULT_DASH] : [])

  withContext(ctx, () => {
    if (!applyLineStyle(ctx, { ...style, color, dash })) return
    ctx.beginPath()
    ctx.moveTo(tail.x, tail.y)
    ctx.lineTo(shaftEnd.x, shaftEnd.y)
    ctx.stroke()

    ctx.setLineDash([])
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(wings[0].x, wings[0].y)
    ctx.lineTo(wings[1].x, wings[1].y)
    ctx.closePath()
    ctx.fill()
  })
}
