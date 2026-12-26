/**
 * 阶段 E3 —— v-t 图像
 *
 * 三层分离：理论模型曲线（虚线，纯理论数据）｜学生估算点（实心/空心）｜学生拟合直线（实线）。
 * 聚焦范围只改变可见纵轴 min/max，不修改学生数据、排除集合或拟合输入。
 */

import { useState } from 'react'
import type { EstimatedVelocityPoint, LinearFit, TheoryVelocityPoint } from '../../types'
import { fullRangeBounds, outsideFocusEstimates, type FocusRange } from '../data/fitSelection'

const W = 720
const H = 340
const LEFT = 58
const RIGHT = 24
const TOP = 28
const BOTTOM = 296
const PW = W - LEFT - RIGHT
const PH = BOTTOM - TOP

interface Props {
  theory: readonly TheoryVelocityPoint[]
  estimates: readonly EstimatedVelocityPoint[]
  fit: LinearFit | null
  excludedIndices: readonly number[]
  selectedIndex: number | null
  onSelectIndex: (index: number) => void
  focusRange: FocusRange | null
  onApplyFocus: (minText: string, maxText: string) => void
  onResetFocus: () => void
  focusError: string | null
}

export function VChartView({
  theory,
  estimates,
  fit,
  excludedIndices,
  selectedIndex,
  onSelectIndex,
  focusRange,
  onApplyFocus,
  onResetFocus,
  focusError,
}: Props) {
  const [minText, setMinText] = useState('0.15')
  const [maxText, setMaxText] = useState('0.45')

  const full = fullRangeBounds(theory, estimates)
  const range = focusRange ?? full
  const outside = outsideFocusEstimates(estimates, range)
  const excludedSet = new Set(excludedIndices)

  const tMax = Math.max(1, ...theory.map(p => p.t), ...estimates.map(p => p.t))
  const xOf = (t: number) => LEFT + (t / tMax) * PW
  const yOf = (v: number) => BOTTOM - ((v - range.min) / (range.max - range.min)) * PH
  const inView = (v: number) => v >= range.min && v <= range.max

  const theoryPoints = theory.map(p => `${xOf(p.t).toFixed(2)},${yOf(p.vTrue).toFixed(2)}`).join(' ')
  const fitTimes = estimates.map(e => e.t)
  const fitLine = fit && fitTimes.length >= 2
    ? {
        x1: xOf(Math.min(...fitTimes)),
        y1: yOf(fit.v0Fit + fit.aFit * Math.min(...fitTimes)),
        x2: xOf(Math.max(...fitTimes)),
        y2: yOf(fit.v0Fit + fit.aFit * Math.max(...fitTimes)),
      }
    : null

  const yTicks = Array.from({ length: 5 }, (_, i) => range.min + (i / 4) * (range.max - range.min))
  const xTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].filter(t => t <= tMax + 1e-9)

  return (
    <section className="te-card te-e3-chart-card" aria-label="v-t 图像">
      <div className="te-sec-head">
        <strong>学生测量速度—时间图像</strong>
        <span className="te-hint">v_est,j 对应中间时刻 t_j</span>
      </div>

      <div className="te-e3-legend">
        <span className="te-e3-lg-theory">虚线：理论模型曲线（模型值）</span>
        <span className="te-e3-lg-student">实心点：学生估算值（空心＝手动排除拟合，仍保留）</span>
        <span className="te-e3-lg-fit">实线：学生拟合直线</span>
      </div>

      <div className="te-e3-chart-scroll">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="te-e3-chart-svg"
          role="img"
          aria-label="v-t 图像：理论曲线、学生估算点与学生拟合直线"
          data-e3="chart-svg"
          data-focus-mode={focusRange ? 'focus' : 'full'}
          data-y-min={range.min}
          data-y-max={range.max}
        >
          {/* 网格与坐标轴 */}
          {yTicks.map((v, i) => (
            <g key={`y-${i}`}>
              <line x1={LEFT} y1={yOf(v)} x2={W - RIGHT} y2={yOf(v)} className="te-e3-grid" />
              <text x={LEFT - 8} y={yOf(v) + 4} textAnchor="end" className="te-e3-axis-text">
                {v.toFixed(2)}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <g key={`x-${i}`}>
              <line x1={xOf(t)} y1={TOP} x2={xOf(t)} y2={BOTTOM} className="te-e3-grid" />
              <text x={xOf(t)} y={BOTTOM + 18} textAnchor="middle" className="te-e3-axis-text">
                {t.toFixed(2)}
              </text>
            </g>
          ))}
          <line x1={LEFT} y1={BOTTOM} x2={W - RIGHT} y2={BOTTOM} className="te-e3-axis" />
          <line x1={LEFT} y1={TOP} x2={LEFT} y2={BOTTOM} className="te-e3-axis" />
          <text x={W / 2} y={H - 6} textAnchor="middle" className="te-e3-axis-title">时间 t / s</text>
          <text x={14} y={TOP + PH / 2} textAnchor="middle" transform={`rotate(-90 14 ${TOP + PH / 2})`} className="te-e3-axis-title">
            速度 v / (m/s)
          </text>

          {/* 理论曲线（虚线；始终显示，与学生层分离） */}
          <polyline
            points={theoryPoints}
            fill="none"
            className="te-e3-theory-line"
            data-e3="theory-curve"
          />

          {/* 学生拟合直线（实线） */}
          {fitLine && (
            <line
              x1={fitLine.x1}
              y1={fitLine.y1}
              x2={fitLine.x2}
              y2={fitLine.y2}
              className="te-e3-fit-line"
              data-e3="fit-line"
            />
          )}

          {/* 学生估算点：聚焦窗口外的点不直接画在绘图区，但在下方清单明确列出 */}
          {estimates.map(e => {
            if (!inView(e.vEst)) return null
            const excluded = excludedSet.has(e.index)
            const selected = selectedIndex === e.index
            return (
              <g
                key={`p-${e.index}`}
                className="te-e3-point"
                data-e3="chart-point"
                data-count-index={e.index}
                data-excluded={excluded ? 'true' : 'false'}
                data-selected={selected ? 'true' : 'false'}
                onClick={() => onSelectIndex(e.index)}
              >
                {selected && <circle cx={xOf(e.t)} cy={yOf(e.vEst)} r={11} className="te-e3-point-halo" />}
                <circle
                  cx={xOf(e.t)}
                  cy={yOf(e.vEst)}
                  r={6}
                  className={excluded ? 'te-e3-point-excluded' : 'te-e3-point-student'}
                />
                <title>{`p${e.index} · t=${e.t.toFixed(2)} s · v_est=${e.vEst.toFixed(4)} m/s${excluded ? '（未参与拟合，数据保留）' : ''}`}</title>
              </g>
            )
          })}

          {/* 窗口外方向提示 */}
          {outside.map(e => (
            <text
              key={`out-${e.index}`}
              x={xOf(e.t)}
              y={e.vEst > range.max ? TOP + 12 : BOTTOM - 6}
              textAnchor="middle"
              className="te-e3-outside-marker"
              data-e3="outside-marker"
              data-count-index={e.index}
            >
              {e.vEst > range.max ? '▲' : '▼'}p{e.index}
            </text>
          ))}
        </svg>
      </div>

      <div className="te-e3-focus-bar">
        <div className="te-e3-focus-inputs">
          <label>
            纵轴最小值
            <input
              type="number"
              step="0.01"
              value={minText}
              onChange={e => setMinText(e.target.value)}
              data-e3="focus-min"
            />
          </label>
          <label>
            纵轴最大值
            <input
              type="number"
              step="0.01"
              value={maxText}
              onChange={e => setMaxText(e.target.value)}
              data-e3="focus-max"
            />
          </label>
          <button
            type="button"
            className="te-btn te-e3-btn"
            onClick={() => onApplyFocus(minText, maxText)}
            data-e3="focus-apply"
          >
            应用聚焦范围
          </button>
          <button
            type="button"
            className="te-btn te-e3-btn"
            onClick={onResetFocus}
            disabled={focusRange === null}
            data-e3="focus-reset"
          >
            返回完整范围
          </button>
        </div>
        <p className="te-hint" data-e3="focus-status">
          当前：{focusRange ? '聚焦范围（只改可见纵轴）' : '完整范围（显示全部有效学生数据）'}；
          窗口外学生数据点：<strong data-e3="outside-count">{outside.length}</strong> 个
          {outside.length > 0 && '（仍保留在表格与拟合输入中，未删除、未排除）'}。
        </p>
        {outside.length > 0 && (
          <p className="te-hint" data-e3="outside-list">
            窗口外点：
            {outside.map(e => ` p${e.index} (${e.vEst.toFixed(3)} m/s)`).join('；')}
          </p>
        )}
        {focusError && <p className="te-e3-error" data-e3="focus-error">{focusError}</p>}
      </div>
    </section>
  )
}
