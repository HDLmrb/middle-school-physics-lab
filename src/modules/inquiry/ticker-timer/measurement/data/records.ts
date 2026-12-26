/**
 * 阶段 E2 —— 学生测量记录与草稿状态机（纯函数）
 *
 * 严格分离：confirmedReading（最近一次成功确认）与 draftReading / draftStatus（编辑中草稿）。
 * 只复用阶段 C 接口（generateCountPoints / deriveMapping / cmToMeters / distanceToCarPosition）
 * 与 E1 的 validateReading 规则，不复制物理公式，不用理论值补齐学生读数。
 */

import {
  cmToMeters,
  deriveMapping,
  distanceToCarPosition,
} from '../../physics'
import { generateCountPoints } from '../../sampling'
import type { CountPoint, KinematicParams } from '../../types'
import { E1_PARAMS } from '../geometry'

export type DraftValidationStatus =
  | 'empty'
  | 'format-error'
  | 'invalid-value'
  | 'valid'

export interface ConfirmedReading {
  index: number
  dotIndex: number
  t: number
  /** 最近一次成功确认的学生原始输入字符串；不补零、不回写数值化结果 */
  rawReading: string
  /** 由校验后字符串数值化得到，仅计算时使用 */
  dCm: number
  /** 仅成功确认时递增：首次 1，重测成功 2… */
  revision: number
  updatedAt: number | null
}

export interface PointMeasurementState {
  index: number
  confirmedReading: ConfirmedReading | null
  draftReading: string
  draftStatus: DraftValidationStatus
  draftMessage: string | null
}

export interface Feedback {
  message: string
  error: boolean
}

export interface MeasurementRecordsState {
  params: KinematicParams
  countPoints: readonly CountPoint[]
  /** 固定按计数点编号 1..10 索引 */
  points: readonly PointMeasurementState[]
  activeIndex: number | null
  feedback: Feedback | null
  /** 与实际成功确认事件对应的派生版本号；草稿变化/校验失败/取消均不改变 */
  derivedRevision: number
}

export interface DraftValidation {
  status: DraftValidationStatus
  message: string | null
  dCm: number | null
}

const READING_PATTERN = /^\d+(\.\d{1,2})?$/

/** 草稿校验：trim 后用于校验与数值化；原文由调用方独立保存 */
export function validateDraft(
  draftReading: string,
  params: KinematicParams,
): DraftValidation {
  if (draftReading === '') {
    return { status: 'empty', message: null, dCm: null }
  }
  const text = draftReading.trim()
  if (text === '') {
    return { status: 'format-error', message: '请输入你的估读结果。', dCm: null }
  }
  if (!READING_PATTERN.test(text)) {
    return {
      status: 'format-error',
      message: '读数格式不正确：请输入非负数字，最多保留两位小数（单位 cm），如 12.50。',
      dCm: null,
    }
  }
  const dCm = Number(text)
  const mapping = deriveMapping(params)
  try {
    // 阶段 C 数值约束：非负有限 + μ 映射可用；异常测量值（如 999 cm）合法通过
    const dM = cmToMeters(dCm)
    distanceToCarPosition(dM, params.x0, mapping.mu)
  } catch (error) {
    return {
      status: 'invalid-value',
      message: `读数数值无效：${error instanceof Error ? error.message : String(error)}`,
      dCm: null,
    }
  }
  const decimalPlaces = text.includes('.') ? text.split('.')[1].length : 0
  const hint = decimalPlaces < 2
    ? '建议估读到 0.01 cm（例如 12.50 cm）。'
    : '已按原文保存读数。'
  return { status: 'valid', message: hint, dCm }
}

export function createMeasurementRecords(
  params: KinematicParams = E1_PARAMS,
): MeasurementRecordsState {
  const countPoints = generateCountPoints(params)
  const points: PointMeasurementState[] = []
  for (let j = 1; j < countPoints.length; j += 1) {
    points.push({
      index: j,
      confirmedReading: null,
      draftReading: '',
      draftStatus: 'empty',
      draftMessage: null,
    })
  }
  return {
    params,
    countPoints,
    points,
    activeIndex: null,
    feedback: null,
    derivedRevision: 0,
  }
}

function pointAt(state: MeasurementRecordsState, index: number | null): PointMeasurementState | null {
  if (index === null) return null
  return state.points[index - 1] ?? null
}

function replacePoint(
  state: MeasurementRecordsState,
  index: number,
  next: PointMeasurementState,
): MeasurementRecordsState {
  return {
    ...state,
    points: state.points.map(p => (p.index === index ? next : p)),
  }
}

/** 更新当前草稿：只触碰草稿字段，confirmedReading / revision / derivedRevision 均不变 */
export function updateDraft(state: MeasurementRecordsState, raw: string): MeasurementRecordsState {
  const active = pointAt(state, state.activeIndex)
  if (!active) return state
  const validation = validateDraft(raw, state.params)
  return replacePoint(state, active.index, {
    ...active,
    draftReading: raw,
    draftStatus: validation.status,
    draftMessage: validation.message,
  })
}

/** 确认草稿：仅 valid 时覆盖旧读数并递增 revision 与 derivedRevision */
export function confirmDraft(state: MeasurementRecordsState): MeasurementRecordsState {
  const active = pointAt(state, state.activeIndex)
  if (!active) {
    return { ...state, feedback: { message: '请先选择一个计数点。', error: true } }
  }
  const cp = state.countPoints[active.index]
  const validation = validateDraft(active.draftReading, state.params)
  if (validation.status !== 'valid' || validation.dCm === null) {
    return {
      ...state,
      feedback: {
        message: validation.message ?? '草稿未通过校验，不能确认；已有有效读数不受影响。',
        error: true,
      },
    }
  }
  const prevRevision = active.confirmedReading?.revision ?? 0
  const confirmed: ConfirmedReading = {
    index: active.index,
    dotIndex: cp.dotIndex,
    t: cp.t,
    rawReading: active.draftReading,
    dCm: validation.dCm,
    revision: prevRevision + 1,
    updatedAt: Date.now(),
  }
  return {
    ...replacePoint(state, active.index, {
      ...active,
      confirmedReading: confirmed,
      draftReading: '',
      draftStatus: 'empty',
      draftMessage: null,
    }),
    feedback: {
      message: `已确认 p${active.index} = ${confirmed.rawReading} cm（第 ${confirmed.revision} 次确认）。${validation.message ?? ''}`,
      error: false,
    },
    derivedRevision: state.derivedRevision + 1,
  }
}

/** 取消草稿：旧已确认记录与派生版本不变 */
export function cancelDraft(state: MeasurementRecordsState): MeasurementRecordsState {
  const active = pointAt(state, state.activeIndex)
  if (!active) return state
  return {
    ...replacePoint(state, active.index, {
      ...active,
      draftReading: '',
      draftStatus: 'empty',
      draftMessage: null,
    }),
    feedback: { message: `已取消 p${active.index} 草稿，已确认读数保持不变。`, error: false },
  }
}

/** 直接切换计数点：仅改变 activeIndex 与反馈，不触碰任何点的 confirmedReading 与草稿 */
export function switchCountPoint(
  state: MeasurementRecordsState,
  index: number,
): MeasurementRecordsState {
  if (index < 1 || index >= state.countPoints.length || index === state.activeIndex) return state
  return { ...state, activeIndex: index, feedback: null }
}

/** 当前是否存在未确认草稿（离开保护触发条件） */
export function hasUnconfirmedDraft(state: MeasurementRecordsState): boolean {
  const active = pointAt(state, state.activeIndex)
  return active !== null && active.draftReading !== ''
}

export type NavigationResult =
  | { kind: 'switch'; state: MeasurementRecordsState }
  | { kind: 'need-confirm'; pendingIndex: number; state: MeasurementRecordsState }

/** 请求切换计数点：若当前存在未确认草稿，返回 need-confirm，由 UI 提供明确离开确认 */
export function requestSelectCountPoint(
  state: MeasurementRecordsState,
  index: number,
): NavigationResult {
  if (index < 1 || index >= state.countPoints.length) {
    return { kind: 'switch', state }
  }
  if (index === state.activeIndex) return { kind: 'switch', state }
  if (hasUnconfirmedDraft(state)) {
    return { kind: 'need-confirm', pendingIndex: index, state }
  }
  return { kind: 'switch', state: switchCountPoint(state, index) }
}

export type LeaveChoice = 'confirm' | 'discard' | 'stay'

export type LeaveResolution =
  | { kind: 'switch'; state: MeasurementRecordsState }
  | { kind: 'stay'; state: MeasurementRecordsState }
  | { kind: 'invalid'; state: MeasurementRecordsState }

/** 离开未确认草稿的明确确认：先确认（仅 valid）/ 放弃草稿 / 留在当前点 */
export function resolveLeaveDraft(
  state: MeasurementRecordsState,
  choice: LeaveChoice,
  pendingIndex: number,
): LeaveResolution {
  if (choice === 'stay') return { kind: 'stay', state }
  if (choice === 'discard') {
    return { kind: 'switch', state: switchCountPoint(cancelDraft(state), pendingIndex) }
  }
  const active = pointAt(state, state.activeIndex)
  if (!active) return { kind: 'stay', state }
  const validation = validateDraft(active.draftReading, state.params)
  if (validation.status !== 'valid') {
    return {
      kind: 'invalid',
      state: {
        ...state,
        feedback: {
          message: `p${active.index} 草稿未通过校验，无法先确认；已有有效读数未受影响。请选择「放弃草稿并切换」或「留在当前点」。`,
          error: true,
        },
      },
    }
  }
  return { kind: 'switch', state: switchCountPoint(confirmDraft(state), pendingIndex) }
}

/** 重新测量入口：同样受离开保护，不破坏已有有效记录 */
export function startRemeasure(
  state: MeasurementRecordsState,
  index: number,
): NavigationResult {
  return requestSelectCountPoint(state, index)
}

/** 向 E1 视图投影已确认原文（仅已确认项，草稿不进入 savedRaw） */
export function getConfirmedRawMap(state: MeasurementRecordsState): Record<number, string> {
  const map: Record<number, string> = {}
  for (const p of state.points) {
    if (p.confirmedReading) map[p.index] = p.confirmedReading.rawReading
  }
  return map
}

/** 当前点是否处于重新测量（已有有效确认记录，且草稿与之不同） */
export function isRemeasuring(point: PointMeasurementState): boolean {
  return point.confirmedReading !== null
    && point.draftReading !== ''
    && point.draftReading !== point.confirmedReading.rawReading
}
