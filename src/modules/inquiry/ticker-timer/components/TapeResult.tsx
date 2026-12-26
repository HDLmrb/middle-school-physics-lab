/** 阶段 D5 —— 实验纸带展示与下一阶段衔接占位 */

import { materialPosition } from '../physics'
import { generateDotTimes } from '../sampling'
import { DEVICE_GUIDES, IDEAL_BOUNDARY_NOTICE } from '../apparatus'
import type { ExperimentState } from '../state'
import type { KinematicParams } from '../types'

const TAPE_W = 820
const TAPE_H = 120
const PAD = 36

interface Props {
  params: KinematicParams
  state: ExperimentState
  /** 工作区整合入口；不提供时保持独立运行的占位兼容行为 */
  onEnterMeasurement?: () => void
}

export function TapeResult({ params, state, onEnterMeasurement }: Props) {
  const dotTimes = generateDotTimes(params)
  const xi0 = materialPosition(params, 0)
  const xiEnd = materialPosition(params, params.duration)
  const span = Math.max(1e-6, xiEnd - xi0)
  const usable = TAPE_W - PAD * 2
  const dots = dotTimes.map(dot => ({
    index: dot.index,
    t: dot.t,
    x: PAD + ((materialPosition(params, dot.t) - xi0) / span) * usable,
  }))
  const deviceName = state.device ? DEVICE_GUIDES[state.device].name : '打点计时器'

  return (
    <div className="tt-card">
      <h2 className="tt-card-title">实验结果：理想模型生成的纸带</h2>
      <div className="tt-result-status" role="status">
        <strong>实验成功</strong>：已按正确顺序完成操作，取得 {dots.length} 个点迹
        （{deviceName}，{params.frequencyHz} Hz，打点周期 {(1 / params.frequencyHz).toFixed(2)} s）。
      </div>
      <p className="tt-boundary">{IDEAL_BOUNDARY_NOTICE}</p>
      <p className="tt-hint">
        <strong>数据性质区分：</strong>下图为<strong>虚拟理想模型生成的理想纸带</strong>，不是真实实验纸带。
        真实纸带会受摩擦、释放扰动、计时器工作状态与读数误差影响，点迹不一定如此规则。
        在 S1 小车持续远离计时器的单向运动条件下，取下纸带观察，点迹按时间先后沿 ξ 递增，
        即从车端（左）向自由端（右）依次为 p₀、p₁、p₂……。
      </p>

      <svg
        className="tt-tape-svg"
        viewBox={`0 0 ${TAPE_W} ${TAPE_H}`}
        role="img"
        aria-label="虚拟理想模型生成的纸带点迹"
      >
        <rect x={PAD - 14} y={30} width={usable + 28} height={52} rx={4} fill="#fffbeb" stroke="#d97706" strokeWidth={1.5} />
        {dots.map(dot => (
          <circle key={dot.index} cx={dot.x} cy={56} r={dot.index % 5 === 0 ? 3.4 : 2.2} fill="#1e293b" />
        ))}
        <text x={PAD - 14} y={106} className="tt-svg-label">车端（ξ 小）</text>
        <text x={TAPE_W - PAD + 14} y={106} textAnchor="end" className="tt-svg-label">自由端（ξ 大）</text>
        <text x={TAPE_W / 2} y={18} textAnchor="middle" className="tt-svg-title">
          点迹时间顺序 p₀ → p₁ → p₂ → …（S1 单向远离计时器条件）
        </text>
      </svg>

      {onEnterMeasurement ? (
        <div className="tt-next-stage">
          <button
            type="button"
            className="tt-btn"
            onClick={onEnterMeasurement}
            data-d="enter-measurement"
          >
            进入纸带测量
          </button>
          <p className="tt-hint">已取得理想纸带，可进入刻度尺测量与数据整理。</p>
        </div>
      ) : (
        <div className="tt-next-stage">
          <strong>下一阶段衔接入口（占位）：</strong>纸带测量与数据分析将在后续阶段开发；
          本阶段不提供计数点选取、刻度尺测量、速度估算、拟合或 v-t 图像交互。
        </div>
      )}
    </div>
  )
}
