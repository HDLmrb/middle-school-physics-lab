/**
 * 阶段 E1 —— 虚拟纸带与刻度尺统一坐标映射（唯一坐标转换源）
 *
 * 全部纸带几何来自阶段 C 冻结接口：generateDotTimes / generateCountPoints / materialPosition。
 * 理论点迹只用于渲染理想纸带，不写入任何学生读数状态。
 *
 * 状态边界：
 * - rulerOffsetCm：刻度尺整体相对 p₀ 的偏移（cm），唯一尺身几何状态。
 * - viewportPanPx：放大视口平移量（CSS 逻辑 px），只改变可见区段，不影响尺—纸带相对关系。
 */

import { dotTime, materialPosition } from '../physics'
import { generateCountPoints, generateDotTimes } from '../sampling'
import type { CountPoint, DotSample, KinematicParams } from '../types'

/** S1 标准单向牵引理想模型参数（与阶段 D 已验证口径一致） */
export const E1_PARAMS: KinematicParams = {
  frequencyHz: 50,
  countIntervalPeriods: 5,
  x0: 0,
  v0: 0.20,
  a: 0.20,
  duration: 1.00,
  timerPosX: -0.20,
  carStartX: 0,
  positiveDirection: 'away-from-timer',
  oneWay: true,
}

/** 放大档位对应的刻度比例：每 1 cm 的 CSS 逻辑像素数 */
export const E1_PX_PER_CM = { 4: 240, 8: 480 } as const
export type Magnification = keyof typeof E1_PX_PER_CM
/** 默认精细估读档 */
export const DEFAULT_MAGNIFICATION: Magnification = 8

/** 刻度尺整体偏移的允许范围：p₀ 邻域 ±2 mm（V1.2 约束） */
export const RULER_OFFSET_LIMIT_CM = 0.2

/** 画布两端留白（CSS 逻辑 px） */
export const CANVAS_MARGIN_PX = 120

export interface TapeDot extends DotSample {
  /** 相对 p₀ 的材料累计距离（cm），仅用于渲染 */
  cm: number
  /** 是否为计数点 */
  isCountPoint: boolean
  /** 计数点编号 j；非计数点为 null */
  countIndex: number | null
}

/** 由阶段 C 生成 51 个原始点迹与 11 个计数点的渲染几何 */
export function buildTapeGeometry(params: KinematicParams): {
  dots: TapeDot[]
  countPoints: CountPoint[]
} {
  const dotSamples = generateDotTimes(params)
  const countPoints = generateCountPoints(params, dotSamples)
  const xi0 = materialPosition(params, 0)
  const countByDot = new Map(countPoints.map(cp => [cp.dotIndex, cp.index]))
  const dots: TapeDot[] = dotSamples.map(dot => ({
    ...dot,
    cm: (materialPosition(params, dot.t) - xi0) * 100,
    isCountPoint: countByDot.has(dot.index),
    countIndex: countByDot.get(dot.index) ?? null,
  }))
  return { dots, countPoints }
}

/** 统一坐标：材料累计距离 cm → 画布 CSS 逻辑 px（p₀ 位于 originPx） */
export function cmToCanvasX(cm: number, pxPerCm: number, originPx: number): number {
  return originPx + cm * pxPerCm
}

/** 统一坐标：刻度尺第 scaleCm 厘米线 → 画布 CSS 逻辑 px */
export function scaleToCanvasX(
  scaleCm: number,
  rulerOffsetCm: number,
  pxPerCm: number,
  originPx: number,
): number {
  return cmToCanvasX(scaleCm - rulerOffsetCm, pxPerCm, originPx)
}

/** 刻度尺零刻度在画布中的位置（用于对齐 p₀） */
export function rulerZeroToCanvasX(
  rulerOffsetCm: number,
  pxPerCm: number,
  originPx: number,
): number {
  return scaleToCanvasX(0, rulerOffsetCm, pxPerCm, originPx)
}

/** 放大画布逻辑总宽：覆盖整条纸带（按当前档位比例）+ 两端留白 */
export function magnifiedCanvasWidth(pxPerCm: number, maxCm: number): number {
  return maxCm * pxPerCm + CANVAS_MARGIN_PX * 2
}

/** 进入测量时把目标点居中到可见视口（只计算 viewportPanPx） */
export function autoCenterPan(
  targetCanvasX: number,
  viewportWidthPx: number,
  canvasWidthPx: number,
): number {
  return clamp(targetCanvasX - viewportWidthPx / 2, 0, Math.max(0, canvasWidthPx - viewportWidthPx))
}

/** 拖动尺身：按指针位移换算 rulerOffsetCm 变化，并限制在 p₀ 邻域 */
export function applyRulerDrag(
  prevOffsetCm: number,
  deltaPx: number,
  pxPerCm: number,
): number {
  return clampOffset(prevOffsetCm + deltaPx / pxPerCm)
}

/** 微调尺身整体位置（deltaMm：±1 或 ±0.1 mm），只返回新的 rulerOffsetCm */
export function nudgeRulerOffset(prevOffsetCm: number, deltaMm: number): number {
  return clampOffset(prevOffsetCm + deltaMm / 10)
}

/** 吸附 p₀：零刻度与 p₀ 对齐 */
export function snapOffsetToP0(): number {
  return 0
}

/** 目标点在刻度尺上的相对位置（仅用于几何关系说明，绝不写入学生读数或输入框） */
export function relativeScaleCm(targetCm: number, rulerOffsetCm: number): number {
  return targetCm - rulerOffsetCm
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampOffset(offsetCm: number): number {
  return clamp(Number(offsetCm.toFixed(4)), -RULER_OFFSET_LIMIT_CM, RULER_OFFSET_LIMIT_CM)
}

/** 学生读数校验：原文保留，只允许非负数值且最多两位小数 */
export function validateReading(raw: string): { valid: boolean; message: string; dCm: number | null } {
  const text = raw.trim()
  if (text === '') return { valid: false, message: '请输入你的估读结果。', dCm: null }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return {
      valid: false,
      message: '读数格式不正确：请输入非负数字，最多保留两位小数（单位 cm），如 12.50。',
      dCm: null,
    }
  }
  const value = Number(text)
  if (!Number.isFinite(value) || value < 0) {
    return { valid: false, message: '读数须为非负有限数值（单位 cm）。', dCm: null }
  }
  const decimalPlaces = text.includes('.') ? text.split('.')[1].length : 0
  const hint = decimalPlaces < 2
    ? '已保存你的原文；建议估读到 0.01 cm（例如 12.50 cm）。'
    : '已按原文保存读数。'
  return { valid: true, message: hint, dCm: value }
}

/** 由阶段 C 获取某计数点对应的原始打点序号与时刻（仅用于界面标注，不参与读数计算） */
export function countPointMeta(params: KinematicParams, countIndex: number): {
  dotIndex: number
  t: number
} {
  const cp = generateCountPoints(params)[countIndex]
  return { dotIndex: cp.dotIndex, t: cp.t }
}

/** 原始打点序号 → 时刻（阶段 C 解析式） */
export function sampleDotTime(params: KinematicParams, dotIndex: number): number {
  return dotTime(dotIndex, params.frequencyHz)
}
