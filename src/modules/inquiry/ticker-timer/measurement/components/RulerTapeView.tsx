/**
 * 阶段 E1 —— 纸带总览与可拖动虚拟刻度尺
 * 51 个原始点迹、11 个计数点（p₀…p₁₀）；点迹位置固定不可拖动。
 */

import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cmToCanvasX, type TapeDot } from '../geometry'
import { RulerScale } from './RulerScale'

const VIEW_W = 900
const VIEW_H = 190
const PAD = 60
const USABLE = VIEW_W - PAD * 2
export const OVERVIEW_PX_PER_CM = USABLE / 30
const TAPE_Y = 68
const RULER_TOP_Y = 104

interface Props {
  dots: TapeDot[]
  rulerOffsetCm: number
  targetIndex: number | null
  onSelectCountPoint: (index: number) => void
  onRulerDeltaPx: (deltaPx: number) => void
}

export function RulerTapeView({
  dots,
  rulerOffsetCm,
  targetIndex,
  onSelectCountPoint,
  onRulerDeltaPx,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const dragStart = useRef<{ clientX: number; scale: number } | null>(null)

  const onRulerDown = (e: ReactPointerEvent<SVGRectElement>) => {
    e.preventDefault()
    const svg = svgRef.current
    const scale = svg ? VIEW_W / svg.getBoundingClientRect().width : 1
    dragStart.current = { clientX: e.clientX, scale }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onRulerMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (!dragStart.current) return
    const delta = (e.clientX - dragStart.current.clientX) * dragStart.current.scale
    dragStart.current.clientX = e.clientX
    onRulerDeltaPx(delta)
  }
  const onRulerUp = (e: ReactPointerEvent<SVGRectElement>) => {
    dragStart.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  return (
    <div className="te-overview-block">
      <div className="te-sec-head">
        <strong>纸带总览 · 51 个原始点迹 / 11 个计数点</strong>
        <span className="te-hint">点击 p₁–p₁₀ 选择待测计数点；拖动下方刻度尺尺身对准 p₀</span>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="te-overview-svg"
        role="img"
        aria-label="虚拟理想纸带总览与可拖动毫米刻度尺"
        data-e1="overview-svg"
      >
        <rect
          x={PAD - 16}
          y={TAPE_Y - 13}
          width={USABLE + 32}
          height={26}
          className="te-tape-strip"
        />
        {dots.map(dot => {
          const x = cmToCanvasX(dot.cm, OVERVIEW_PX_PER_CM, PAD)
          const isTarget = dot.countIndex !== null && dot.countIndex === targetIndex
          if (dot.isCountPoint) {
            return (
              <g key={dot.index}>
                <circle
                  cx={x}
                  cy={TAPE_Y}
                  r={isTarget ? 6.5 : 4.4}
                  className={isTarget ? 'te-dot-target' : 'te-dot-count'}
                  data-e1="overview-count-point"
                  data-count-index={dot.countIndex}
                  onPointerDown={e => {
                    e.stopPropagation()
                    if (dot.countIndex !== null && dot.countIndex >= 1) {
                      onSelectCountPoint(dot.countIndex)
                    }
                  }}
                />
                <text
                  x={x}
                  y={TAPE_Y - 18}
                  textAnchor="middle"
                  className="te-dot-label"
                >
                  {`p${dot.countIndex}`}
                </text>
              </g>
            )
          }
          return (
            <circle
              key={dot.index}
              cx={x}
              cy={TAPE_Y}
              r={2.2}
              className="te-dot-raw"
              data-e1="overview-raw-dot"
            />
          )
        })}
        <RulerScale
          pxPerCm={OVERVIEW_PX_PER_CM}
          rulerOffsetCm={rulerOffsetCm}
          originPx={PAD}
          maxCm={30}
          width={VIEW_W}
          height={VIEW_H}
          topY={RULER_TOP_Y}
        />
        <rect
          x={0}
          y={RULER_TOP_Y}
          width={VIEW_W}
          height={VIEW_H - RULER_TOP_Y}
          fill="transparent"
          className="te-overview-ruler-drag"
          data-e1="overview-ruler-drag"
          onPointerDown={onRulerDown}
          onPointerMove={onRulerMove}
          onPointerUp={onRulerUp}
          onPointerCancel={onRulerUp}
        />
      </svg>
      <p className="te-hint">
        p₀ 是固定累计测量零点（0.00 cm）；总览仅用于选点与整体定位，精细读数须在放大观察区完成。
      </p>
    </div>
  )
}
