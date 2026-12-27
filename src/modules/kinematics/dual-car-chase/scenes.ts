/**
 * 双车追及与相遇 —— 六个典型情景的真实参数配置与展示文本
 *
 * 情景参数与阶段 A 视觉原型保持一致，但不再携带示例交点文字；
 * 事件与运动状态全部由 physics.ts 实时计算，本文件不提供任何预设事件结果。
 */

import {
  carPosition,
  solveCoincidences,
  type CoincidenceEvent,
  type CoincidenceResult,
  type DualCarParams,
} from './physics'
import { MIN_SPAN_M, type ViewRange } from '../uniform-acceleration/view'

export interface DualCarScene {
  id: string
  name: string
  desc: string
  params: DualCarParams
}

export const DUAL_CAR_SCENES: readonly DualCarScene[] = [
  {
    id: 'chase-uniform',
    name: '匀速追及',
    desc: 'A 在后、速度更大，最终追上 B',
    params: {
      carA: { x0: 0, v0: 8, a: 0 },
      carB: { x0: 12, v0: 3, a: 0 },
      duration: 5,
    },
  },
  {
    id: 'chase-no',
    name: '匀速无法追及',
    desc: '后车速度更小，间距持续增大',
    params: {
      carA: { x0: 0, v0: 3, a: 0 },
      carB: { x0: 12, v0: 4, a: 0 },
      duration: 6,
    },
  },
  {
    id: 'chase-accel',
    name: '加速追及',
    desc: 'A 加速，由远及近追上匀速 B',
    params: {
      carA: { x0: 0, v0: 2, a: 1.5 },
      carB: { x0: 10, v0: 4, a: 0 },
      duration: 6,
    },
  },
  {
    id: 'chase-critical',
    name: '减速追及临界',
    desc: '间距先减小后增大，恰好相切',
    params: {
      carA: { x0: 0, v0: 12, a: -2 },
      carB: { x0: 16, v0: 4, a: 0 },
      duration: 8,
    },
  },
  {
    id: 'meet-uniform',
    name: '匀速相向相遇',
    desc: '两车相向运动，相遇后继续前进',
    params: {
      carA: { x0: 0, v0: 5, a: 0 },
      carB: { x0: 30, v0: -4, a: 0 },
      duration: 5,
    },
  },
  {
    id: 'meet-accel',
    name: '匀变速相向相遇',
    desc: '两车各自加速或减速后相遇',
    params: {
      carA: { x0: 0, v0: 2, a: 1 },
      carB: { x0: 28, v0: -6, a: 0.5 },
      duration: 6,
    },
  },
]

export const DEFAULT_DUAL_SCENE = DUAL_CAR_SCENES[0]

export function cloneParams(p: DualCarParams): DualCarParams {
  return {
    carA: { ...p.carA },
    carB: { ...p.carB },
    duration: p.duration,
  }
}

/** 参数应用时计算一次的目标标尺范围：覆盖 0、两车全轨迹与全部有效事件位置 */
export function dualTargetRange(p: DualCarParams, samples = 240): ViewRange {
  let min = 0
  let max = 0
  const n = Math.max(2, samples)
  for (let i = 0; i <= n; i++) {
    const t = (p.duration * i) / n
    min = Math.min(min, carPosition(p.carA, t, p.duration), carPosition(p.carB, t, p.duration))
    max = Math.max(max, carPosition(p.carA, t, p.duration), carPosition(p.carB, t, p.duration))
  }
  for (const e of solveCoincidences(p).events) {
    min = Math.min(min, e.x)
    max = Math.max(max, e.x)
  }
  const span = Math.max(max - min, MIN_SPAN_M)
  const pad = span * 0.08
  return { min: min - pad, max: max + pad }
}

export function eventLabel(event: CoincidenceEvent): string {
  if (event.kind === 'continuous') return '持续重合'
  if (event.kind === 'initial') return '初始重合'
  if (event.tangent) return '临界接触（未穿越）'
  return '追上 / 相遇'
}

/** 事件展示文案：保留全部有效事件，不把「时段内无重合」写成「永远不会相遇」 */
export function formatCoincidenceEvents(result: CoincidenceResult): string {
  if (result.alwaysCoincident) return '两车在整个观察时段内持续重合'
  if (result.events.length === 0) return '观察时段内未发生位置重合'
  return result.events
    .map(
      (e, i) =>
        `${i + 1}. ${eventLabel(e)}：t = ${e.t.toFixed(2)} s，x = ${e.x.toFixed(2)} m`,
    )
    .join('；')
}

/** 运动状态说明：根据真实参数报告两车变号时刻与间距极值时刻 */
export function formatMotionInsight(
  p: DualCarParams,
  carTurningTime: (car: DualCarParams['carA'], duration: number) => number | null,
  relativeTurningTime: (params: DualCarParams) => number | null,
  gapAt: (params: DualCarParams, t: number) => number,
): string[] {
  const lines: string[] = []
  const tA = carTurningTime(p.carA, p.duration)
  const tB = carTurningTime(p.carB, p.duration)
  if (tA !== null) lines.push(`A 车在 t = ${tA.toFixed(2)} s 时速度减为零并反向。`)
  if (tB !== null) lines.push(`B 车在 t = ${tB.toFixed(2)} s 时速度减为零并反向。`)
  const tr = relativeTurningTime(p)
  if (tr !== null) {
    lines.push(`两车间距在 t = ${tr.toFixed(2)} s 时达到极值 ${gapAt(p, tr).toFixed(2)} m。`)
  }
  if (lines.length === 0) lines.push('观察时段内两车速度均未变号，间距单调变化。')
  return lines
}
