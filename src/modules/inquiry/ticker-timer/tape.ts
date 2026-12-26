/**
 * 打点计时器虚拟实验模块 —— 纸带材料坐标与测量数据映射
 *
 * 严格遵循 V1.5 §2.1–2.4、§3.6：
 *   ξ_n = ℓ(t_n) = X_car(t_n) − X_T
 *   d_n = |ξ_n − ξ_0| ≥ 0（刻度尺非负读数）
 *   Δξ_n = ξ_n − ξ_0（带符号材料坐标差，反向边界用）
 *   x_car,n = x_car,0 + μ·d_n（仅单向；S1 远离计时器 μ = +1）
 * 不得仅凭点迹排列方向或桌面摆放朝向决定小车坐标正负。
 */

import {
  cmToMeters,
  distanceToCarPosition,
  signedMaterialDelta,
  stateAt,
  tapeDistance,
} from './physics'
import type {
  CountPoint,
  KinematicParams,
  MappingRule,
  StudentReading,
  StudentTapePoint,
  TheoryTapePoint,
} from './types'

/** 理论纸带：解析计算材料坐标 ξ、非负读数 d 与带符号材料坐标差 Δξ */
export function buildTheoryTape(
  params: KinematicParams,
  countPoints: readonly CountPoint[],
): TheoryTapePoint[] {
  const xi0 = stateAt(params, 0).xi
  return countPoints.map(cp => {
    const state = stateAt(params, cp.t)
    return {
      ...state,
      index: cp.index,
      dotIndex: cp.dotIndex,
      dM: tapeDistance(state.xi, xi0),
      deltaXi: signedMaterialDelta(params, cp.t),
    }
  })
}

/**
 * 学生测量层：刻度尺非负读数（cm）→ 单位换算（m）→ 显式 μ 映射 → 小车位置坐标
 * 仅适用于单向运动（mapping.mu 非 null）；可能反向时拒绝以非负 d_n 恢复带符号位移。
 */
export function mapStudentReadings(
  readings: readonly StudentReading[],
  xCar0: number,
  mapping: MappingRule,
): StudentTapePoint[] {
  if (
    mapping.mu === null ||
    !mapping.oneWay ||
    mapping.zeroCrossingTime !== null ||
    mapping.travelDirectionSign === 0
  ) {
    throw new RangeError(
      '全程静止（无确定运动方向）或存在速度过零或可能反向时，禁止用非负读数 d_n 恢复带符号小车坐标；须保留带符号材料坐标差 Δξ_n',
    )
  }
  return readings.map((r, idx) => {
    if (r.index !== idx) {
      throw new RangeError(`学生读数计数点序号须从 0 连续，实际：${r.index}`)
    }
    const dM = cmToMeters(r.dCm)
    const xCar = distanceToCarPosition(dM, xCar0, mapping.mu)
    return {
      index: r.index,
      dotIndex: r.dotIndex,
      t: r.t,
      dCm: r.dCm,
      dM,
      xCar,
    }
  })
}
