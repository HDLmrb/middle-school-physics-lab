/**
 * 打点计时器虚拟实验模块 —— 视图几何映射（阶段 D）
 *
 * 本文件仅做「阶段 C 物理输出 → SVG 屏幕坐标」的视图变换，不计算任何运动学公式。
 * 所有位置、材料坐标与打点时刻均由阶段 C 的 stateAt / materialPosition /
 * generateDotTimes 提供；μ 只由 deriveMapping 推导，视图层不指定或重算 μ。
 */

import { materialPosition, stateAt } from './physics'
import { generateDotTimes } from './sampling'
import type { KinematicParams } from './types'

export const STAGE_WIDTH = 880
export const STAGE_HEIGHT = 300

/** 视图世界坐标范围（m），覆盖 X_T、小车全程、定滑轮与纸带自由端 */
export const WORLD_MIN_X = -0.34
export const WORLD_MAX_X = 0.56
export const PX_PER_METER = STAGE_WIDTH / (WORLD_MAX_X - WORLD_MIN_X)

export const worldToPx = (worldX: number): number => (worldX - WORLD_MIN_X) * PX_PER_METER

export const BOARD_Y = 196
export const CAR_Y = 156
export const TAPE_Y = 168
export const TIMER_Y = 130
export const PULLEY_Y = 176

export interface DotVisual {
  /** 打点序号 n（从 0 起） */
  index: number
  t: number
  /** 该点迹在装置空间的屏幕横坐标 */
  xPx: number
}

export interface StageVisual {
  /** 当前仿真时刻（s） */
  t: number
  /** 小车在装置空间的屏幕横坐标 */
  carXPx: number
  /** 纸带在装置空间的左右端屏幕横坐标 */
  tapeLeftPx: number
  tapeRightPx: number
  /** 已打出的点迹 */
  dots: DotVisual[]
  /** 固定打点位置（计时器处）屏幕横坐标 */
  timerDotPx: number
}

/**
 * 按阶段 C 统一时间轴生成当前时刻的装置视图。
 *
 * 几何依据（V1.5）：车端固定于小车，纸带材料坐标 ξ 从车端向自由端递增，
 * 故材料坐标 ξ 的点在装置空间中的位置 = x_car(t_now) − ξ。
 * 旧点迹随纸带一起向右移动，时间顺序 p₀→p₁→… 在装置空间中指向 −X（与小车运动反号）。
 */
export function buildStageVisual(params: KinematicParams, tNow: number): StageVisual {
  const t = Math.max(0, Math.min(params.duration, tNow))
  const carX = stateAt(params, t).xCar
  const xiFree = materialPosition(params, params.duration) + 0.08
  const carXPx = worldToPx(carX)
  const tapeLeftPx = worldToPx(carX - xiFree)
  const tapeRightPx = carXPx

  const dots = generateDotTimes(params)
    .filter(dot => dot.t <= t + 1e-9)
    .map(dot => ({
      index: dot.index,
      t: dot.t,
      xPx: worldToPx(carX - materialPosition(params, dot.t)),
    }))

  return {
    t,
    carXPx,
    tapeLeftPx,
    tapeRightPx,
    dots,
    timerDotPx: worldToPx(params.timerPosX),
  }
}
