/**
 * force2d 公共二维力矢量绘图层统一入口（阶段 2D）。
 * 显式导出，不使用 export *；不导出模块内部私有辅助函数。
 */

export type {
  Vec2, ScreenPoint, Insets, PlaneBounds, SurfaceMetrics, SurfaceFrame,
  ViewportMode, ViewportSpec, Viewport, ViewportFailureReason, ViewportResult,
  HitRect, HitTarget
} from './types'
export type { LabelOffset, LabelRect, LabelSpec, LabelPlacement, LabelLayoutInput } from './labels'
export type {
  LineStyle, ArrowStyle, ArcStyle, AngleArcGeometry, AngleArcOptions,
  AxesSpec, ProjectionSpec, CircleStyle, HandleStyle, TextStyle,
  LabelSize, ArrowGeometry
} from './primitives'
export type {
  SceneLineCap, SceneLineJoin, SceneLineStyle, SceneArrowStyle, SceneHandleStyle,
  SceneAxesSpec, VectorSegment, AuxLine, AngleArc, Handle, ScaleBarSpec, Scene2D,
  VectorSegmentView, AuxLineView, AngleArcView, HandleView, AxesView, ScaleBarView,
  Scene2DView, BuildHitTargetsOptions, ArrowGeometryValidation
} from './geometry'
export type { HitTestInput, HitResult } from './hitTest'
export type { RenderLabel, RenderOptions, RenderSceneInput } from './render'

export { prepareSurface, clearSurface } from './surface'
export { DEFAULT_POINT_SCALE, createViewport, withPan } from './viewport'
export { DEFAULT_LABEL_MARGIN, MAX_LABEL_CANDIDATES, layoutLabels } from './labels'
export {
  SANS, MONO, DEFAULT_STROKE_COLOR, DEFAULT_FONT, DEFAULT_LINE_WIDTH,
  DEFAULT_ARROW_HEAD, DEFAULT_DASH, DEFAULT_HANDLE_RADIUS,
  drawLine, drawDashedLine, drawArrow, drawArrowGeometry,
  drawArc, drawAngleArc, drawAxes, drawProjection, drawCircle, drawHandle, drawText,
  measureLabel
} from './primitives'
export { projectScene, buildHitTargets, validateArrowGeometry } from './geometry'
export { hitTest } from './hitTest'
export { renderScene } from './render'
