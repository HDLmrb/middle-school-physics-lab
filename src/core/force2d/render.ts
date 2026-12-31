/**
 * force2d 统一 Canvas 场景渲染（阶段 2D）。
 *
 * 只消费 projectScene 生成的 Scene2DView（全 CSS px），不接收原始 Scene2D、
 * 不执行投影/标签布局/文字测量、不读 DOM、不持有模型或 React 状态。
 */

import type { SurfaceMetrics } from './types'
import type { LabelPlacement } from './labels'
import type {
  AngleArcView,
  AxesView,
  AuxLineView,
  HandleView,
  Scene2DView,
  SceneArrowStyle,
  SceneHandleStyle,
  SceneLineStyle,
  ScaleBarView,
  VectorSegmentView,
} from './geometry'
import { validateArrowGeometry } from './geometry'
import { clearSurface } from './surface'
import {
  DEFAULT_FONT,
  drawArc,
  drawArrowGeometry,
  drawAxes,
  drawDashedLine,
  drawHandle,
  drawLine,
  drawText,
} from './primitives'
import type {
  ArrowGeometry,
  ArrowStyle,
  AxesSpec,
  HandleStyle,
  LineStyle,
  TextStyle,
} from './primitives'

export interface RenderLabel {
  placement: LabelPlacement   // 来自 layoutLabels，唯一标签几何来源
  text: string                // 实际显示文字
  style?: TextStyle           // 可选文字绘制样式
}

export interface RenderOptions {
  clear?: boolean        // 默认 true
  showAxes?: boolean     // 默认 true
  showAux?: boolean      // 默认 true；同时控制 auxLines 与 arcs
  showVectors?: boolean  // 默认 true
  showHandles?: boolean  // 默认 true
  showLabels?: boolean   // 默认 true
  showScale?: boolean    // 默认 true
  font?: string          // 标签缺省字体，默认 DEFAULT_FONT
}

export interface RenderSceneInput {
  ctx: CanvasRenderingContext2D
  surface: SurfaceMetrics
  view: Scene2DView
  labels?: readonly RenderLabel[]
  options?: RenderOptions
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function mapLineStyle(style: SceneLineStyle | undefined): LineStyle | undefined {
  if (!style) return undefined
  const out: LineStyle = {}
  if (style.color !== undefined) out.color = style.color
  if (style.lineWidth !== undefined) out.lineWidth = style.lineWidth
  if (style.dash !== undefined) out.dash = style.dash
  if (style.alpha !== undefined) out.alpha = style.alpha
  if (style.lineCap !== undefined) out.lineCap = style.lineCap
  if (style.lineJoin !== undefined) out.lineJoin = style.lineJoin
  return out
}

function mapArrowStyle(line: SceneLineStyle | undefined, arrow: SceneArrowStyle | undefined): ArrowStyle {
  const out: ArrowStyle = { ...(mapLineStyle(line) ?? {}), ...(mapLineStyle(arrow) ?? {}) }
  if (arrow?.head !== undefined) out.head = arrow.head
  if (arrow?.dashed !== undefined) out.dashed = arrow.dashed
  return out
}

function mapHandleStyle(style: SceneHandleStyle | undefined): HandleStyle {
  const out: HandleStyle = {}
  if (!style) return out
  if (style.fill !== undefined) out.fill = style.fill
  if (style.stroke !== undefined) out.stroke = style.stroke
  if (style.radius !== undefined) out.radius = style.radius
  if (style.lineWidth !== undefined) out.lineWidth = style.lineWidth
  if (style.alpha !== undefined) out.alpha = style.alpha
  return out
}

function mapAxesSpec(view: AxesView): AxesSpec {
  const spec: AxesSpec = {
    left: view.left,
    right: view.right,
    top: view.top,
    bottom: view.bottom,
    origin: view.origin,
  }
  if (view.showArrows !== undefined) spec.showArrows = view.showArrows
  if (view.arrowHead !== undefined) spec.arrowHead = view.arrowHead
  const style = mapLineStyle(view.style)
  if (style) spec.style = style
  return spec
}

/** 仅筛选预计算箭头几何的五字段，零算术、零重算 */
function toArrowGeometry(view: VectorSegmentView): ArrowGeometry {
  return {
    tail: view.tail,
    tip: view.tip,
    shaftEnd: view.shaftEnd,
    wings: view.wings,
    head: view.head,
  }
}

function drawAuxLineSafe(ctx: CanvasRenderingContext2D, item: AuxLineView): void {
  if (!item || typeof item.id !== 'string' || !item.id) return
  drawDashedLine(ctx, item.start, item.end, mapLineStyle(item.style) ?? {})
}

function drawArcSafe(ctx: CanvasRenderingContext2D, item: AngleArcView): void {
  if (!item || typeof item.id !== 'string' || !item.id) return
  drawArc(ctx, item.center, item.radius, item.startAngle, item.arcEndAngle, {
    ...(mapLineStyle(item.style) ?? {}),
    anticlockwise: item.anticlockwise,
  })
}

function drawVectorSafe(ctx: CanvasRenderingContext2D, item: VectorSegmentView): void {
  if (!item || typeof item.id !== 'string' || !item.id) return
  const validation = validateArrowGeometry(item)
  if (validation.status === 'zero-length' || validation.status === 'invalid') return
  const style = mapArrowStyle(item.style, item.arrowStyle)
  if (validation.status === 'valid-no-arrow') {
    drawLine(ctx, item.tail, item.tip, style)
    return
  }
  drawArrowGeometry(ctx, toArrowGeometry(item), style)
}

function drawHandleSafe(ctx: CanvasRenderingContext2D, item: HandleView): void {
  if (!item || typeof item.id !== 'string' || !item.id) return
  drawHandle(ctx, item.center, mapHandleStyle(item.style))
}

function drawLabelSafe(ctx: CanvasRenderingContext2D, item: RenderLabel, font: string): void {
  if (!item || !item.placement || typeof item.text !== 'string') return
  const p = item.placement
  if (![p.x, p.y, p.width, p.height].every(isFiniteNumber)) return
  const style: TextStyle = {
    font: item.style?.font ?? font,
    ...(item.style?.color !== undefined ? { color: item.style.color } : {}),
    ...(item.style?.align !== undefined ? { align: item.style.align } : {}),
    ...(item.style?.baseline !== undefined ? { baseline: item.style.baseline } : {}),
    ...(item.style?.alpha !== undefined ? { alpha: item.style.alpha } : {}),
  }
  drawText(ctx, item.text, p.x, p.y + p.height / 2, style)
}

function drawScaleBarSafe(ctx: CanvasRenderingContext2D, item: ScaleBarView, font: string): void {
  if (!item || typeof item.text !== 'string') return
  drawLine(ctx, item.start, item.end, mapLineStyle(item.style) ?? {})
  drawText(ctx, item.text, item.anchor.x, item.anchor.y - 4, { font })
}

export function renderScene(input: RenderSceneInput): void {
  if (!input || !input.ctx || !input.view || !input.surface) return
  const { ctx, surface, view, labels, options } = input
  if (
    typeof ctx.save !== 'function' || typeof ctx.restore !== 'function' ||
    typeof ctx.setLineDash !== 'function' ||
    !isFiniteNumber(surface.width) || surface.width <= 0 ||
    !isFiniteNumber(surface.height) || surface.height <= 0 ||
    !isFiniteNumber(surface.dpr) || surface.dpr <= 0 ||
    !isFiniteNumber(surface.deviceWidth) || surface.deviceWidth <= 0 ||
    !isFiniteNumber(surface.deviceHeight) || surface.deviceHeight <= 0
  ) return

  // F5：clearSurface 必须在外层 save/restore 之外执行，以确保清屏后变换绝对等于 metrics.dpr
  if (options?.clear !== false) clearSurface(ctx, surface)

  const font = options?.font ?? DEFAULT_FONT
  ctx.save()
  try {
    // 1. axes
    if (view.axes && options?.showAxes !== false) {
      try {
        drawAxes(ctx, mapAxesSpec(view.axes))
      } catch { /* 局部跳过非法成员 */ }
    }
    // 2/3. auxLines 与 arcs 由 showAux 合并控制（F7）
    if (options?.showAux !== false) {
      for (const item of view.auxLines ?? []) {
        try {
          drawAuxLineSafe(ctx, item)
        } catch { /* 局部跳过非法成员 */ }
      }
      for (const item of view.arcs ?? []) {
        try {
          drawArcSafe(ctx, item)
        } catch { /* 局部跳过非法成员 */ }
      }
    }
    // 4. vectors（共享 validateArrowGeometry，禁止退化调用原 drawArrow）
    if (options?.showVectors !== false) {
      for (const item of view.vectors ?? []) {
        try {
          drawVectorSafe(ctx, item)
        } catch { /* 局部跳过非法成员 */ }
      }
    }
    // 5. handles 与选中反馈（选中反馈仅由场景样式注入）
    if (options?.showHandles !== false) {
      for (const item of view.handles ?? []) {
        try {
          drawHandleSafe(ctx, item)
        } catch { /* 局部跳过非法成员 */ }
      }
    }
    // 6. labels（位置直接取 RenderLabel.placement）
    if (options?.showLabels !== false) {
      for (const item of labels ?? []) {
        try {
          drawLabelSafe(ctx, item, font)
        } catch { /* 局部跳过非法成员 */ }
      }
    }
    // 7. scaleBar 及视口提示
    if (options?.showScale !== false && view.scaleBar) {
      try {
        drawScaleBarSafe(ctx, view.scaleBar, font)
      } catch { /* 局部跳过非法成员 */ }
    }
  } finally {
    ctx.setLineDash([])
    ctx.restore()
  }
}
