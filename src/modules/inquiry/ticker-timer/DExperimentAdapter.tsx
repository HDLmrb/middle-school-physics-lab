/**
 * 阶段 F1 —— 阶段 D 适配层
 *
 * 不嵌入阶段 D 原 App.tsx，而是复用其已冻结的 state.ts / apparatus.ts / view.ts
 * 与 6 个视图组件组装实验流程。工作区六阶段教学状态与 D 内部 reducer phase
 * 严格分层：适配层只按 D 原有门禁映射可显示的子视图，不放宽任何顺序约束。
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer } from 'react'
import { IDEAL_BOUNDARY_NOTICE } from './apparatus'
import { generateDotTimes } from './sampling'
import {
  initialExperimentState,
  missingOperationPrerequisites,
  reduceExperiment,
  type ApparatusId,
  type AssemblyStepId,
  type ExperimentPhase,
  type ExperimentState,
  type OperationStepId,
  type PowerType,
  type PreflightKey,
  type TimerDevice,
} from './state'
import { buildStageVisual } from './view'
import { ApparatusPanel } from './components/ApparatusPanel'
import { ApparatusStage } from './components/ApparatusStage'
import { AssemblyPanel } from './components/AssemblyPanel'
import { PowerPanel } from './components/PowerPanel'
import { OperationPanel } from './components/OperationPanel'
import { TapeResult } from './components/TapeResult'
import { E1_PARAMS } from './measurement/geometry'

export type WorkspaceStage = 1 | 2 | 3 | 4 | 5 | 6
export type AdapterView = 'apparatus' | 'assembly' | 'power' | 'operation' | 'result' | null

export interface DExperimentSnapshot {
  finished: boolean
  device: TimerDevice | null
  powerType: PowerType | null
  completedOperations: readonly OperationStepId[]
  phase: ExperimentPhase
}

interface Props {
  stage: WorkspaceStage
  onSnapshot: (snapshot: DExperimentSnapshot) => void
  onEnterMeasurement: () => void
}

const STAGE_THREE_TABS: readonly { id: ExperimentPhase; label: string }[] = [
  { id: 'power', label: '电源与准备' },
  { id: 'operation', label: '实验操作' },
  { id: 'result', label: '纸带结果' },
]

// oxlint-disable-next-line react/only-export-components
export function buildSnapshot(state: ExperimentState): DExperimentSnapshot {
  return {
    finished: state.finished,
    device: state.device,
    powerType: state.powerType,
    completedOperations: state.completedOperations,
    phase: state.phase,
  }
}

/** 第三阶段在 D 门禁下的合法起点：不跳过装配、设备、电源与实验前检查 */
// oxlint-disable-next-line react/only-export-components
export function defaultStageThreePhase(state: ExperimentState): ExperimentPhase {
  if (state.finished) return 'result'
  if (missingOperationPrerequisites(state).length === 0) return 'operation'
  return 'power'
}

/**
 * 纯映射：教学阶段 → D 子视图。
 * 教学阶段一、二仅决定展示内容；教学阶段三的合法子视图完全由 D 状态与门禁决定。
 */
// oxlint-disable-next-line react/only-export-components
export function resolveAdapterView(stage: WorkspaceStage, state: ExperimentState): AdapterView {
  if (stage === 1) return 'apparatus'
  if (stage === 2) return 'assembly'
  if (stage !== 3) return null

  const current = state.phase
  if (current === 'power') return 'power'
  if (current === 'operation' && missingOperationPrerequisites(state).length === 0) {
    return 'operation'
  }
  if (current === 'result' && state.finished) return 'result'
  return defaultStageThreePhase(state)
}

export function DExperimentAdapter({ stage, onSnapshot, onEnterMeasurement }: Props) {
  const [state, rawDispatch] = useReducer(
    (s: ExperimentState, a: Parameters<typeof reduceExperiment>[1]) =>
      reduceExperiment(s, a, E1_PARAMS.duration),
    undefined,
    initialExperimentState,
  )
  const dispatch = useCallback(
    (action: Parameters<typeof reduceExperiment>[1]) => rawDispatch(action),
    [],
  )

  const view = resolveAdapterView(stage, state)
  const normalizedPhase = view === 'power' || view === 'operation' || view === 'result'
    ? view
    : null

  // 工作区进入第三阶段时同步 D 内部 phase；SET_PHASE 仍由 reduceExperiment 校验门禁
  useEffect(() => {
    if (stage === 3 && normalizedPhase !== null && state.phase !== normalizedPhase) {
      dispatch({ type: 'SET_PHASE', phase: normalizedPhase })
    }
  }, [stage, normalizedPhase, state.phase, dispatch])

  const { finished, device, powerType, phase, completedOperations } = state
  // 同步上报，保证 D 完成与工作区门禁在同一次提交后一致
  useLayoutEffect(() => {
    onSnapshot({ finished, device, powerType, phase, completedOperations })
  }, [finished, device, powerType, phase, completedOperations, onSnapshot])

  const onSetSimTime = useCallback(
    (time: number) => dispatch({ type: 'SET_SIM_TIME', time }),
    [dispatch],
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

  const visual = useMemo(
    () => buildStageVisual(E1_PARAMS, state.simTime),
    [state.simTime],
  )
  const dotCount = useMemo(
    () => generateDotTimes(E1_PARAMS).filter(d => d.t <= state.simTime + 1e-9).length,
    [state.simTime],
  )

  const showAll = view === 'apparatus' || view === 'result'

  return (
    <div className="tlw-d-adapter" data-tlw-d="adapter">
      <p className="tt-boundary">{IDEAL_BOUNDARY_NOTICE}</p>

      <section className="tt-card tt-stage-card" aria-label="实验装置展示">
        <h2 className="tt-card-title">标准实验装置</h2>
        <ApparatusStage
          visual={visual}
          showAll={showAll}
          completedAssembly={state.completedAssembly}
          device={state.device}
          powerType={state.powerType}
          selectedApparatus={state.selectedApparatus}
          onSelectApparatus={onSelectApparatus}
          timerRunning={state.completedOperations.includes('start-timer')}
          released={state.completedOperations.includes('release-car')}
        />
      </section>

      <div className="tlw-d-content">
        {view === 'apparatus' && (
          <ApparatusPanel selected={state.selectedApparatus} onSelect={onSelectApparatus} />
        )}

        {view === 'assembly' && (
          <AssemblyPanel state={state} onAssemble={onAssemble} />
        )}

        {view !== null && view !== 'apparatus' && view !== 'assembly' && (
          <>
            <nav className="tlw-d-subnav" aria-label="实验步骤切换">
              {STAGE_THREE_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className={`tlw-d-subtab ${state.phase === tab.id ? 'tlw-d-subtab-active' : ''}`}
                  aria-current={state.phase === tab.id ? 'step' : undefined}
                  onClick={() => onSetPhase(tab.id)}
                  data-tlw-d-subtab={tab.id}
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

            {view === 'power' && (
              <PowerPanel
                state={state}
                onSelectDevice={onSelectDevice}
                onSelectPower={onSelectPower}
                onSetPreflight={onSetPreflight}
              />
            )}
            {view === 'operation' && (
              <OperationPanel
                state={state}
                duration={E1_PARAMS.duration}
                dotCount={dotCount}
                onOperate={onOperate}
                onSetSimTime={onSetSimTime}
              />
            )}
            {view === 'result' && (
              <TapeResult
                params={E1_PARAMS}
                state={state}
                onEnterMeasurement={onEnterMeasurement}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
