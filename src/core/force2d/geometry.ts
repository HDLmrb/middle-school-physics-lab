/**
 * force2d 统一场景几何中间层（阶段 2D）。
 *
 * 职责：定义 Scene2D（物理坐标）与 Scene2DView（CSS px 屏幕几何）、
 * 唯一投影入口 projectScene、共享箭头几何校验 validateArrowGeometry、
 * 命中目标派生 buildHitTargets。
 *
 * 边界：纯数值模块；不依赖 Canvas 绘图原语、DOM、React、hitTest.ts 或 render.ts。
 * 所有物理→屏幕转换仅调用 viewport.toScreen，不复制映射公式。
 */

import type {
  HitRect,
  HitTarget,
  PlaneBounds,
  ScreenPoint,
  Vec2,
  Viewport,
} from './types'
import type { LabelPlacement } from './labels'

export type SceneLineCap = 'butt' | 'round' | 'square'
export type SceneLineJoin = 'round' | 'bevel' | 'miter'

export interface SceneLineStyle {
  color?: string
  lineWidth?: number                 // CSS px（视觉）
  dash?: readonly number[] | null    // CSS px（视觉）
  alpha?: number
  lineCap?: SceneLineCap
  lineJoin?: SceneLineJoin
}

export interface SceneArrowStyle extends SceneLineStyle {
  head?: number                      // CSS px（视觉翼长，非物理单位）
  dashed?: boolean
}

export interface SceneHandleStyle {
  fill?: string
  stroke?: string
  radius?: number                    // CSS px（视觉半径，与命中半径独立）
  lineWidth?: number
  alpha?: number
}

export interface SceneAxesSpec {
  show?: boolean                     // 默认 true
  origin: Vec2                       // 物理原点
  bounds: PlaneBounds                // 物理绘图区范围
  showArrows?: boolean               // 默认 true
  arrowHead?: number                 // CSS px，默认 8
  style?: SceneLineStyle
}

export interface VectorSegment {
  id: string
  start: Vec2                        // 物理坐标
  end: Vec2                          // 物理坐标
  style?: SceneLineStyle
  arrowStyle?: SceneArrowStyle       // 提供则绘制箭头；覆盖线样式
  hit?: boolean                      // 是否参与命中，默认 true
  hitEndpoints?: 'both' | 'start' | 'end' | 'none' // 生成 endpoint 目标，默认 'none'
  priority?: number
  hitRadius?: number                 // CSS px 半径，默认 22（半径）
  endpointPriority?: number
  endpointHitRadius?: number
}

export interface AuxLine {
  id: string
  start: Vec2
  end: Vec2
  style?: SceneLineStyle
  hit?: boolean                      // 默认 false
  priority?: number
  hitRadius?: number
}

export interface AngleArc {
  id: string
  center: Vec2                       // 物理坐标
  radius: number                     // 物理长度，>0
  startAngle: number                 // 物理角（rad），0=+x，正角朝物理 +y
  endAngle: number                   // 物理角（rad）
  anticlockwise?: boolean            // 物理系扫掠方向，默认 false（物理顺时针）
  style?: SceneLineStyle
  hit?: boolean                      // 默认 false
  arcSegmentCount?: number           // 命中采样段数，默认 12，上限 32
  priority?: number
  hitRadius?: number
}

export interface Handle {
  id: string
  center: Vec2                       // 物理坐标
  style?: SceneHandleStyle
  hit?: boolean                      // 默认 true
  priority?: number
  hitRadius?: number                 // CSS px 半径，默认 22（半径，直径 44）
}

export interface ScaleBarSpec {
  show?: boolean                     // 默认 false（仅显式 show:true 绘制）
  anchor: ScreenPoint                // CSS px 屏幕锚点（左上角）
  physicalLength: number             // 物理长度，>0
  text: string
  style?: SceneLineStyle
}

export interface Scene2D {
  axes?: SceneAxesSpec
  auxLines?: readonly AuxLine[]
  arcs?: readonly AngleArc[]
  vectors?: readonly VectorSegment[]
  handles?: readonly Handle[]
  scaleBar?: ScaleBarSpec
}

export interface VectorSegmentView {
  id: string
  tail: ScreenPoint                  // 尾端 = viewport.toScreen(start)
  tip: ScreenPoint                   // 箭尖 = viewport.toScreen(end)
  shaftEnd: ScreenPoint              // 箭头基线（轴绘制终点）
  wings: readonly [ScreenPoint, ScreenPoint] | null
  head: number | null                // 实际箭头翼长 CSS px；无箭头时为 null
  style?: SceneLineStyle
  arrowStyle?: SceneArrowStyle
  hit?: boolean
  hitEndpoints?: 'both' | 'start' | 'end' | 'none'
  priority?: number
  hitRadius?: number
  endpointPriority?: number
  endpointHitRadius?: number
}

export interface AuxLineView {
  id: string
  start: ScreenPoint
  end: ScreenPoint
  style?: SceneLineStyle
  hit?: boolean
  priority?: number
  hitRadius?: number
}

export interface AngleArcView {
  id: string
  center: ScreenPoint                // = viewport.toScreen(center)
  radius: number                     // CSS px = 物理 radius * viewport.scale
  startAngle: number                 // 屏幕起点角（rad）= -startAngle
  endAngle: number                   // 屏幕原始终点角（rad）= -endAngle，仅追溯
  arcEndAngle: number                // = startAngle + sweepAngle，Canvas 绘制终点角
  sweepAngle: number                 // 屏幕系有符号扫掠角，|sweepAngle| < 2π
  anticlockwise: boolean             // = sweepAngle < 0（屏幕系方向）
  style?: SceneLineStyle
  hit?: boolean
  hitPolyline: readonly ScreenPoint[]
  priority?: number
  hitRadius?: number
}

export interface HandleView {
  id: string
  center: ScreenPoint
  style?: SceneHandleStyle
  hit?: boolean
  priority?: number
  hitRadius?: number
}

export interface AxesView {
  left: number; right: number; top: number; bottom: number // CSS px
  origin: ScreenPoint
  showArrows?: boolean
  arrowHead?: number
  style?: SceneLineStyle
}

export interface ScaleBarView {
  anchor: ScreenPoint                // CSS px 屏幕锚点（左上角）
  start: ScreenPoint                 // = anchor
  end: ScreenPoint                   // = { x: anchor.x + screenLength, y: anchor.y }
  physicalLength: number
  screenLength: number               // CSS px = physicalLength * viewport.scale
  text: string
  style?: SceneLineStyle
}

export interface Scene2DView {
  axes?: AxesView
  auxLines: readonly AuxLineView[]
  arcs: readonly AngleArcView[]
  vectors: readonly VectorSegmentView[]
  handles: readonly HandleView[]
  scaleBar?: ScaleBarView
}

export interface BuildHitTargetsOptions {
  labelPriority?: number             // 标签命中优先级，默认 0
}

export type ArrowGeometryValidation =
  | { status: 'valid-arrow'; tail: ScreenPoint; tip: ScreenPoint; shaftEnd: ScreenPoint; wings: readonly [ScreenPoint, ScreenPoint]; head: number }
  | { status: 'valid-no-arrow'; tail: ScreenPoint; tip: ScreenPoint }
  | { status: 'zero-length' }
  | { status: 'invalid' }

const TWO_PI = Math.PI * 2
const DEFAULT_ARROW_HEAD = 10
const DEFAULT_ARC_SEGMENT_COUNT = 12
const MAX_ARC_SEGMENT_COUNT = 32

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isValidPoint(value: unknown): value is ScreenPoint {
  if (!value || typeof value !== 'object') return false
  const p = value as Record<string, unknown>
  return isFiniteNumber(p.x) && isFiniteNumber(p.y)
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isValidBounds(value: unknown): value is PlaneBounds {
  if (!value || typeof value !== 'object') return false
  const b = value as Record<string, unknown>
  return (
    isFiniteNumber(b.xMin) && isFiniteNumber(b.xMax) &&
    isFiniteNumber(b.yMin) && isFiniteNumber(b.yMax) &&
    b.xMin <= b.xMax && b.yMin <= b.yMax
  )
}

function positiveOr(value: number | undefined, fallback: number): number {
  return isFiniteNumber(value) && value > 0 ? value : fallback
}

function norm2Pi(value: number): number {
  return ((value % TWO_PI) + TWO_PI) % TWO_PI
}

function normalizeArcSegmentCount(value: number | undefined): number {
  if (!isFiniteNumber(value) || !Number.isInteger(value) || value < 1 || value > MAX_ARC_SEGMENT_COUNT) {
    return DEFAULT_ARC_SEGMENT_COUNT
  }
  return value
}

function hasInvalidStyleNumbers(style: SceneLineStyle | SceneArrowStyle | SceneHandleStyle | undefined): boolean {
  if (!style) return false
  const record = style as Record<string, unknown>
  for (const key of ['lineWidth', 'alpha', 'head', 'radius', 'arrowHead']) {
    if (key in record && record[key] !== undefined && !isFiniteNumber(record[key])) return true
  }
  if ('dash' in record && Array.isArray(record.dash)) {
    for (const value of record.dash) {
      if (!isFiniteNumber(value) || value < 0) return true
    }
  }
  return false
}

function optionalNumber(value: number | undefined): number | undefined {
  return isFiniteNumber(value) ? value : undefined
}

/**
 * 共享箭头几何合法性校验（V1.3 F3）。
 * 严格顺序：tail/tip 有限性 → 零长度 → shaftEnd/wings/head 完整结构 → 四态分类。
 */
export function validateArrowGeometry(geometry: unknown): ArrowGeometryValidation {
  if (!geometry || typeof geometry !== 'object') return { status: 'invalid' }
  const raw = geometry as Record<string, unknown>

  // 第一步：tail/tip 有限性优先于零长度判断，避免 Infinity === Infinity 误判
  if (!isValidPoint(raw.tail) || !isValidPoint(raw.tip)) return { status: 'invalid' }
  const tail = raw.tail
  const tip = raw.tip

  // 第二步：仅有限 tail/tip 允许零长度判断
  if (tail.x === tip.x && tail.y === tip.y) return { status: 'zero-length' }

  // 第三步：非零矢量完整结构检查
  if (!isValidPoint(raw.shaftEnd)) return { status: 'invalid' }
  if (!('wings' in raw) || !('head' in raw)) return { status: 'invalid' }
  const shaftEnd = raw.shaftEnd
  const wings = raw.wings
  const head = raw.head

  if (wings === null) {
    // 合法无箭头状态：不使用 head 计算或补算箭头几何
    if (head !== null && !(isFiniteNumber(head) && head > 0)) return { status: 'invalid' }
    return { status: 'valid-no-arrow', tail, tip }
  }

  if (!Array.isArray(wings) || wings.length !== 2) return { status: 'invalid' }
  if (!isValidPoint(wings[0]) || !isValidPoint(wings[1])) return { status: 'invalid' }
  if (!isFiniteNumber(head) || head <= 0) return { status: 'invalid' }

  return {
    status: 'valid-arrow',
    tail,
    tip,
    shaftEnd,
    wings: [wings[0], wings[1]] as const,
    head,
  }
}

/** projectScene 唯一使用的箭头几何公式（V1.0 §7 / V1.1 §4） */
function computeArrowGeometry(
  tail: ScreenPoint,
  tip: ScreenPoint,
  arrowStyle: SceneArrowStyle | undefined,
): Pick<VectorSegmentView, 'shaftEnd' | 'wings' | 'head'> {
  const dx = tip.x - tail.x
  const dy = tip.y - tail.y
  const len = Math.hypot(dx, dy)
  if (!Number.isFinite(len) || len <= 0) {
    return { shaftEnd: tip, wings: null, head: null }
  }
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  const head = Math.min(positiveOr(arrowStyle?.head, DEFAULT_ARROW_HEAD), len * 0.45)
  const shaftEnd: ScreenPoint = { x: tip.x - ux * head, y: tip.y - uy * head }
  const wing = head * 0.45
  const wings: readonly [ScreenPoint, ScreenPoint] = [
    { x: shaftEnd.x + nx * wing, y: shaftEnd.y + ny * wing },
    { x: shaftEnd.x - nx * wing, y: shaftEnd.y - ny * wing },
  ]
  return { shaftEnd, wings, head }
}

/** 唯一物理→屏幕投影入口；不调用 viewport 以外的映射公式 */
export function projectScene(scene: Scene2D, viewport: Viewport): Scene2DView {
  const empty: Scene2DView = { auxLines: [], arcs: [], vectors: [], handles: [] }
  if (!scene || typeof scene !== 'object' || !viewport || typeof viewport.toScreen !== 'function') {
    return empty
  }
  const toScreen = (point: Vec2): ScreenPoint | null => {
    if (!isValidPoint(point)) return null
    const screen = viewport.toScreen(point)
    return isValidPoint(screen) ? screen : null
  }

  let axes: AxesView | undefined
  if (scene.axes && scene.axes.show !== false) {
    const spec = scene.axes
    const origin = toScreen(spec.origin)
    const b = spec.bounds
    const topLeft = isValidBounds(b)
      ? toScreen({ x: b.xMin, y: b.yMax })
      : null
    const bottomRight = isValidBounds(b)
      ? toScreen({ x: b.xMax, y: b.yMin })
      : null
    if (
      origin && topLeft && bottomRight &&
      !hasInvalidStyleNumbers(spec.style) &&
      (spec.arrowHead === undefined || isFiniteNumber(spec.arrowHead))
    ) {
      const axesView: AxesView = {
        left: topLeft.x,
        right: bottomRight.x,
        top: topLeft.y,
        bottom: bottomRight.y,
        origin,
        showArrows: spec.showArrows,
        arrowHead: optionalNumber(spec.arrowHead),
        style: spec.style,
      }
      if ([axesView.left, axesView.right, axesView.top, axesView.bottom].every(isFiniteNumber)) {
        axes = axesView
      }
    }
  }

  const auxLines: AuxLineView[] = []
  for (const item of scene.auxLines ?? []) {
    if (!item || !isValidId(item.id) || hasInvalidStyleNumbers(item.style)) continue
    const start = toScreen(item.start)
    const end = toScreen(item.end)
    if (!start || !end) continue
    auxLines.push({
      id: item.id,
      start,
      end,
      style: item.style,
      hit: item.hit,
      priority: optionalNumber(item.priority),
      hitRadius: optionalNumber(item.hitRadius),
    })
  }

  const arcs: AngleArcView[] = []
  for (const item of scene.arcs ?? []) {
    if (
      !item || !isValidId(item.id) || !isValidPoint(item.center) ||
      !isFiniteNumber(item.radius) || item.radius <= 0 ||
      !isFiniteNumber(item.startAngle) || !isFiniteNumber(item.endAngle) ||
      (item.anticlockwise !== undefined && typeof item.anticlockwise !== 'boolean') ||
      hasInvalidStyleNumbers(item.style)
    ) continue
    const center = toScreen(item.center)
    const radius = item.radius * viewport.scale
    if (!center || !isFiniteNumber(radius) || radius <= 0) continue

    const anticlockwise = item.anticlockwise ?? false
    const startAngleScreen = -item.startAngle
    const endAngleScreen = -item.endAngle
    const delta = item.endAngle - item.startAngle
    const sweepPhysical = anticlockwise ? norm2Pi(delta) : -norm2Pi(-delta)
    const sweepAngle = -sweepPhysical
    const arcEndAngle = startAngleScreen + sweepAngle
    if (![startAngleScreen, endAngleScreen, sweepAngle, arcEndAngle].every(isFiniteNumber)) continue

    const hit = item.hit ?? false
    const count = normalizeArcSegmentCount(item.arcSegmentCount)
    const hitPolyline: ScreenPoint[] = []
    if (hit) {
      for (let i = 0; i <= count; i++) {
        const theta = startAngleScreen + (sweepAngle * i) / count
        const point: ScreenPoint = {
          x: center.x + radius * Math.cos(theta),
          y: center.y + radius * Math.sin(theta),
        }
        if (!isValidPoint(point)) break
        hitPolyline.push(point)
      }
      if (hitPolyline.length !== count + 1) continue
    }

    arcs.push({
      id: item.id,
      center,
      radius,
      startAngle: startAngleScreen,
      endAngle: endAngleScreen,
      arcEndAngle,
      sweepAngle,
      anticlockwise: sweepAngle < 0,
      style: item.style,
      hit,
      hitPolyline,
      priority: optionalNumber(item.priority),
      hitRadius: optionalNumber(item.hitRadius),
    })
  }

  const vectors: VectorSegmentView[] = []
  for (const item of scene.vectors ?? []) {
    if (
      !item || !isValidId(item.id) ||
      hasInvalidStyleNumbers(item.style) || hasInvalidStyleNumbers(item.arrowStyle)
    ) continue
    const tail = toScreen(item.start)
    const tip = toScreen(item.end)
    if (!tail || !tip) continue
    const arrow = item.arrowStyle ? computeArrowGeometry(tail, tip, item.arrowStyle) : {
      shaftEnd: tip,
      wings: null,
      head: null,
    }
    vectors.push({
      id: item.id,
      tail,
      tip,
      ...arrow,
      style: item.style,
      arrowStyle: item.arrowStyle,
      hit: item.hit,
      hitEndpoints: item.hitEndpoints,
      priority: optionalNumber(item.priority),
      hitRadius: optionalNumber(item.hitRadius),
      endpointPriority: optionalNumber(item.endpointPriority),
      endpointHitRadius: optionalNumber(item.endpointHitRadius),
    })
  }

  const handles: HandleView[] = []
  for (const item of scene.handles ?? []) {
    if (
      !item || !isValidId(item.id) || hasInvalidStyleNumbers(item.style) ||
      (item.style?.radius !== undefined && (!isFiniteNumber(item.style.radius) || item.style.radius <= 0))
    ) continue
    const center = toScreen(item.center)
    if (!center) continue
    handles.push({
      id: item.id,
      center,
      style: item.style,
      hit: item.hit,
      priority: optionalNumber(item.priority),
      hitRadius: optionalNumber(item.hitRadius),
    })
  }

  let scaleBar: ScaleBarView | undefined
  const spec = scene.scaleBar
  if (
    spec && spec.show === true && isValidPoint(spec.anchor) &&
    isFiniteNumber(spec.physicalLength) && spec.physicalLength > 0 &&
    typeof spec.text === 'string' && !hasInvalidStyleNumbers(spec.style)
  ) {
    const screenLength = spec.physicalLength * viewport.scale
    if (isFiniteNumber(screenLength) && screenLength > 0) {
      const end: ScreenPoint = { x: spec.anchor.x + screenLength, y: spec.anchor.y }
      if (isValidPoint(end)) {
        scaleBar = {
          anchor: spec.anchor,
          start: spec.anchor,
          end,
          physicalLength: spec.physicalLength,
          screenLength,
          text: spec.text,
          style: spec.style,
        }
      }
    }
  }

  return { axes, auxLines, arcs, vectors, handles, scaleBar }
}

/** 由已投影 Scene2DView 与最终 LabelPlacement[] 派生 HitTarget[] */
export function buildHitTargets(
  view: Scene2DView,
  labels: readonly LabelPlacement[],
  options?: BuildHitTargetsOptions,
): readonly HitTarget[] {
  const targets: HitTarget[] = []
  if (!view || typeof view !== 'object') return targets

  const labelPriority = options && isFiniteNumber(options.labelPriority) ? options.labelPriority : 0
  const handles: HitTarget[] = []
  const endpoints: HitTarget[] = []
  const labelTargets: HitTarget[] = []
  const segments: HitTarget[] = []

  for (const item of view.handles ?? []) {
    if (!item || item.hit === false || !isValidId(item.id) || !isValidPoint(item.center)) continue
    handles.push({
      id: item.id,
      part: 'handle',
      center: item.center,
      ...(isFiniteNumber(item.priority) ? { priority: item.priority } : {}),
      ...(isFiniteNumber(item.hitRadius) && item.hitRadius >= 0 ? { hitRadius: item.hitRadius } : {}),
    })
  }

  for (const item of view.vectors ?? []) {
    if (!item || item.hit === false || !isValidId(item.id)) continue
    if (!isValidPoint(item.tail) || !isValidPoint(item.tip)) continue
    const validation = validateArrowGeometry(item)
    // V1.3：zero-length 与 invalid 不产生绘制几何，也不产生命中目标
    if (validation.status !== 'valid-arrow' && validation.status !== 'valid-no-arrow') continue

    const priority = isFiniteNumber(item.priority) ? item.priority : undefined
    const hitRadius = isFiniteNumber(item.hitRadius) && item.hitRadius >= 0 ? item.hitRadius : undefined
    const epPriority = isFiniteNumber(item.endpointPriority) ? item.endpointPriority : priority
    const epHitRadius = isFiniteNumber(item.endpointHitRadius) && item.endpointHitRadius >= 0
      ? item.endpointHitRadius
      : hitRadius

    const mode = item.hitEndpoints ?? 'none'
    if (mode === 'both' || mode === 'start') {
      endpoints.push({
        id: `${item.id}:start`,
        part: 'endpoint',
        center: item.tail,
        ...(epPriority !== undefined ? { priority: epPriority } : {}),
        ...(epHitRadius !== undefined ? { hitRadius: epHitRadius } : {}),
      })
    }
    if (mode === 'both' || mode === 'end') {
      endpoints.push({
        id: `${item.id}:end`,
        part: 'endpoint',
        center: item.tip,
        ...(epPriority !== undefined ? { priority: epPriority } : {}),
        ...(epHitRadius !== undefined ? { hitRadius: epHitRadius } : {}),
      })
    }
    segments.push({
      id: item.id,
      part: 'segment',
      start: item.tail,
      end: item.tip,
      ...(priority !== undefined ? { priority } : {}),
      ...(hitRadius !== undefined ? { hitRadius } : {}),
    })
  }

  for (const item of labels ?? []) {
    if (!item || !isValidId(item.id) || !isValidPoint(item)) continue
    if (!isFiniteNumber(item.width) || item.width <= 0 || !isFiniteNumber(item.height) || item.height <= 0) continue
    const rect: HitRect = {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    }
    labelTargets.push({ id: item.id, part: 'label', rect, priority: labelPriority })
  }

  for (const item of view.auxLines ?? []) {
    if (!item || item.hit === false || !isValidId(item.id) || !isValidPoint(item.start) || !isValidPoint(item.end)) continue
    segments.push({
      id: item.id,
      part: 'segment',
      start: item.start,
      end: item.end,
      ...(isFiniteNumber(item.priority) ? { priority: item.priority } : {}),
      ...(isFiniteNumber(item.hitRadius) && item.hitRadius >= 0 ? { hitRadius: item.hitRadius } : {}),
    })
  }

  for (const item of view.arcs ?? []) {
    if (!item || item.hit === false || !isValidId(item.id) || !Array.isArray(item.hitPolyline)) continue
    const polyline = item.hitPolyline
    for (let i = 0; i + 1 < polyline.length; i++) {
      if (!isValidPoint(polyline[i]) || !isValidPoint(polyline[i + 1])) continue
      segments.push({
        id: `${item.id}:${i}`,
        part: 'segment',
        start: polyline[i],
        end: polyline[i + 1],
        ...(isFiniteNumber(item.priority) ? { priority: item.priority } : {}),
        ...(isFiniteNumber(item.hitRadius) && item.hitRadius >= 0 ? { hitRadius: item.hitRadius } : {}),
      })
    }
  }

  targets.push(...handles, ...endpoints, ...labelTargets, ...segments)
  return targets
}
