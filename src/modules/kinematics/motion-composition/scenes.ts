/**
 * 小船渡河三个预设的物理逻辑。
 *
 * 预设只决定船头角度的求法，不改写河宽、船速、水流速度；
 * 正对岸不可达时返回 null 与明确物理原因，不生成虚假航向或虚假结果。
 */

import {
  resolveDirectOppositeHeadingDeg,
  resolveDirectOppositeReason,
} from './physics'
import type { PresetId, RiverParams } from './physics'

export interface RiverBaseParams {
  width: number
  boatSpeed: number
  currentSpeed: number
}

export interface PresetHeading {
  angleDeg: number | null
  reason: string | null
}

export interface PresetDefinition {
  id: PresetId
  name: string
  desc: string
  /** 是否由模型锁定船头角度 */
  locksHeading: boolean
  resolveHeadingDeg(base: RiverBaseParams): PresetHeading
}

export const PRESETS: ReadonlyArray<PresetDefinition> = [
  {
    id: 'shortest-time',
    name: '垂直渡河（最短时间）',
    desc: '船头始终垂直河岸（θ = 0°），渡河时间最短 T = D / v；有水流时会向下游偏移',
    locksHeading: true,
    resolveHeadingDeg: () => ({ angleDeg: 0, reason: null }),
  },
  {
    id: 'direct-opposite',
    name: '正对岸渡河',
    desc: '调节船头抵消水流（v > u 时 θ = -arcsin(u/v)），使实际合速度垂直河岸',
    locksHeading: true,
    resolveHeadingDeg: ({ boatSpeed, currentSpeed }) => {
      const angleDeg = resolveDirectOppositeHeadingDeg(boatSpeed, currentSpeed)
      return { angleDeg, reason: resolveDirectOppositeReason(boatSpeed, currentSpeed) }
    },
  },
  {
    id: 'free',
    name: '自由调节',
    desc: '河宽、船速、水流速度与船头角度均可独立调节，探索分运动与合运动关系',
    locksHeading: false,
    resolveHeadingDeg: () => ({ angleDeg: null, reason: null }),
  },
]

export function getPreset(id: PresetId): PresetDefinition {
  const found = PRESETS.find((p) => p.id === id)
  if (!found) throw new RangeError(`未知预设：${id}`)
  return found
}

/**
 * 显式应用预设：返回新的参数对象或不可达原因。
 * 不修改传入对象；'free' 保持原有角度，不做静默覆盖。
 */
export function applyPreset(
  id: PresetId,
  current: RiverParams,
): { params: RiverParams | null; reason: string | null } {
  const preset = getPreset(id)
  if (id === 'free') return { params: { ...current }, reason: null }
  const { angleDeg, reason } = preset.resolveHeadingDeg(current)
  if (angleDeg === null) return { params: null, reason }
  return { params: { ...current, headingAngleDeg: angleDeg }, reason: null }
}
