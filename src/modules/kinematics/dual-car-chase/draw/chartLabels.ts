/**
 * 三图标签避让与窄屏简化规则（阶段 E）
 *
 * 仅调整辅助文字标签的位置与详略，不改变任何曲线坐标、事件时间 / 位置、
 * 追踪点或坐标轴；拥挤时按候选顺序选择重叠面积最小的槽位，并如实标记 crowded。
 */

import { CHART_PAD } from './chartModel'

export interface LabelRect {
  x: number
  y: number
  w: number
  h: number
}

export interface LabelAnchor {
  x: number
  y: number
  align?: 'left' | 'right'
}

export interface LabelPlacement extends LabelRect {
  /** 是否仍存在与其他标签的轻微重叠（如实记录，不隐藏关键物理信息） */
  crowded: boolean
}

export const NARROW_CANVAS_WIDTH = 340

export function isNarrowCanvas(width: number): boolean {
  return width < NARROW_CANVAS_WIDTH
}

function intersectionArea(a: LabelRect, b: LabelRect): number {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return ox > 0 && oy > 0 ? ox * oy : 0
}

export class LabelPlacer {
  private readonly boxes: LabelRect[] = []
  readonly width: number
  readonly height: number

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
  }

  /** 登记已有不可遮挡区域（标题 / 图例 / 坐标轴 / 当前追踪点标签） */
  reserve(rect: LabelRect): void {
    if (
      Number.isFinite(rect.x) &&
      Number.isFinite(rect.y) &&
      Number.isFinite(rect.w) &&
      Number.isFinite(rect.h) &&
      rect.w > 0 &&
      rect.h > 0
    ) {
      this.boxes.push(rect)
    }
  }

  get reserved(): readonly LabelRect[] {
    return this.boxes
  }

  overlapArea(rect: LabelRect): number {
    return this.boxes.reduce((sum, b) => sum + intersectionArea(rect, b), 0)
  }

  /** 在绘图区内选择第一个无重叠候选；若均重叠则取重叠最小者并标记 crowded */
  place(w: number, h: number, anchors: readonly LabelAnchor[]): LabelPlacement {
    const left = CHART_PAD.left
    const right = Math.max(left + 10, this.width - CHART_PAD.right)
    const top = CHART_PAD.top + 2
    const bottom = Math.max(top + 10, this.height - CHART_PAD.bottom - 2)
    const cw = Math.min(Math.max(w, 20), right - left)
    const ch = Math.min(Math.max(h, 12), bottom - top)

    let best: LabelPlacement | null = null
    let bestOverlap = Infinity
    for (const anchor of anchors) {
      const rawX = anchor.align === 'right' ? anchor.x - cw : anchor.x
      const rect: LabelRect = {
        x: Math.min(Math.max(rawX, left), right - cw),
        y: Math.min(Math.max(anchor.y, top), bottom - ch),
        w: cw,
        h: ch,
      }
      const overlap = this.overlapArea(rect)
      if (overlap === 0) {
        const placement = { ...rect, crowded: false }
        this.reserve(placement)
        return placement
      }
      if (overlap < bestOverlap) {
        bestOverlap = overlap
        best = { ...rect, crowded: true }
      }
    }

    const chosen: LabelPlacement = best ?? {
      x: left,
      y: top,
      w: cw,
      h: ch,
      crowded: true,
    }
    this.reserve(chosen)
    return chosen
  }
}

/** x-t 图事件标签：窄屏保留「临界 / 初始 / 编号 + 时间」，宽屏显示完整标签 */
export function compactEventTag(label: string, t: number, narrow: boolean): string {
  const time = t.toFixed(2)
  if (!narrow) return `${label} t=${time}s`
  if (label.includes('临界接触')) return `临界接触 ${time}s`
  if (label.includes('初始重合')) return `初始重合 ${time}s`
  const n = label.match(/^#(\d+)/)
  return n ? `#${n[1]} ${time}s` : `重合 ${time}s`
}

/** v-t 图位置重合标签：窄屏仅编号与时间，两车速度在图像下方说明区完整列出 */
export function compactCoincidenceVelocityTag(
  index: number,
  t: number,
  narrow: boolean,
  vA: number,
  vB: number,
): string {
  if (!narrow) return `位置重合 t=${t.toFixed(2)} · A ${vA.toFixed(1)} / B ${vB.toFixed(1)}`
  return `#${index} 重合 t=${t.toFixed(2)}s`
}

/** v-t 图速度相等提示：窄屏仍完整保留「速度相等 ≠ 位置相遇」的教学边界 */
export const VELOCITY_EQUAL_TAG = '速度相等 ≠ 位置相遇'

/** a-t 图重合提示：窄屏保留 aA = aB，实线 / 虚线在图像下方说明区解释 */
export function compactSameAccelTag(narrow: boolean): string {
  return narrow ? 'aA = aB' : 'aA = aB（实线 / 虚线）'
}

/** x-t 图持续重合提示 */
export function compactAlwaysCoincidentTag(narrow: boolean): string {
  return narrow ? '持续重合' : '两车持续重合'
}

/** 通用事件标签候选槽位：事件点四周 + 绘图区四角固定槽 */
export function eventAnchors(
  ex: number,
  ey: number,
  plotBottom: number,
  index: number,
): LabelAnchor[] {
  const bottomSlotY = Math.max(CHART_PAD.top + 4, plotBottom - 22 - index * 20)
  return [
    { x: ex - 6, y: ey - 36, align: 'right' },
    { x: ex + 10, y: ey - 36, align: 'left' },
    { x: ex - 6, y: ey + 14, align: 'right' },
    { x: ex + 10, y: ey + 14, align: 'left' },
    { x: ex - 6, y: ey - 16, align: 'right' },
    { x: ex + 10, y: ey - 16, align: 'left' },
    { x: ex - 6, y: ey + 34, align: 'right' },
    { x: ex + 10, y: ey + 34, align: 'left' },
    { x: ex - 6, y: bottomSlotY, align: 'right' },
    { x: ex + 10, y: bottomSlotY, align: 'left' },
    { x: ex - 6, y: CHART_PAD.top + 4 + index * 20, align: 'right' },
    { x: ex + 10, y: CHART_PAD.top + 4 + index * 20, align: 'left' },
  ]
}

/** 顶部 / 底部固定槽候选（用于速度相等、持续重合、aA = aB 等状态提示） */
export function cornerAnchors(
  width: number,
  plotBottom: number,
  index = 0,
): LabelAnchor[] {
  const plotRight = width - CHART_PAD.right
  const topSlot = CHART_PAD.top + 4 + index * 21
  const bottomSlot = Math.max(CHART_PAD.top + 4, plotBottom - 22 - index * 21)
  return [
    { x: plotRight - 6, y: topSlot, align: 'right' },
    { x: CHART_PAD.left + 4, y: topSlot, align: 'left' },
    { x: plotRight - 6, y: bottomSlot, align: 'right' },
    { x: CHART_PAD.left + 4, y: bottomSlot, align: 'left' },
    { x: plotRight - 6, y: topSlot + 21, align: 'right' },
    { x: CHART_PAD.left + 4, y: topSlot + 21, align: 'left' },
  ]
}

/** 速度过零反向标签候选：零线上下与左右 */
export function turningAnchors(
  tx: number,
  zeroY: number,
  car: 'A' | 'B',
  plotBottom: number,
): LabelAnchor[] {
  const upper = zeroY - 26
  const lower = Math.min(zeroY + 8, plotBottom - 22)
  const preferred = car === 'A' ? [upper, lower, upper - 20, lower + 20] : [lower, upper, lower + 20, upper - 20]
  const anchors: LabelAnchor[] = []
  for (const y of preferred) {
    anchors.push({ x: tx - 6, y, align: 'right' })
    anchors.push({ x: tx + 10, y, align: 'left' })
  }
  return anchors
}
