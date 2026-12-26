/**
 * 阶段 E3 —— 实验数据分析表
 *
 * 分组标明数据来源：阶段 C 时间轴｜E2 学生确认原文｜阶段 C 基于学生读数计算。
 * 未测行与稀疏行不填理论值；原文字符串原样展示，不补零、不改小数位。
 */

import type { ResultTableRow } from '../data/fitSelection'

function fmt(value: number | null, digits = 2, placeholder = '—'): string {
  return value === null ? placeholder : value.toFixed(digits)
}

interface Props {
  rows: readonly ResultTableRow[]
  deltaTCount: number
  selectedIndex: number | null
  onSelectIndex: (index: number) => void
  prefixLength: number
  derivedRevision: number
  reason: string | null
  sparseIndices: readonly number[]
  completeReady: boolean
}

export function DataResultTable({
  rows,
  deltaTCount,
  selectedIndex,
  onSelectIndex,
  prefixLength,
  derivedRevision,
  reason,
  sparseIndices,
  completeReady,
}: Props) {
  return (
    <section className="te-card te-e3-table-card" aria-label="实验数据分析表">
      <div className="te-sec-head">
        <strong>学生实验数据分析表</strong>
        <span className="te-hint" data-e3="derived-revision">数据版本 {derivedRevision}</span>
      </div>

      <div className="te-e3-status">
        <span className="te-chip" data-e3="prefix-length">已形成连续读数 {prefixLength}/10</span>
        <span className="te-chip">计数点时间间隔 Δt = {deltaTCount.toFixed(2)} s</span>
        <span className="te-chip" data-e3="complete-ready">
          {completeReady ? '分析所需读数已齐备' : '分析所需读数尚未齐备'}
        </span>
        <p>{reason ?? '全部读数已齐备，可查看完整分析结果。'}</p>
        {sparseIndices.length > 0 && (
          <p className="te-hint" data-e3="sparse-note">
            已保存但未纳入连续计算：p{sparseIndices.join('、p')}（仅显示原始读数，暂不纳入连续计算）。
          </p>
        )}
      </div>

      <div className="te-e3-table-scroll" data-e3="result-table">
        <table className="te-e3-table">
          <thead>
            <tr>
              <th colSpan={3} className="te-e3-group te-e3-group-time">时间基准</th>
              <th colSpan={2} className="te-e3-group te-e3-group-student">已确认读数（原文）</th>
              <th colSpan={4} className="te-e3-group te-e3-group-calc">由读数计算的结果</th>
              <th rowSpan={2} className="te-e3-group">联动</th>
            </tr>
            <tr>
              <th>计数点</th>
              <th>原始打点</th>
              <th>时刻 t / s</th>
              <th>原始读数 / cm</th>
              <th>数值 d / cm</th>
              <th>位置 x / m</th>
              <th>区间 Δx_j / m</th>
              <th>平均速度 v̄_j / (m/s)</th>
              <th>中间时刻速度 v_est,j / (m/s)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const selected = selectedIndex === row.index
              const note = row.origin ? 'p₀ 零点约定' : row.sparse ? '已保存 · 未纳入连续计算' : null
              return (
                <tr
                  key={row.index}
                  className={`te-e3-row ${selected ? 'te-e3-row-selected' : ''} ${row.sparse ? 'te-e3-row-sparse' : ''}`}
                  data-e3="table-row"
                  data-count-index={row.index}
                  data-selected={selected ? 'true' : 'false'}
                  onClick={() => onSelectIndex(row.index)}
                >
                  <td><strong>p{row.index}</strong>{note && <span className="te-e3-note">{note}</span>}</td>
                  <td>{row.dotIndex === null ? '—' : `原始打点序号 ${row.dotIndex}`}</td>
                  <td>{row.t.toFixed(2)}</td>
                  <td data-e3="raw-reading">
                    {row.rawReading === null ? '—（未测量）' : row.rawReading}
                  </td>
                  <td>{fmt(row.dCm, 2, '—')}</td>
                  <td>{fmt(row.xCar, 4, '—')}</td>
                  <td data-e3="delta-x">{fmt(row.deltaX, 4, '—')}</td>
                  <td data-e3="avg-velocity">{fmt(row.avgVelocity, 4, '—')}</td>
                  <td data-e3="v-est">{fmt(row.vEst, 4, '—')}</td>
                  <td>
                    <button
                      type="button"
                      className="te-btn te-e3-btn"
                      onClick={e => { e.stopPropagation(); onSelectIndex(row.index) }}
                      data-e3="row-focus"
                      data-count-index={row.index}
                    >
                      定位
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="te-hint">
        原文 <code>12.5</code> 与 <code>12.50</code> 分别保留、不自动补零。v̄<sub>j</sub> 属区间
        [p<sub>j−1</sub>, p<sub>j</sub>]，v_est,j 对应中间时刻 t<sub>j</sub>（需 p<sub>j−1</sub> 与 p<sub>j+1</sub>）。
        理论参考值不填入学生未测量行；理论对照见独立折叠区。
      </p>
    </section>
  )
}
