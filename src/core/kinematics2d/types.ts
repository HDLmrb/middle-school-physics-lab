/**
 * 二维运动公共基础类型（纯数学，与具体场景、React、Canvas、DOM 解耦）。
 *
 * 物理坐标约定：x 沿右方为正，y 沿上方为正；屏幕坐标 y 轴向下。
 */

export interface Vec2 {
  x: number
  y: number
}

export interface ScreenPoint {
  x: number
  y: number
}

export interface PlaneBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

export interface ViewportSize {
  width: number
  height: number
}

export interface Insets {
  left: number
  right: number
  top: number
  bottom: number
}

/** 等比例二维坐标映射：横纵共享唯一 scale，杜绝比例失真 */
export interface Mapping2D {
  /** px / 物理单位，横纵唯一 */
  scale: number
  /** 物理原点 (0, 0) 对应的屏幕坐标 */
  origin: ScreenPoint
  viewport: ViewportSize
  bounds: PlaneBounds
  insets: Insets
  toScreen(p: Vec2): ScreenPoint
  toPhysical(p: ScreenPoint): Vec2
}
