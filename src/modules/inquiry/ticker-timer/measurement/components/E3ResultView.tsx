/**
 * 阶段 E3 —— 成果展示区（纯受控）
 *
 * 不调用 useMeasurementData()，只消费 E3Controller 注入的唯一 MeasurementController
 * 与只读理论理论分析包 theoryBundle。
 */

import { useState } from 'react'
import type { AnalysisBundle } from '../../types'
import {
  buildResultRows,
  computeFitSelection,
  theoryMatchesAnalysis,
  validateFocusRange,
  type FocusRange,
} from '../data/fitSelection'
import type { MeasurementController } from '../data/useMeasurementData'
import { DataResultTable } from './DataResultTable'
import { FitSummaryPanel } from './FitSummaryPanel'
import { TheoryComparePanel } from './TheoryComparePanel'
import { VChartView } from './VChartView'

type SectionKey = 'table' | 'chart' | 'fit' | 'compare'

interface Props {
  controller: MeasurementController
  theoryBundle: AnalysisBundle
  excludedIndices: readonly number[]
  onToggleExclude: (index: number) => void
  onResetExcluded: () => void
  focusRange: FocusRange | null
  onApplyFocus: (range: FocusRange | null, error: string | null) => void
  onResetFocus: () => void
  focusError: string | null
}

export function E3ResultView({
  controller,
  theoryBundle,
  excludedIndices,
  onToggleExclude,
  onResetExcluded,
  focusRange,
  onApplyFocus,
  onResetFocus,
  focusError,
}: Props) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [mobileTab, setMobileTab] = useState<SectionKey>('table')
  const { state, derived } = controller

  const rows = buildResultRows(state, derived)
  const estimates = derived.estimates ?? []
  const selection = computeFitSelection(derived.estimates, excludedIndices)
  const theoryMatch = derived.completeReady
    ? theoryMatchesAnalysis(theoryBundle, derived.analysis)
    : null

  const handleApplyFocus = (minText: string, maxText: string) => {
    const result = validateFocusRange(minText, maxText)
    onApplyFocus(result.range, result.message)
  }

  const tabs: { key: SectionKey; label: string }[] = [
    { key: 'table', label: '数据表' },
    { key: 'chart', label: 'v-t 图' },
    { key: 'fit', label: '拟合' },
    { key: 'compare', label: '理论对照' },
  ]

  return (
    <div className="te-e3-results" data-e3="e3-results">
      <div className="te-e3-topbar">
        <span className="te-chip" data-e3="theory-match">
          {theoryMatch === null
            ? '理论数据：纯理论参考（读数齐备时核对一致性）'
            : theoryMatch
              ? '理论数据核对：与完整分析一致'
              : '理论数据核对：不一致（请检查）'}
        </span>
        <span className="te-chip" data-e3="confirmed-count">
          已确认 {state.points.filter(p => p.confirmedReading !== null).length}/10
        </span>
        {selectedIndex !== null && (
          <span className="te-chip" data-e3="selected-index">当前联动：p{selectedIndex}</span>
        )}
      </div>

      <nav className="te-e3-mobile-tabs" aria-label="分析分区切换">
        {tabs.map(t => (
          <button
            key={t.key}
            type="button"
            className={`te-btn te-e3-tab ${mobileTab === t.key ? 'te-e3-tab-active' : ''}`}
            onClick={() => setMobileTab(t.key)}
            data-e3="mobile-tab"
            data-section={t.key}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className={`te-e3-section ${mobileTab === 'table' ? 'te-e3-section-active' : ''}`} data-e3-section="table">
        <DataResultTable
          rows={rows}
          deltaTCount={derived.analysis?.deltaTCount ?? theoryBundle.deltaTCount}
          selectedIndex={selectedIndex}
          onSelectIndex={setSelectedIndex}
          prefixLength={derived.prefixLength}
          derivedRevision={derived.derivedRevision}
          reason={derived.reason}
          sparseIndices={derived.sparseIndices}
          completeReady={derived.completeReady}
        />
      </div>

      <div className={`te-e3-section ${mobileTab === 'chart' ? 'te-e3-section-active' : ''}`} data-e3-section="chart">
        <VChartView
          theory={theoryBundle.vChart.theory}
          estimates={estimates}
          fit={selection.fit}
          excludedIndices={excludedIndices}
          selectedIndex={selectedIndex}
          onSelectIndex={setSelectedIndex}
          focusRange={focusRange}
          onApplyFocus={handleApplyFocus}
          onResetFocus={onResetFocus}
          focusError={focusError}
        />
      </div>

      <div className={`te-e3-section ${mobileTab === 'fit' ? 'te-e3-section-active' : ''}`} data-e3-section="fit">
        <FitSummaryPanel
          estimates={estimates}
          selection={selection}
          excludedIndices={excludedIndices}
          onToggleExclude={onToggleExclude}
          onResetExcluded={onResetExcluded}
          selectedIndex={selectedIndex}
          onSelectIndex={setSelectedIndex}
        />
      </div>

      <div className={`te-e3-section ${mobileTab === 'compare' ? 'te-e3-section-active' : ''}`} data-e3-section="compare">
        <TheoryComparePanel theoryBundle={theoryBundle} rows={rows} fit={selection.fit} />
      </div>
    </div>
  )
}
