/**
 * 阶段 D —— 标准装置 SVG 展示（D1 器材认识 / D2 装置搭建 / D4 实验操作共用）
 * 仅做视图渲染：位置来自 view.ts，物理数据来自阶段 C。
 */

import {
  BOARD_Y,
  CAR_Y,
  PULLEY_Y,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TAPE_Y,
  TIMER_Y,
  worldToPx,
  type StageVisual,
} from '../view'
import type { ApparatusId, AssemblyStepId, PowerType, TimerDevice } from '../state'

const PULLEY_WORLD_X = 0.44

interface Props {
  visual: StageVisual
  showAll?: boolean
  completedAssembly?: readonly AssemblyStepId[]
  device: TimerDevice | null
  powerType: PowerType | null
  selectedApparatus?: ApparatusId | null
  onSelectApparatus?: (id: ApparatusId) => void
  timerRunning?: boolean
  released?: boolean
}

export function ApparatusStage({
  visual,
  showAll = false,
  completedAssembly = [],
  device,
  powerType,
  selectedApparatus,
  onSelectApparatus,
  timerRunning = false,
  released = false,
}: Props) {
  const has = (step: AssemblyStepId) => showAll || completedAssembly.includes(step)
  const timerX = visual.timerDotPx
  const pulleyX = worldToPx(PULLEY_WORLD_X)
  const boardLeft = worldToPx(-0.30)
  const boardRight = worldToPx(0.50)
  const carLeft = visual.carXPx - 42
  const carRight = visual.carXPx + 6
  const massX = pulleyX + 2
  const massTop = PULLEY_Y + 42

  const pick = (id: ApparatusId) => () => onSelectApparatus?.(id)
  const focus = (id: ApparatusId) =>
    selectedApparatus === id ? { stroke: 'var(--blue)', strokeWidth: 3 } : {}

  return (
    <svg
      className="tt-stage-svg"
      viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
      role="img"
      aria-label="打点计时器标准实验装置示意图"
    >
      {/* 长木板 */}
      <g className="tt-clickable" onClick={pick('board')}>
        <rect
          x={boardLeft}
          y={BOARD_Y}
          width={boardRight - boardLeft}
          height={18}
          rx={4}
          fill="#cbd5e1"
          stroke="#64748b"
          strokeWidth={1.5}
          {...focus('board')}
        />
        <text x={boardLeft + 8} y={BOARD_Y + 13} className="tt-svg-label">长木板</text>
      </g>

      {/* 固定打点计时器 */}
      <g
        className={has('fix-timer') ? 'tt-clickable' : 'tt-ghost'}
        onClick={has('fix-timer') ? pick('timer') : undefined}
      >
        <rect
          x={timerX - 46}
          y={TIMER_Y}
          width={92}
          height={56}
          rx={8}
          fill={device === 'electric-spark' ? '#fef3c7' : '#dbeafe'}
          stroke={device === 'electric-spark' ? '#d97706' : '#2563eb'}
          strokeWidth={2}
          {...focus('timer')}
        />
        <rect x={timerX - 8} y={TAPE_Y - 6} width={16} height={46} rx={2} fill="#94a3b8" />
        <text x={timerX} y={TIMER_Y + 18} textAnchor="middle" className="tt-svg-title">
          {device === 'electric-spark' ? '电火花计时器' : device === 'electromagnetic' ? '电磁打点计时器' : '打点计时器'}
        </text>
        <text x={timerX} y={TIMER_Y + 36} textAnchor="middle" className="tt-svg-label">
          {timerRunning ? '打点中' : '固定打点位置'}
        </text>
        <circle cx={timerX} cy={TAPE_Y + 3} r={4} fill={timerRunning ? 'var(--amber)' : '#64748b'} />
      </g>

      {/* 纸带与点迹 */}
      {has('thread-tape') && (
        <g className="tt-clickable" onClick={pick('paper-tape')}>
          <rect
            x={visual.tapeLeftPx}
            y={TAPE_Y - 4}
            width={Math.max(4, visual.tapeRightPx - visual.tapeLeftPx)}
            height={14}
            rx={2}
            fill="#fffbeb"
            stroke="#d97706"
            strokeWidth={1.5}
            {...focus('paper-tape')}
          />
          {visual.dots.map(dot => (
            <circle
              key={dot.index}
              cx={dot.xPx}
              cy={TAPE_Y + 3}
              r={2.6}
              fill="#1e293b"
            />
          ))}
          <text x={visual.tapeLeftPx + 4} y={TAPE_Y - 9} className="tt-svg-label">纸带自由端</text>
        </g>
      )}

      {/* 小车 */}
      {has('attach-tape-to-car') && (
        <g className="tt-clickable" onClick={pick('car')}>
          <rect
            x={carLeft}
            y={CAR_Y}
            width={carRight - carLeft}
            height={32}
            rx={5}
            fill="var(--car-body)"
            stroke="var(--car-stroke)"
            strokeWidth={2}
            {...focus('car')}
          />
          <rect x={carLeft + 10} y={CAR_Y + 6} width={22} height={12} rx={2} fill="var(--car-window)" />
          <circle cx={carLeft + 10} cy={CAR_Y + 34} r={6} fill="#1e293b" />
          <circle cx={carRight - 10} cy={CAR_Y + 34} r={6} fill="#1e293b" />
          <text x={carLeft + 4} y={CAR_Y - 8} className="tt-svg-label">小车</text>
        </g>
      )}

      {/* 细绳、定滑轮、砝码盘 */}
      {has('attach-string') && (
        <g className="tt-clickable" onClick={pick('string')}>
          <line
            x1={carRight}
            y1={CAR_Y + 18}
            x2={pulleyX - 8}
            y2={PULLEY_Y - 6}
            stroke="#475569"
            strokeWidth={2}
            {...focus('string')}
          />
        </g>
      )}
      {has('over-pulley') && (
        <g className="tt-clickable" onClick={pick('pulley')}>
          <circle cx={pulleyX} cy={PULLEY_Y} r={12} fill="#e2e8f0" stroke="#334155" strokeWidth={2} {...focus('pulley')} />
          <circle cx={pulleyX} cy={PULLEY_Y} r={3} fill="#334155" />
          <line x1={pulleyX} y1={PULLEY_Y} x2={massX} y2={massTop} stroke="#475569" strokeWidth={2} />
          <text x={pulleyX - 14} y={PULLEY_Y - 18} className="tt-svg-label">定滑轮</text>
        </g>
      )}
      {has('attach-mass') && (
        <g className="tt-clickable" onClick={pick('hanging-mass')}>
          <rect x={massX - 14} y={massTop} width={30} height={8} rx={2} fill="#94a3b8" stroke="#475569" {...focus('hanging-mass')} />
          <rect x={massX - 9} y={massTop + 8} width={20} height={18} rx={3} fill="#cbd5e1" stroke="#475569" />
          <text x={massX + 22} y={massTop + 20} className="tt-svg-label">砝码及盘</text>
        </g>
      )}

      {/* 电源示意（非接线图） */}
      <g className="tt-clickable" onClick={pick('power-supply')}>
        <rect
          x={worldToPx(-0.30)}
          y={20}
          width={112}
          height={44}
          rx={6}
          fill={powerType === 'dc' ? '#fee2e2' : '#f1f5f9'}
          stroke={powerType === 'dc' ? '#dc2626' : '#64748b'}
          strokeWidth={1.6}
          {...focus('power-supply')}
        />
        <text x={worldToPx(-0.30) + 10} y={38} className="tt-svg-title">电源（示意）</text>
        <text x={worldToPx(-0.30) + 10} y={55} className="tt-svg-label">
          {powerType === 'ac' ? '已选交流' : powerType === 'dc' ? '直流（禁止）' : '未选择'}
        </text>
      </g>

      {/* 状态提示 */}
      {released && (
        <text x={boardRight - 6} y={26} textAnchor="end" className="tt-svg-label">
          模拟时刻 t = {visual.t.toFixed(2)} s · 已生成 {visual.dots.length} 个点迹
        </text>
      )}
    </svg>
  )
}
