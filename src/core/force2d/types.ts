/**
 * force2d 阶段 2B 基础类型（纯类型声明，无 DOM 运行时依赖）。
 *
 * 物理坐标：x 向右为正、y 向上为正，复用 vector2d 的 Vec2。
 * 屏幕/视口/命中坐标：CSS px，x 向右为正、y 向下为正。
 * DPR 仅影响 Canvas 设备像素尺寸与绘图变换，不改变物理↔CSS 映射。
 */

import type { Vec2 } from '../vector2d/types'
export type { Vec2 }

/** 屏幕 CSS 像素坐标（x 右正、y 下正） */
export interface ScreenPoint {
  x: number
  y: number
}

export interface Insets {
  left: number
  right: number
  top: number
  bottom: number
}

/** 物理坐标范围，单位由模型层决定 */
export interface PlaneBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

/** Canvas 适配层输出的纯值度量（CSS 尺寸 + 设备像素尺寸） */
export interface SurfaceMetrics {
  width: number
  height: number
  dpr: number
  deviceWidth: number
  deviceHeight: number
}

/** Canvas 适配层输出（唯一含 CanvasRenderingContext2D 的结构） */
export interface SurfaceFrame {
  ctx: CanvasRenderingContext2D
  metrics: SurfaceMetrics
}

export type ViewportMode = 'fit' | 'fixed'

/** pan 与 insets 单位均为 CSS px；fixedScale 单位 CSS px / 物理单位 */
export interface ViewportSpec {
  mode: ViewportMode
  fixedScale?: number
  pan?: ScreenPoint
  insets?: Partial<Insets>
  minScale?: number
  maxScale?: number
}

export interface Viewport {
  mode: ViewportMode
  /** 横纵唯一比例尺，单位 CSS px / 物理单位 */
  scale: number
  /** 物理原点 (0,0) 对应的屏幕 CSS 坐标 */
  origin: ScreenPoint
  /** CSS px 屏幕平移量 */
  pan: ScreenPoint
  bounds: PlaneBounds
  insets: Insets
  metrics: SurfaceMetrics
  toScreen(point: Vec2): ScreenPoint
  toPhysical(point: ScreenPoint): Vec2
}

export type ViewportFailureReason =
  | 'invalid-surface'
  | 'invalid-bounds'
  | 'invalid-fixed-scale'
  | 'invalid-spec'
  | 'non-finite-viewport'

export type ViewportResult =
  | { ok: true; viewport: Viewport }
  | { ok: false; reason: ViewportFailureReason }

/** 命中用纯几何矩形（CSS px，宽高严格为正） */
export interface HitRect {
  x: number
  y: number
  width: number
  height: number
}

/** 命中目标判别联合（纯几何数据类型，不属于命中算法模块） */
export type HitTarget =
  | {
      id: string
      part: 'endpoint' | 'handle'
      center: ScreenPoint
      priority?: number
      hitRadius?: number
    }
  | {
      id: string
      part: 'segment'
      start: ScreenPoint
      end: ScreenPoint
      priority?: number
      hitRadius?: number
    }
  | {
      id: string
      part: 'label'
      rect: HitRect
      priority?: number
    }
