/**
 * 阶段 E3 —— 唯一状态入口
 *
 * 只调用一次 useMeasurementData()，把同一个 MeasurementController 传给
 * E2MeasurementView 与 E3ResultView；E3 内部子组件不得再调用该 Hook。
 * 理论数据单独调用 analyze({ params }) 获得，只读、不写入学生数据链。
 */

import { useCallback, useMemo, useState } from 'react'
import { analyze } from '../../analysis'
import { E1_PARAMS } from '../geometry'
import type { FocusRange } from '../data/fitSelection'
import { useMeasurementData } from '../data/useMeasurementData'
import { E2MeasurementView } from './E2MeasurementView'
import { E3ResultView } from './E3ResultView'
import '../analysis.css'

export default function E3Controller() {
  const controller = useMeasurementData()
  const theoryBundle = useMemo(() => analyze({ params: E1_PARAMS }), [])
  const [excludedIndices, setExcludedIndices] = useState<number[]>([])
  const [focusRange, setFocusRange] = useState<FocusRange | null>(null)
  const [focusError, setFocusError] = useState<string | null>(null)

  const onToggleExclude = useCallback((index: number) => {
    setExcludedIndices(prev =>
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index],
    )
  }, [])
  const onResetExcluded = useCallback(() => setExcludedIndices([]), [])
  const onApplyFocus = useCallback((range: FocusRange | null, error: string | null) => {
    if (error || !range) {
      setFocusError(error)
      return
    }
    setFocusRange(range)
    setFocusError(null)
  }, [])
  const onResetFocus = useCallback(() => {
    setFocusRange(null)
    setFocusError(null)
  }, [])

  return (
    <div className="te-app te-e3-app" data-e3="e3-app">
      <header className="te-header">
        <div>
          <p className="te-eyebrow">中学科学互动实验室 · 数据分析</p>
          <h1>实验数据分析与图像展示</h1>
          <p className="te-sub">
            与读数记录使用同一份测量数据；逐步展示位移、平均速度、中间时刻速度估算、v-t 图与最小二乘拟合。
          </p>
        </div>
        <span className="te-chip" data-e3="e3-badge">理论参考与实测结果分开显示</span>
      </header>

      <E2MeasurementView controller={controller} />
      <E3ResultView
        controller={controller}
        theoryBundle={theoryBundle}
        excludedIndices={excludedIndices}
        onToggleExclude={onToggleExclude}
        onResetExcluded={onResetExcluded}
        focusRange={focusRange}
        onApplyFocus={onApplyFocus}
        onResetFocus={onResetFocus}
        focusError={focusError}
      />
    </div>
  )
}
