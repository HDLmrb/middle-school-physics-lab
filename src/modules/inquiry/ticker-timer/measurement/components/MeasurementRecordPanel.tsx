/**
 * 阶段 E2 —— 独立学生测量记录展示区
 *
 * 分别展示未测量、已确认读数、正在编辑草稿、草稿格式错误、草稿数值无效、
 * 待确认新读数与已重新测量记录；仅展示状态与可用门禁，不展示物理成果表。
 */

import type { MeasurementController } from '../data/useMeasurementData'
import { isRemeasuring, type PointMeasurementState } from '../data/records'

function statusBadge(point: PointMeasurementState, active: boolean): { label: string; tone: string } {
  if (point.draftStatus === 'format-error') return { label: '草稿格式错误', tone: 'error' }
  if (point.draftStatus === 'invalid-value') return { label: '草稿数值无效', tone: 'error' }
  if (isRemeasuring(point)) return { label: '待确认的新读数', tone: 'pending' }
  if (point.draftStatus === 'valid') return { label: '正在编辑的草稿', tone: 'pending' }
  if (point.confirmedReading) {
    return point.confirmedReading.revision > 1
      ? { label: '已重新测量的记录', tone: 'done' }
      : { label: '已确认读数', tone: 'done' }
  }
  return { label: active ? '未测量（当前点）' : '未测量', tone: 'idle' }
}

interface Props {
  controller: MeasurementController
}

export function MeasurementRecordPanel({ controller }: Props) {
  const { state, derived, onRemeasure, onCancelDraft } = controller
  const confirmedCount = state.points.filter(p => p.confirmedReading !== null).length
  const active = state.activeIndex

  return (
    <section className="te-card te-e2-panel" aria-label="学生测量数据管理" data-e2="record-panel">
      <div className="te-sec-head">
        <strong>读数记录与测量进度</strong>
        <span className="te-hint">已确认读数与编辑草稿分离保存</span>
      </div>

      <div className="te-e2-summary" data-e2="summary">
        <span className="te-chip">已确认 {confirmedCount}/10</span>
        <span className="te-chip" data-e2="prefix-length">已形成连续读数 {derived.prefixLength}/10</span>
        <span className="te-chip" data-e2="derived-revision">数据版本 {derived.derivedRevision}</span>
        <span className="te-chip" data-e2="complete-ready">
          {derived.completeReady ? '本阶段分析所需读数已齐备' : '本阶段分析所需读数尚未齐备'}
        </span>
      </div>

      <p className="te-hint" data-e2="baseline-info">
        p₀ 为零点基准（原始打点序号 {derived.originBaseline.dotIndex}，t = {derived.originBaseline.t.toFixed(2)} s），
        不计入 10 个待测点；纸带距离与小车位移的对应关系按实验条件确定
        （{derived.mappingMu === null ? '方向未确定' : derived.mappingMu === 1 ? '同向' : '反向'}）。
      </p>

      <div className="te-e2-status" data-e2="gate-status">
        <strong>渐进计算可用性</strong>
        <p>{derived.reason ?? '全部读数已齐备，可查看完整分析结果。'}</p>
        <p className="te-hint" data-e2="call-log">
          数据整理进度：
          {derived.callLog.length === 0
            ? '当前读数尚不足以计算分析结果'
            : `已按测量先后顺序完成 ${derived.callLog.length} 步数据整理。`}
        </p>
      </div>

      <div className="te-e2-list" data-e2="record-list">
        {state.points.map(point => {
          const badge = statusBadge(point, active === point.index)
          const hasDraft = point.draftReading !== ''
          return (
            <div
              key={point.index}
              className={`te-e2-row te-e2-${badge.tone} ${active === point.index ? 'te-e2-row-active' : ''}`}
              data-e2="record-row"
              data-count-index={point.index}
            >
              <div className="te-e2-row-head">
                <strong>p{point.index}</strong>
                <span className="te-e2-badge">{badge.label}</span>
                <button
                  type="button"
                  className="te-btn te-e2-btn"
                  onClick={() => onRemeasure(point.index)}
                  data-e2="remeasure"
                  data-count-index={point.index}
                >
                  {point.confirmedReading ? '重新测量' : '测量此点'}
                </button>
                {active === point.index && hasDraft && (
                  <button
                    type="button"
                    className="te-btn te-e2-btn"
                    onClick={onCancelDraft}
                    data-e2="cancel-draft"
                  >
                    取消草稿
                  </button>
                )}
              </div>
              <div className="te-e2-row-body">
                <span data-e2="confirmed">
                  {point.confirmedReading
                    ? `已确认：${point.confirmedReading.rawReading} cm（第 ${point.confirmedReading.revision} 次确认，重测期间仍有效）`
                    : '已确认：无'}
                </span>
                <span data-e2="draft">
                  {hasDraft
                    ? `草稿（未确认）：${point.draftReading}${point.draftMessage ? ` · ${point.draftMessage}` : ''}`
                    : '草稿：空'}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <p className="te-hint">
        即使读数看起来异常，只要格式和数值合法也会按原文保留，不会自动删除或替你改正，
        也不会用理论读数代替你的测量。本阶段仅展示读数状态，不展示位移/速度成果表与 v-t 图。
      </p>
    </section>
  )
}
