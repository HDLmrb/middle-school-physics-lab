/** 阶段 D4 —— 实验操作流程核心交互 */

import { useEffect, useRef } from 'react'
import { IDEAL_BOUNDARY_NOTICE } from '../apparatus'
import { OPERATION_STEPS, type ExperimentState, type OperationStepId } from '../state'

interface Props {
  state: ExperimentState
  duration: number
  dotCount: number
  onOperate: (step: OperationStepId) => void
  onSetSimTime: (time: number) => void
}

export function OperationPanel({ state, duration, dotCount, onOperate, onSetSimTime }: Props) {
  const running =
    state.completedOperations.includes('release-car') &&
    !state.completedOperations.includes('finish')

  // 单一 rAF 时钟：只推进 UI 时间游标，不参与任何物理公式计算。
  // 真实经过时间决定 simTime；点迹时刻由阶段 C 的 generateDotTimes（T_dot = 1/f）决定，与帧率无关。
  const simTimeRef = useRef(state.simTime)
  useEffect(() => {
    simTimeRef.current = state.simTime
  }, [state.simTime])

  useEffect(() => {
    if (!running) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.min(duration, simTimeRef.current + (now - last) / 1000)
      last = now
      onSetSimTime(elapsed)
      if (elapsed < duration) {
        raf = requestAnimationFrame(tick)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running, duration, onSetSimTime])

  const nextIndex = state.completedOperations.length

  return (
    <div className="tt-card">
      <h2 className="tt-card-title">实验操作流程（必须按顺序执行）</h2>
      <p className="tt-hint">
        先启动打点计时器，待打点稳定后再释放小车；请按顺序操作，若顺序不对，页面会提示具体原因。
      </p>
      <ol className="tt-step-list">
        {OPERATION_STEPS.map((step, index) => {
          const done = state.completedOperations.includes(step.id)
          const isNext = index === nextIndex && !state.finished
          return (
            <li
              key={step.id}
              className={`tt-step ${done ? 'tt-step-done' : ''} ${isNext ? 'tt-step-next' : ''}`}
            >
              <div className="tt-step-text">
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
              <button
                type="button"
                className="tt-btn"
                disabled={done}
                aria-label={`${done ? '已完成' : '执行'}：${step.title}`}
                onClick={() => onOperate(step.id)}
              >
                {done ? '已完成' : '执行本步'}
              </button>
            </li>
          )
        })}
      </ol>

      <div className="tt-status-bar" aria-live="polite">
        <span>仿真时刻：<strong>{state.simTime.toFixed(2)} s</strong> / {duration.toFixed(2)} s</span>
        <span>已生成点迹：<strong>{dotCount}</strong></span>
        <span>
          计时器：<strong>
            {state.completedOperations.includes('start-timer') ? '已启动' : '未启动'}
          </strong>
        </span>
        <span>
          小车：<strong>
            {state.completedOperations.includes('release-car') ? '已释放' : '未释放'}
          </strong>
        </span>
      </div>

      {state.error && (
        <div className="tt-error" role="alert">
          <strong>操作提示：</strong>{state.error.message}
        </div>
      )}

      <p className="tt-boundary">{IDEAL_BOUNDARY_NOTICE}</p>
    </div>
  )
}
