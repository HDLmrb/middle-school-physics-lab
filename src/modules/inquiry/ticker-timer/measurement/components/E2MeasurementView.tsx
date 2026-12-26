/**
 * 阶段 E2 —— 受控测量视图
 *
 * 只消费外部传入的 MeasurementController，不调用 useMeasurementData()。
 * DOM 结构、className、data-e2-* 属性、文案与事件行为与原 E2Controller 完全一致，
 * 供 E2Controller（独立入口）与 E3Controller（单实例共享入口）共同复用。
 */

import { validateDraft } from '../data/records'
import type { MeasurementController } from '../data/useMeasurementData'
import E1App, { type E1DataBridge } from '../E1App'
import { MeasurementRecordPanel } from './MeasurementRecordPanel'

export function E2MeasurementView({ controller }: { controller: MeasurementController }) {
  const { state, pendingNavigation, onResolveLeave } = controller

  const bridge: E1DataBridge = {
    draft: state.activeIndex === null ? '' : (state.points[state.activeIndex - 1]?.draftReading ?? ''),
    savedRaw: controller.savedRaw,
    feedback: controller.feedback,
    onDraftChange: controller.onDraftChange,
    onConfirm: controller.onConfirm,
    onSelectCountPoint: controller.onSelectCountPoint,
  }

  const activePoint = state.activeIndex === null ? null : state.points[state.activeIndex - 1]
  const pendingDraftValid = activePoint !== null
    && validateDraft(activePoint.draftReading, state.params).status === 'valid'

  return (
    <div className="te-app te-e2-app" data-e2="e2-app">
      <header className="te-header">
        <div>
          <p className="te-eyebrow">中学科学互动实验室 · 读数记录</p>
          <h1>读数记录与重测</h1>
          <p className="te-sub">
            继续使用虚拟刻度尺测量；已确认读数与未确认草稿分开保存，按测量先后顺序整理数据。
          </p>
        </div>
        <span className="te-chip" data-e2="e2-badge">已确认读数按原文保存 · 草稿需确认</span>
      </header>

      <E1App bridge={bridge} />
      <MeasurementRecordPanel controller={controller} />

      {pendingNavigation !== null && activePoint && (
        <div className="te-e2-modal" role="dialog" aria-modal="true" data-e2="leave-dialog">
          <div className="te-e2-modal-card">
            <h2>当前存在未确认草稿</h2>
            <p>
              p{activePoint.index} 的草稿「{activePoint.draftReading}」尚未确认，
              切换到 p{pendingNavigation} 前请选择处理方式。
            </p>
            <p className="te-hint" data-e2="leave-confirmed">
              已确认读数始终安全：
              {activePoint.confirmedReading
                ? ` p${activePoint.index} = ${activePoint.confirmedReading.rawReading} cm（第 ${activePoint.confirmedReading.revision} 次确认）继续有效。`
                : ` p${activePoint.index} 尚无已确认读数。`}
            </p>
            <div className="te-e2-modal-actions">
              <button
                type="button"
                className="te-btn te-btn-primary"
                disabled={!pendingDraftValid}
                onClick={() => onResolveLeave('confirm')}
                data-e2="leave-confirm"
              >
                先确认草稿并切换
              </button>
              <button
                type="button"
                className="te-btn"
                onClick={() => onResolveLeave('discard')}
                data-e2="leave-discard"
              >
                放弃草稿并切换
              </button>
              <button
                type="button"
                className="te-btn"
                onClick={() => onResolveLeave('stay')}
                data-e2="leave-stay"
              >
                留在当前点
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
