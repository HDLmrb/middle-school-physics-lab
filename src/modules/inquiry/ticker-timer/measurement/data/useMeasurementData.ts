/**
 * 阶段 E2 —— 测量数据 React 控制器 Hook
 *
 * 派生结果只随 derivedRevision / params 变化而重算：草稿变化、校验失败、取消草稿
 * 直接复用旧派生对象，不调用阶段 C 物理分析函数。
 */

import { useCallback, useState } from 'react'
import { computeDerived, type ProgressiveDerived } from './derived'
import {
  cancelDraft,
  confirmDraft,
  createMeasurementRecords,
  getConfirmedRawMap,
  requestSelectCountPoint,
  resolveLeaveDraft,
  updateDraft,
  type Feedback,
  type LeaveChoice,
  type MeasurementRecordsState,
} from './records'

export interface MeasurementController {
  state: MeasurementRecordsState
  derived: ProgressiveDerived
  savedRaw: Record<number, string>
  feedback: Feedback | null
  pendingNavigation: number | null
  onDraftChange: (raw: string) => void
  onConfirm: (raw: string) => void
  onCancelDraft: () => void
  onSelectCountPoint: (index: number) => boolean
  onRemeasure: (index: number) => void
  onResolveLeave: (choice: LeaveChoice) => void
}

interface ControllerBundle {
  records: MeasurementRecordsState
  derived: ProgressiveDerived
}

export function useMeasurementData(): MeasurementController {
  const [bundle, setBundle] = useState<ControllerBundle>(() => {
    const records = createMeasurementRecords()
    return { records, derived: computeDerived(records) }
  })
  const [pendingNavigation, setPendingNavigation] = useState<number | null>(null)
  const { records: state, derived } = bundle

  /** 仅当成功确认使 derivedRevision 变化时重新调用阶段 C 编排 */
  const commit = useCallback(
    (transform: (prev: MeasurementRecordsState) => MeasurementRecordsState) => {
      setBundle(prev => {
        const next = transform(prev.records)
        if (next === prev.records) return prev
        const nextDerived = next.derivedRevision === prev.records.derivedRevision
          ? prev.derived
          : computeDerived(next)
        return { records: next, derived: nextDerived }
      })
    },
    [],
  )

  const onDraftChange = useCallback((raw: string) => {
    if (state.activeIndex === null) return
    commit(prev => updateDraft(prev, raw))
  }, [commit, state.activeIndex])

  const onConfirm = useCallback((raw: string) => {
    if (state.activeIndex === null) return
    commit(prev => {
      if (prev.activeIndex === null) return prev
      const synced = prev.points[prev.activeIndex - 1]?.draftReading === raw
        ? prev
        : updateDraft(prev, raw)
      return confirmDraft(synced)
    })
  }, [commit, state.activeIndex])

  const onCancelDraft = useCallback(() => {
    commit(cancelDraft)
  }, [commit])

  const onSelectCountPoint = useCallback((index: number): boolean => {
    const nav = requestSelectCountPoint(state, index)
    if (nav.kind === 'need-confirm') {
      setPendingNavigation(nav.pendingIndex)
      return false
    }
    const switched = nav.state !== state
    if (switched) commit(() => nav.state)
    return switched
  }, [commit, state])

  const onRemeasure = useCallback((index: number) => {
    onSelectCountPoint(index)
  }, [onSelectCountPoint])

  const onResolveLeave = useCallback((choice: LeaveChoice) => {
    if (pendingNavigation === null) return
    const target = pendingNavigation
    commit(prev => {
      const res = resolveLeaveDraft(prev, choice, target)
      if (res.kind === 'stay') {
        setPendingNavigation(null)
        return prev
      }
      if (res.kind === 'invalid') {
        // 草稿无效无法先确认；保留弹窗等待「放弃草稿并切换」或「留在当前点」
        return res.state
      }
      setPendingNavigation(null)
      return res.state
    })
  }, [commit, pendingNavigation])

  return {
    state,
    derived,
    savedRaw: getConfirmedRawMap(state),
    feedback: state.feedback,
    pendingNavigation,
    onDraftChange,
    onConfirm,
    onCancelDraft,
    onSelectCountPoint,
    onRemeasure,
    onResolveLeave,
  }
}
