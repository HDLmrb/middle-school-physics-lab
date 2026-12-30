/**
 * 平台通用三维实验基础类型。
 *
 * 与具体学科、具体物理模型解耦；仅描述三维场景、视角与可复用表达元素。
 */

export type Vec3Tuple = [number, number, number]

/** 球坐标视角状态：方位角、极角、观察距离与目标点 */
export interface OrbitState {
  /** 绕 Y 轴的水平旋转角（弧度） */
  azimuth: number
  /** 与 +Y 轴的夹角（弧度），范围 [minPolar, maxPolar] */
  polar: number
  /** 相机到目标点的距离 */
  distance: number
  /** 观察中心 */
  target: Vec3Tuple
}

export interface OrbitLimits {
  minPolar: number
  maxPolar: number
  minDistance: number
  maxDistance: number
  rotateSpeed: number
  zoomSpeed: number
}

/** 三维场景基础配置 */
export interface StageOptions {
  /** 明亮教材式背景色 */
  background?: number
  /** 初始视角 */
  initialView?: OrbitState
  /** 视角约束 */
  limits?: OrbitLimits
  /** 设备像素比上限，控制 iPad 高分屏开销 */
  maxPixelRatio?: number
  /** 相机视场角 */
  fov?: number
  /** 近裁剪面 */
  near?: number
  /** 远裁剪面 */
  far?: number
}

/** 三维坐标轴的显示配置 */
export interface AxesOptions {
  /** 各轴正方向长度 */
  length?: number
  /** 轴线粗细（世界单位） */
  radius?: number
}

/** 方向箭头的显示配置 */
export interface ArrowOptions {
  color: number
  /** 杆半径 */
  shaftRadius?: number
  /** 箭头锥半径 */
  headRadius?: number
  /** 箭头锥长度 */
  headLength?: number
  /** 标签文本（可为空） */
  label?: string
}

/** 轨迹线的显示配置 */
export interface TrajectoryOptions {
  color: number
  /** 线宽提示（WebGL 多数平台固定为 1px，仅作语义记录） */
  lineWidth?: number
  opacity?: number
}

/** 文字标注配置 */
export interface LabelOptions {
  color?: string
  background?: string
  fontSize?: number
  /** 精灵在世界坐标中的缩放系数 */
  scale?: number
}

export const DEFAULT_ORBIT_LIMITS: OrbitLimits = {
  minPolar: 0.18,
  maxPolar: Math.PI - 0.18,
  minDistance: 2.2,
  maxDistance: 60,
  rotateSpeed: 0.0075,
  zoomSpeed: 0.0015,
}

export const DEFAULT_INITIAL_VIEW: OrbitState = {
  azimuth: Math.PI * 0.26,
  polar: Math.PI * 0.36,
  distance: 24,
  target: [0, 0, 0],
}

export const DEFAULT_STAGE_OPTIONS: Required<
  Pick<StageOptions, 'background' | 'maxPixelRatio' | 'fov' | 'near' | 'far'>
> = {
  background: 0xf5f8fc,
  maxPixelRatio: 2,
  fov: 42,
  near: 0.1,
  far: 200,
}
