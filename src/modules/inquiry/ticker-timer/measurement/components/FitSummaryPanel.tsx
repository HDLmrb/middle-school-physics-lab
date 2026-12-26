/**
 * 阶段 E3 —— 最小二乘拟合摘要与手动排除面板
 *
 * 仅消费阶段 C leastSquaresFit 结果（默认不传 threshold）。
 * 手动排除按计数点 index 保留，只影响拟合输入，不删除学生读数、表格行或图像点。
 */

import type { EstimatedVelocityPoint } from '../../types'
import type { FitSelectionResult } from '../data/fitSelection'

interface Props {
  estimates: readonly EstimatedVelocityPoint[]
  selection: FitSelectionResult
  excludedIndices: readonly number[]
  onToggleExclude: (index: number) => void
  onResetExcluded: () => void
  selectedIndex: number | null
  onSelectIndex: (index: number) => void
}

export function FitSummaryPanel({
  estimates,
  selection,
  excludedIndices,
  onToggleExclude,
  onResetExcluded,
  selectedIndex,
  onSelectIndex,
}: Props) {
  const { fit, residualsByIndex, status, ignoredExcludedIndices } = selection
  const excludedSet = new Set(excludedIndices)

  const warning = status === 'no-estimates'
    ? '尚无有效中间时刻速度估算点，暂不拟合。'
    : status === 'insufficient-after-exclude'
      ? '排除后有效拟合点少于 2 个，已禁用拟合；请恢复部分数据点或继续测量。'
      : status === 'two-points'
        ? '仅有 2 个数据点，拟合结果仅供参考。'
        : null

  return (
    <section className="te-card te-e3-fit-card" aria-label="最小二乘拟合与加速度">
      <div className="te-sec-head">
        <strong>最小二乘拟合与加速度</strong>
        <span className="te-hint">v_fit(t) = v_(0,fit) + a_fit·t</span>
      </div>

      <div className="te-e3-fit-metrics">
        <div className="te-e3-metric">
          <span>拟合加速度 a_fit</span>
          <strong data-e3="fit-a">{fit ? `${fit.aFit.toFixed(4)} m/s²` : '—（不拟合）'}</strong>
          <small>学生估算速度—时间拟合斜率</small>
        </div>
        <div className="te-e3-metric">
          <span>拟合截距 v_(0,fit)</span>
          <strong data-e3="fit-v0">{fit ? `${fit.v0Fit.toFixed(4)} m/s` : '—（不拟合）'}</strong>
          <small>外推至 t = 0 的速度估计，非直接测量值</small>
        </div>
        <div className="te-e3-metric">
          <span>参与拟合点数</span>
          <strong data-e3="fit-count">{fit ? fit.pointCount : 0}</strong>
          <small>默认使用全部有效估算点</small>
        </div>
      </div>

      {warning && <p className="te-e3-warning" data-e3="fit-warning">{warning}</p>}
      {ignoredExcludedIndices.length > 0 && (
        <p className="te-hint" data-e3="ignored-excluded">
          已忽略不存在的排除序号：p{ignoredExcludedIndices.join('、p')}。
        </p>
      )}

      <div className="te-sec-head te-e3-fit-subhead">
        <strong>学生主动选择参与拟合的数据点</strong>
        <button
          type="button"
          className="te-btn te-e3-btn"
          onClick={onResetExcluded}
          disabled={excludedIndices.length === 0}
          data-e3="fit-reset"
        >
          恢复全选
        </button>
      </div>
      <p className="te-hint">
        手动排除只影响拟合输入；图像仍显示全部学生估算点，表格原始读数与派生数据均保留。
        系统不会自动剔除数据点，是否排除由你决定。
      </p>

      {estimates.length === 0 ? (
        <p className="te-hint" data-e3="fit-points">连续前缀 p0–p2 完成后可产生首个中间时刻速度估算点。</p>
      ) : (
        <div className="te-e3-fit-list" data-e3="fit-points">
          {estimates.map(e => {
            const excluded = excludedSet.has(e.index)
            const selected = selectedIndex === e.index
            const residual = residualsByIndex[e.index]
            return (
              <div
                key={e.index}
                className={`te-e3-fit-row ${excluded ? 'te-e3-fit-row-excluded' : ''} ${selected ? 'te-e3-row-selected' : ''}`}
                data-e3="fit-row"
                data-count-index={e.index}
                data-excluded={excluded ? 'true' : 'false'}
                onClick={() => onSelectIndex(e.index)}
              >
                <button
                  type="button"
                  className="te-btn te-e3-btn te-e3-fit-toggle"
                  onClick={evt => { evt.stopPropagation(); onToggleExclude(e.index) }}
                  data-e3="fit-toggle"
                  data-count-index={e.index}
                  aria-pressed={!excluded}
                >
                  {excluded ? '已排除（点击纳入）' : '参与拟合（点击排除）'}
                </button>
                <span>
                  p{e.index} · t = {e.t.toFixed(2)} s · v_est = {e.vEst.toFixed(4)} m/s
                </span>
                <span data-e3="residual" data-count-index={e.index}>
                  残差 r = {residual === undefined ? '—（未参与拟合）' : `${residual.toFixed(4)} m/s`}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
