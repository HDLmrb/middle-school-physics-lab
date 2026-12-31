/**
 * force2d 纯数值标签自动布局（阶段 2C）。
 *
 * 契约（阶段 2A.1 §4、阶段 2A.2 F4）：
 * - 本模块仅实现纯数值 layoutLabels：不读取 DOM / window，不调用 measureText，不绘制文字。
 * - 标签尺寸由调用方预先测量并通过 LabelSpec.size 传入，布局过程中永不缩放、裁切或隐藏标签。
 * - 候选搜索上限 12；按 priority 降序 → id 字典序 → 输入序排序，结果确定。
 * - 超出可用区时左/上边对齐可用区并标记 crowded:true（F4）。
 */

import type { ScreenPoint, SurfaceMetrics } from './types'

/** 相对锚点的候选偏移（CSS px）；align 决定 dx 的参考边 */
export interface LabelOffset {
  dx: number
  dy: number
  align?: 'left' | 'right' | 'center'
}

export interface LabelRect {
  x: number
  y: number
  width: number
  height: number
}

export interface LabelSpec {
  id: string
  text: string
  /** CSS px，由 viewport.toScreen 得到 */
  anchor: ScreenPoint
  /** 调用方已测量的 CSS px 尺寸 */
  size: { width: number; height: number }
  /** 默认 0，数值越大越优先 */
  priority?: number
  /** 模型层手动偏移（CSS px）；autoAdjust=true 时作为首选候选 */
  offset?: ScreenPoint
  /** 默认 true；false 时严格使用 anchor+offset 并 clamp，不参与候选搜索 */
  autoAdjust?: boolean
  /** 模型层覆盖候选，相对 anchor 的 CSS px 偏移 */
  candidates?: readonly LabelOffset[]
}

export interface LabelPlacement extends LabelRect {
  id: string
  /** 是否发生重叠或超出可用区；绝不静默隐藏标签 */
  crowded: boolean
  candidateIndex: number
  /** 是否偏离首选候选（切换候选或发生边界 clamp） */
  adjusted: boolean
}

export interface LabelLayoutInput {
  items: readonly LabelSpec[]
  surface: SurfaceMetrics
  /** 默认 4 CSS px */
  margin?: number
  reservedRects?: readonly LabelRect[]
}

export const DEFAULT_LABEL_MARGIN = 4
export const MAX_LABEL_CANDIDATES = 12
const DEFAULT_CANDIDATE_GAP = 6

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isValidPoint(point: ScreenPoint | undefined | null): point is ScreenPoint {
  return !!point && isFiniteNumber(point.x) && isFiniteNumber(point.y)
}

function isValidRect(rect: LabelRect | undefined | null): rect is LabelRect {
  return (
    !!rect &&
    isFiniteNumber(rect.x) && isFiniteNumber(rect.y) &&
    isFiniteNumber(rect.width) && rect.width > 0 &&
    isFiniteNumber(rect.height) && rect.height > 0
  )
}

function isValidSpec(spec: LabelSpec | undefined | null): spec is LabelSpec {
  return (
    !!spec &&
    typeof spec.id === 'string' && spec.id.length > 0 &&
    typeof spec.text === 'string' &&
    isValidPoint(spec.anchor) &&
    !!spec.size && isFiniteNumber(spec.size.width) && spec.size.width > 0 &&
    isFiniteNumber(spec.size.height) && spec.size.height > 0
  )
}

function isValidAlign(align: LabelOffset['align'] | undefined): boolean {
  return align === undefined || align === 'left' || align === 'right' || align === 'center'
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function intersectionArea(a: LabelRect, b: LabelRect): number {
  const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return ox > 0 && oy > 0 ? ox * oy : 0
}

function totalOverlap(rect: LabelRect, occupied: readonly LabelRect[]): number {
  let sum = 0
  for (const other of occupied) sum += intersectionArea(rect, other)
  return sum
}

function clampByAvailableArea(
  raw: LabelRect,
  margin: number,
  width: number,
  height: number,
): { rect: LabelRect; clamped: boolean; sizeOverflow: boolean } {
  const availLeft = margin
  const availTop = margin
  const availW = Math.max(0, width - 2 * margin)
  const availH = Math.max(0, height - 2 * margin)
  const sizeOverflow = raw.width > availW || raw.height > availH

  let x = raw.width <= availW
    ? Math.min(Math.max(raw.x, availLeft), availLeft + availW - raw.width)
    : availLeft
  let y = raw.height <= availH
    ? Math.min(Math.max(raw.y, availTop), availTop + availH - raw.height)
    : availTop
  if (!Number.isFinite(x)) x = availLeft
  if (!Number.isFinite(y)) y = availTop

  return {
    rect: { x, y, width: raw.width, height: raw.height },
    clamped: x !== raw.x || y !== raw.y,
    sizeOverflow,
  }
}

function candidateToRawRect(anchor: ScreenPoint, size: LabelSpec['size'], candidate: LabelOffset): LabelRect | null {
  const x = candidate.align === 'right'
    ? anchor.x + candidate.dx - size.width
    : candidate.align === 'center'
      ? anchor.x + candidate.dx - size.width / 2
      : anchor.x + candidate.dx
  const y = anchor.y + candidate.dy
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y, width: size.width, height: size.height }
}

function buildCandidates(
  spec: LabelSpec,
  margin: number,
  surface: SurfaceMetrics,
): readonly LabelOffset[] {
  const result: LabelOffset[] = []
  const push = (candidate: LabelOffset): void => {
    if (
      result.length < MAX_LABEL_CANDIDATES &&
      isFiniteNumber(candidate.dx) && isFiniteNumber(candidate.dy) &&
      isValidAlign(candidate.align)
    ) {
      result.push(candidate)
    }
  }

  // 手动偏移或其首选固定候选
  if (spec.autoAdjust === false) {
    push(spec.offset ? { dx: spec.offset.x, dy: spec.offset.y, align: 'left' } : { dx: 0, dy: 0, align: 'left' })
    return result.length > 0 ? result : [{ dx: 0, dy: 0, align: 'left' }]
  }
  if (spec.offset) push({ dx: spec.offset.x, dy: spec.offset.y, align: 'left' })

  if (spec.candidates) {
    for (const candidate of spec.candidates) push(candidate)
  } else {
    const w = spec.size.width
    const h = spec.size.height
    const gap = DEFAULT_CANDIDATE_GAP
    // 8 方向就近候选
    push({ dx: gap, dy: -h - gap, align: 'left' })
    push({ dx: -w - gap, dy: -h - gap, align: 'left' })
    push({ dx: gap, dy: gap, align: 'left' })
    push({ dx: -w - gap, dy: gap, align: 'left' })
    push({ dx: 0, dy: -h - gap, align: 'center' })
    push({ dx: 0, dy: gap, align: 'center' })
    push({ dx: -gap, dy: -h / 2, align: 'right' })
    push({ dx: w + gap, dy: -h / 2, align: 'left' })
    // 4 个可用区角点槽位（绝对坐标转为相对 anchor 的偏移）
    const availLeft = margin
    const availTop = margin
    const availW = Math.max(0, surface.width - 2 * margin)
    const availH = Math.max(0, surface.height - 2 * margin)
    const edgeXs = [availLeft, availLeft + Math.max(0, availW - w)]
    const edgeYs = [availTop, availTop + Math.max(0, availH - h)]
    for (const y of edgeYs) {
      for (const x of edgeXs) {
        push({ dx: x - spec.anchor.x, dy: y - spec.anchor.y, align: 'left' })
      }
    }
  }

  return result.length > 0 ? result.slice(0, MAX_LABEL_CANDIDATES) : [{ dx: 0, dy: 0, align: 'left' }]
}

/**
 * 纯数值标签布局；非法 surface 返回空数组，非法 item / reservedRect 跳过，绝不返回 NaN。
 * 相同输入恒得相同输出，不依赖随机数、时间或外部状态。
 */
export function layoutLabels(input: LabelLayoutInput): readonly LabelPlacement[] {
  const surface = input.surface
  if (
    !surface ||
    !isFiniteNumber(surface.width) || surface.width <= 0 ||
    !isFiniteNumber(surface.height) || surface.height <= 0
  ) {
    return []
  }
  const margin = isFiniteNumber(input.margin) && input.margin >= 0
    ? input.margin
    : DEFAULT_LABEL_MARGIN

  const ordered = (Array.isArray(input.items) ? input.items : [])
    .map((spec, index) => ({ spec, index }))
    .filter(({ spec }) => isValidSpec(spec))
    .sort((a, b) => {
      const pa = isFiniteNumber(a.spec.priority) ? a.spec.priority : 0
      const pb = isFiniteNumber(b.spec.priority) ? b.spec.priority : 0
      if (pa !== pb) return pb - pa
      const idDiff = compareCodeUnits(a.spec.id, b.spec.id)
      if (idDiff !== 0) return idDiff
      return a.index - b.index
    })

  const occupied: LabelRect[] = (Array.isArray(input.reservedRects) ? input.reservedRects : [])
    .filter(isValidRect)
    .map((rect) => ({ ...rect }))
  const placements: LabelPlacement[] = []

  for (const { spec } of ordered) {
    const candidates = buildCandidates(spec, margin, surface)
    let chosen: LabelPlacement | null = null
    let bestOverlap = Infinity

    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
      const candidate = candidates[candidateIndex]
      const raw = candidateToRawRect(spec.anchor, spec.size, candidate)
      if (!raw) continue
      const clamped = clampByAvailableArea(raw, margin, surface.width, surface.height)
      const overlap = totalOverlap(clamped.rect, occupied)

      if (overlap === 0) {
        chosen = {
          ...clamped.rect,
          id: spec.id,
          crowded: clamped.sizeOverflow,
          candidateIndex,
          adjusted: candidateIndex !== 0 || clamped.clamped,
        }
        break
      }
      if (overlap < bestOverlap) {
        bestOverlap = overlap
        chosen = {
          ...clamped.rect,
          id: spec.id,
          crowded: true,
          candidateIndex,
          adjusted: candidateIndex !== 0 || clamped.clamped,
        }
      }
    }

    if (!chosen) {
      const fallback = clampByAvailableArea(
        { x: margin, y: margin, width: spec.size.width, height: spec.size.height },
        margin,
        surface.width,
        surface.height,
      )
      chosen = {
        ...fallback.rect,
        id: spec.id,
        crowded: true,
        candidateIndex: 0,
        adjusted: true,
      }
    }

    placements.push(chosen)
    occupied.push({ x: chosen.x, y: chosen.y, width: chosen.width, height: chosen.height })
  }

  return placements
}
