/**
 * force2d 纯数值命中检测（阶段 2D）。
 *
 * 仅依赖 ./types 的纯类型；不定义 HitRect/HitTarget，不依赖 labels.ts、geometry.ts、render.ts；
 * 不访问 Canvas、DOM、React，不处理 pointer/touch 事件或拖动生命周期。
 */

import type { HitTarget, ScreenPoint } from './types'

export interface HitTestInput {
  targets: readonly HitTarget[]
  point: ScreenPoint
}

export interface HitResult {
  id: string
  part: HitTarget['part']
  distance: number
  priority: number
}

/** 命中半径（CSS px），始终为半径；有效直径 44 CSS px */
const DEFAULT_HIT_RADIUS = 22

const PART_RANK: Record<HitTarget['part'], number> = {
  handle: 0,
  endpoint: 1,
  label: 2,
  segment: 3,
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isValidPoint(value: unknown): value is ScreenPoint {
  if (!value || typeof value !== 'object') return false
  const p = value as Record<string, unknown>
  return isFiniteNumber(p.x) && isFiniteNumber(p.y)
}

function isValidPart(value: unknown): value is HitTarget['part'] {
  return value === 'endpoint' || value === 'handle' || value === 'segment' || value === 'label'
}

function pointToSegmentDistance(point: ScreenPoint, start: ScreenPoint, end: ScreenPoint): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (dx === 0 && dy === 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const len2 = dx * dx + dy * dy
  if (!Number.isFinite(len2) || len2 <= 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / len2))
  const footX = start.x + dx * t
  const footY = start.y + dy * t
  return Math.hypot(point.x - footX, point.y - footY)
}

function compareCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function hitTest(input: HitTestInput): HitResult | null {
  if (!input || !isValidPoint(input.point)) return null
  if (!Array.isArray(input.targets)) return null
  const point = input.point

  const hits: Array<HitResult & { rank: number; index: number }> = []
  for (let i = 0; i < input.targets.length; i++) {
    const target: unknown = input.targets[i]
    if (!target || typeof target !== 'object') continue
    const raw = target as Record<string, unknown>
    if (typeof raw.id !== 'string' || raw.id.length === 0 || !isValidPart(raw.part)) continue

    const priority = raw.priority === undefined ? 0 : raw.priority
    const hitRadius = raw.hitRadius === undefined ? DEFAULT_HIT_RADIUS : raw.hitRadius
    if (!isFiniteNumber(priority) || !isFiniteNumber(hitRadius) || hitRadius < 0) continue

    let distance: number
    switch (raw.part) {
      case 'endpoint':
      case 'handle': {
        if (!isValidPoint(raw.center)) continue
        distance = Math.hypot(point.x - raw.center.x, point.y - raw.center.y)
        if (!Number.isFinite(distance) || distance > hitRadius) continue
        break
      }
      case 'segment': {
        if (!isValidPoint(raw.start) || !isValidPoint(raw.end)) continue
        distance = pointToSegmentDistance(point, raw.start, raw.end)
        if (!Number.isFinite(distance) || distance > hitRadius) continue
        break
      }
      case 'label': {
        const rect = raw.rect
        if (!rect || typeof rect !== 'object') continue
        const r = rect as Record<string, unknown>
        if (
          !isFiniteNumber(r.x) || !isFiniteNumber(r.y) ||
          !isFiniteNumber(r.width) || !isFiniteNumber(r.height) ||
          r.width <= 0 || r.height <= 0
        ) continue
        if (
          point.x < r.x || point.x > r.x + r.width ||
          point.y < r.y || point.y > r.y + r.height
        ) continue
        distance = 0
        break
      }
    }

    hits.push({ id: raw.id, part: raw.part, distance, priority, rank: PART_RANK[raw.part], index: i })
  }

  if (hits.length === 0) return null
  hits.sort((a, b) =>
    b.priority - a.priority ||
    a.rank - b.rank ||
    a.distance - b.distance ||
    compareCodeUnit(a.id, b.id) ||
    a.index - b.index,
  )
  const first = hits[0]
  return { id: first.id, part: first.part, distance: first.distance, priority: first.priority }
}
