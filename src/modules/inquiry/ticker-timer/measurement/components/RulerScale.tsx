/**
 * 阶段 E1 —— 虚拟毫米刻度尺渲染
 * 刻度尺整体位置仅由 rulerOffsetCm 决定；与主视图共用同一坐标映射。
 */

import type { ReactNode } from 'react'
import { scaleToCanvasX } from '../geometry'

interface Props {
  pxPerCm: number
  rulerOffsetCm: number
  originPx: number
  maxCm: number
  width: number
  height: number
  /** 刻度尺条带顶部 y */
  topY: number
  /** 放大档位下可显示更密的数字 */
  compact?: boolean
}

export function RulerScale({
  pxPerCm,
  rulerOffsetCm,
  originPx,
  maxCm,
  width,
  height,
  topY,
  compact = false,
}: Props) {
  const ticks: ReactNode[] = []
  const startMm = -10
  const endMm = Math.ceil(maxCm) * 10 + 10

  for (let mm = startMm; mm <= endMm; mm += 1) {
    const scaleCm = mm / 10
    const x = scaleToCanvasX(scaleCm, rulerOffsetCm, pxPerCm, originPx)
    if (x < 0 || x > width) continue
    const isZero = mm === 0
    const isCm = mm % 10 === 0
    const isHalfCm = mm % 5 === 0
    const tickLen = isZero ? 34 : isCm ? 28 : isHalfCm ? 19 : 11
    const stroke = isZero ? '#b91c1c' : '#334155'
    const strokeWidth = isZero ? 2.6 : isCm ? 1.8 : 1
    ticks.push(
      <g key={mm}>
        <line
          x1={x}
          x2={x}
          y1={topY}
          y2={topY + tickLen}
          stroke={stroke}
          strokeWidth={strokeWidth}
          data-e1={isZero ? 'ruler-zero' : isCm ? 'cm-major' : 'mm-minor'}
        />
        {isCm && (
          <text
            x={x}
            y={topY + tickLen + 15}
            textAnchor="middle"
            className="te-scale-num"
            data-e1="cm-label"
          >
            {scaleCm}
          </text>
        )}
      </g>,
    )
  }

  return (
    <g>
      <rect
        x={0}
        y={topY}
        width={width}
        height={Math.min(60, height - topY)}
        className="te-ruler-body"
        data-e1="ruler-body"
      />
      <line
        x1={0}
        x2={width}
        y1={topY}
        y2={topY}
        stroke={compact ? '#64748b' : '#475569'}
        strokeWidth={1.5}
      />
      {ticks}
      <text x={8} y={topY + 54} className="te-scale-unit">
        单位：cm{compact ? '' : ' · 零刻度对准 p₀'}
      </text>
    </g>
  )
}
