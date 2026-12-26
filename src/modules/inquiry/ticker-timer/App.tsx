/**
 * 打点计时器虚拟实验模块 —— 阶段 D 入口（实验流程交互）
 *
 * 仅实现 D1–D5 操作流程；不含纸带测量、数据分析、知识地图与平台注册。
 * 物理数据全部来自阶段 C 计算核心：页面层不写物理公式、不指定 μ、不改物理参数。
 */

import { useCallback, useMemo, useReducer } from 'react'
import { APPARATUS_BY_ID, IDEAL_BOUNDARY_NOTICE } from './apparatus'
import { deriveMapping } from './physics'
import { generateDotTimes } from './sampling'
import {
  initialExperimentState,
  reduceExperiment,
  type ApparatusId,
  type AssemblyStepId,
  type ExperimentAction,
  type ExperimentPhase,
  type OperationStepId,
  type PowerType,
  type PreflightKey,
  type TimerDevice,
} from './state'
import { buildStageVisual } from './view'
import { ApparatusPanel } from './components/ApparatusPanel'
import { ApparatusStage } from './components/ApparatusStage'
import { AssemblyPanel } from './components/AssemblyPanel'
import { OperationPanel } from './components/OperationPanel'
import { PowerPanel } from './components/PowerPanel'
import { TapeResult } from './components/TapeResult'

/** S1 标准单向牵引理想模型参数（远离计时器为正，μ 由 deriveMapping 推导） */
const PARAMS = {
  frequencyHz: 50,
  countIntervalPeriods: 5,
  x0: 0,
  v0: 0.20,
  a: 0.20,
  duration: 1.00,
  timerPosX: -0.20,
  carStartX: 0,
  positiveDirection: 'away-from-timer',
  oneWay: true,
} as const

const PHASE_TABS: readonly { id: ExperimentPhase; label: string }[] = [
  { id: 'apparatus', label: '认识器材' },
  { id: 'assembly', label: '装置搭建' },
  { id: 'power', label: '电源与准备' },
  { id: 'operation', label: '实验操作' },
  { id: 'result', label: '实验结果' },
]

export default function App() {
  const params = useMemo(() => ({ ...PARAMS }), [])
  const [state, rawDispatch] = useReducer(
    (s: ReturnType<typeof initialExperimentState>, a: ExperimentAction) =>
      reduceExperiment(s, a, params.duration),
    undefined,
    initialExperimentState,
  )
  const dispatch = useCallback((action: ExperimentAction) => rawDispatch(action), [])
  const onSetSimTime = useCallback(
    (time: number) => dispatch({ type: 'SET_SIM_TIME', time }),
    [dispatch],
  )

  // μ 仅由阶段 C 依据完整物理条件推导，页面层不自行计算或指定
  const mapping = useMemo(() => deriveMapping(params), [params])
  const visual = useMemo(
    () => buildStageVisual(params, state.simTime),
    [params, state.simTime],
  )
  const dotCount = useMemo(
    () => generateDotTimes(params).filter(d => d.t <= state.simTime + 1e-9).length,
    [params, state.simTime],
  )

  const onSelectApparatus = useCallback(
    (id: ApparatusId) => dispatch({ type: 'SELECT_APPARATUS', id }),
    [dispatch],
  )
  const onAssemble = useCallback(
    (step: AssemblyStepId) => dispatch({ type: 'ASSEMBLE', step }),
    [dispatch],
  )
  const onSelectDevice = useCallback(
    (device: TimerDevice) => dispatch({ type: 'SELECT_DEVICE', device }),
    [dispatch],
  )
  const onSelectPower = useCallback(
    (powerType: PowerType) => dispatch({ type: 'SELECT_POWER', powerType }),
    [dispatch],
  )
  const onSetPreflight = useCallback(
    (key: PreflightKey, value: boolean) => dispatch({ type: 'SET_PREFLIGHT', key, value }),
    [dispatch],
  )
  const onOperate = useCallback(
    (step: OperationStepId) => dispatch({ type: 'OPERATE', step }),
    [dispatch],
  )
  const onSetPhase = useCallback(
    (phase: ExperimentPhase) => dispatch({ type: 'SET_PHASE', phase }),
    [dispatch],
  )

  const selectedInfo = state.selectedApparatus ? APPARATUS_BY_ID[state.selectedApparatus] : null

  return (
    <div className="tt-app">
      <header className="tt-header">
        <div>
          <p className="tt-eyebrow">中学科学互动实验室 · 打点计时器实验</p>
          <h1>打点计时器虚拟实验 · 实验操作流程</h1>
          <p className="tt-sub">
            认识器材 → 搭建装置 → 检查电源 → 按顺序实验 → 获取理想纸带。
            纸带距离与小车位移的对应关系按实验条件确定（{mapping.mu === null ? '方向未确定' : mapping.mu === 1 ? '同向' : '反向'}）。
          </p>
        </div>
        <button type="button" className="tt-btn tt-btn-ghost" onClick={() => dispatch({ type: 'RESET' })}>
          重置实验
        </button>
      </header>

      <p className="tt-boundary">{IDEAL_BOUNDARY_NOTICE}</p>

      <nav className="tt-tabs" aria-label="阶段导航">
        {PHASE_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`tt-tab ${state.phase === tab.id ? 'tt-tab-active' : ''}`}
            aria-current={state.phase === tab.id ? 'step' : undefined}
            onClick={() => onSetPhase(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {state.error && state.phase !== 'operation' && (
        <div className="tt-error" role="alert">
          <strong>操作提示：</strong>{state.error.message}
        </div>
      )}

      <section className="tt-card tt-stage-card" aria-label="实验装置展示">
        <h2 className="tt-card-title">标准实验装置</h2>
        <ApparatusStage
          visual={visual}
          showAll={state.phase === 'apparatus' || state.phase === 'result'}
          completedAssembly={state.completedAssembly}
          device={state.device}
          powerType={state.powerType}
          selectedApparatus={state.selectedApparatus}
          onSelectApparatus={onSelectApparatus}
          timerRunning={state.completedOperations.includes('start-timer')}
          released={state.completedOperations.includes('release-car')}
        />
        {selectedInfo && <p className="tt-hint">当前选中：<strong>{selectedInfo.name}</strong> — {selectedInfo.purpose}</p>}
      </section>

      <main className="tt-content">
        {state.phase === 'apparatus' && (
          <ApparatusPanel selected={state.selectedApparatus} onSelect={onSelectApparatus} />
        )}
        {state.phase === 'assembly' && (
          <AssemblyPanel state={state} onAssemble={onAssemble} />
        )}
        {state.phase === 'power' && (
          <PowerPanel
            state={state}
            onSelectDevice={onSelectDevice}
            onSelectPower={onSelectPower}
            onSetPreflight={onSetPreflight}
          />
        )}
        {state.phase === 'operation' && (
          <OperationPanel
            state={state}
            duration={params.duration}
            dotCount={dotCount}
            onOperate={onOperate}
            onSetSimTime={onSetSimTime}
          />
        )}
        {state.phase === 'result' && <TapeResult params={params} state={state} />}
      </main>
    </div>
  )
}
