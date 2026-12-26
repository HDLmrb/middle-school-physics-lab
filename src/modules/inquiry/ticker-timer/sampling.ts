/**
 * 打点计时器虚拟实验模块 —— 打点时刻与计数点采样
 *
 * 严格区分：T_dot = 1/f（原始打点周期）与 Δt = k·T_dot（计数点时间间隔）。
 * 所有时刻由解析式 n·T_dot 生成，不做逐帧累积相加。
 */

import { assertParams, countDeltaT, dotPeriod, dotTime } from './physics'
import type { CountPoint, DotSample, KinematicParams } from './types'

/** 防止一次生成过多打点导致内存问题 */
export const MAX_DOTS = 100_000

/** 生成 [0, duration] 内全部打点时刻 t_n = n·T_dot */
export function generateDotTimes(params: KinematicParams, maxDots = MAX_DOTS): DotSample[] {
  assertParams(params)
  if (!Number.isInteger(maxDots) || maxDots < 1) {
    throw new RangeError(`打点数量上限必须为正整数，实际：${String(maxDots)}`)
  }
  const tDot = dotPeriod(params.frequencyHz)
  const lastIndex = Math.floor(params.duration / tDot + 1e-9)
  if (lastIndex + 1 > maxDots) {
    throw new RangeError(
      `打点数量 ${lastIndex + 1} 超出上限 ${maxDots}，请缩短时长或分段处理`,
    )
  }
  const dots: DotSample[] = []
  for (let n = 0; n <= lastIndex; n += 1) {
    dots.push({ index: n, t: dotTime(n, params.frequencyHz) })
  }
  return dots
}

/** 每隔 k 个打点周期取一个计数点：dotIndex = j·k，t_j = j·k·T_dot = j·Δt */
export function generateCountPoints(params: KinematicParams, dots?: DotSample[]): CountPoint[] {
  assertParams(params)
  const k = params.countIntervalPeriods
  const tDot = dotPeriod(params.frequencyHz)
  const deltaT = countDeltaT(k, params.frequencyHz)
  const allDots = dots ?? generateDotTimes(params)
  const maxDotIndex = allDots.length > 0 ? allDots[allDots.length - 1].index : -1
  const count: CountPoint[] = []
  for (let j = 0; ; j += 1) {
    const dotIndex = j * k
    if (dotIndex > maxDotIndex) break
    count.push({ index: j, dotIndex, t: dotIndex * tDot })
    // 使用解析式 j·Δt 校验与 dotIndex·T_dot 的一致性
    if (Math.abs(count[count.length - 1].t - j * deltaT) > 1e-9) {
      throw new RangeError(`计数点时刻解析不一致：j = ${j}`)
    }
  }
  return count
}
