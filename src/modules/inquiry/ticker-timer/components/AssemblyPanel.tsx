/** 阶段 D2 —— 交互式装置搭建（点击/选择操作，触屏直接可用，不依赖拖动） */

import { ASSEMBLY_STEPS, type AssemblyStepId, type ExperimentState } from '../state'

interface Props {
  state: ExperimentState
  onAssemble: (step: AssemblyStepId) => void
}

export function AssemblyPanel({ state, onAssemble }: Props) {
  const nextIndex = state.completedAssembly.length
  return (
    <div className="tt-card">
      <h2 className="tt-card-title">装置搭建（按顺序点击完成，共 {ASSEMBLY_STEPS.length} 步）</h2>
      <p className="tt-hint">
        触屏设备直接用「点击完成」按钮即可，无需拖动；必要步骤不可跳过。
        纸带车端固定于小车靠计时器一侧，纸带穿过固定打点位置，另一端自由。
      </p>
      <ol className="tt-step-list">
        {ASSEMBLY_STEPS.map((step, index) => {
          const done = state.completedAssembly.includes(step.id)
          const isNext = index === nextIndex
          return (
            <li
              key={step.id}
              className={`tt-step ${done ? 'tt-step-done' : ''} ${isNext ? 'tt-step-next' : ''}`}
            >
              <div className="tt-step-text">
                <strong>{index + 1}. {step.title}</strong>
                <p>{step.detail}</p>
              </div>
              <button
                type="button"
                className="tt-btn"
                disabled={done}
                aria-label={`${done ? '已完成' : '点击完成'}：${step.title}`}
                onClick={() => onAssemble(step.id)}
              >
                {done ? '已完成' : '点击完成'}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
