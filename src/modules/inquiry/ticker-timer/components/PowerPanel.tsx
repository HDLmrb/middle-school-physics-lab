/** 阶段 D3 —— 两类打点计时器、电源选择与实验前检查 */

import { DEVICE_GUIDES, IDEAL_BOUNDARY_NOTICE, VIRTUAL_OPERATION_NOTICE } from '../apparatus'
import { PREFLIGHT_LABELS, type ExperimentState, type PowerType, type PreflightKey, type TimerDevice } from '../state'

interface Props {
  state: ExperimentState
  onSelectDevice: (device: TimerDevice) => void
  onSelectPower: (powerType: PowerType) => void
  onSetPreflight: (key: PreflightKey, value: boolean) => void
}

export function PowerPanel({ state, onSelectDevice, onSelectPower, onSetPreflight }: Props) {
  const guide = state.device ? DEVICE_GUIDES[state.device] : null
  return (
    <div className="tt-panel-grid">
      <div className="tt-card">
        <h2 className="tt-card-title">选择打点计时器类型</h2>
        <div className="tt-btn-row">
          {(['electromagnetic', 'electric-spark'] as const).map(id => (
            <button
              key={id}
              type="button"
              className={`tt-btn ${state.device === id ? 'tt-btn-active' : ''}`}
              aria-pressed={state.device === id}
              onClick={() => onSelectDevice(id)}
            >
              {DEVICE_GUIDES[id].name}
            </button>
          ))}
        </div>
        {guide ? (
          <div className="tt-detail" aria-live="polite">
            <h3>{guide.name}</h3>
            <p><strong>工作原理：</strong>{guide.principle}</p>
            <p><strong>电源要求：</strong>{guide.power}</p>
            <p><strong>耗材与安装：</strong>{guide.consumable}</p>
            <p><strong>独立操作步骤：</strong></p>
            <ol>{guide.steps.map(s => <li key={s}>{s}</li>)}</ol>
            <p className="tt-warn"><strong>安全边界：</strong>{guide.safety}</p>
            <p className="tt-hint"><strong>参数核实状态：</strong>{guide.verifyStatus}</p>
          </div>
        ) : (
          <p className="tt-hint">请分别查看电磁式与电火花式打点计时器，注意两套独立操作流程。</p>
        )}
      </div>

      <div className="tt-card">
        <h2 className="tt-card-title">电源类型判断与实验前检查</h2>
        <p className="tt-hint">
          仅判断电源类型（交流 / 直流）；不模拟具体设备型号的电压档位，不展示真实接线柱、端子或接线图。
          具体设备以铭牌和说明书为准。
        </p>
        <div className="tt-btn-row">
          <button
            type="button"
            className={`tt-btn ${state.powerType === 'ac' ? 'tt-btn-active' : ''}`}
            aria-pressed={state.powerType === 'ac'}
            onClick={() => onSelectPower('ac')}
          >
            交流（AC）
          </button>
          <button
            type="button"
            className={`tt-btn ${state.powerType === 'dc' ? 'tt-btn-danger' : ''}`}
            aria-pressed={state.powerType === 'dc'}
            onClick={() => onSelectPower('dc')}
          >
            直流（DC）
          </button>
        </div>

        <h3 className="tt-subtitle">实验前检查清单</h3>
        <div className="tt-check-list">
          {PREFLIGHT_LABELS.map(item => (
            <label key={item.key} className="tt-check-item">
              <input
                type="checkbox"
                checked={state.preflight[item.key]}
                onChange={e => onSetPreflight(item.key, e.target.checked)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <p className="tt-boundary">{IDEAL_BOUNDARY_NOTICE}</p>
        <p className="tt-hint">{VIRTUAL_OPERATION_NOTICE}</p>
      </div>
    </div>
  )
}
