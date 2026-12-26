/**
 * 阶段 E1 —— 放大观察区（4× / 8×）
 *
 * 与总览共享同一 rulerOffsetCm 与同一 cm→px 映射；
 * 横向平移只改变 viewportPanPx，绝不改变点迹位置或尺—纸带相对关系。
 */

import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cmToCanvasX, type Magnification, type TapeDot } from '../geometry'
import { RulerScale } from './RulerScale'

const HEIGHT = 210
const TAPE_Y = 92
const RULER_TOP_Y = 126

interface Props {
  dots: TapeDot[]
  pxPerCm: number
  magnification: Magnification
  rulerOffsetCm: number
  originPx: number
  canvasWidthPx: number
  viewportPanPx: number
  viewportWidthPx: number
  targetIndex: number | null
  onViewportWidthChange: (width: number) => void
  onPanChange: (panPx: number) => void
  onRulerDeltaPx: (deltaPx: number) => void
  onSelectCountPoint: (index: number) => void
}

export function MagnifiedView({
  dots,
  pxPerCm,
  magnification,
  rulerOffsetCm,
  originPx,
  canvasWidthPx,
  viewportPanPx,
  viewportWidthPx,
  targetIndex,
  onViewportWidthChange,
  onPanChange,
  onRulerDeltaPx,
  onSelectCountPoint,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [measuredWidth, setMeasuredWidth] = useState(viewportWidthPx)
  const panStart = useRef<number | null>(null)
  const rulerStart = useRef<number | null>(null)

  useEffect(() => {
    const node = viewportRef.current
    if (!node) return
    const update = () => {
      const w = Math.max(240, Math.round(node.getBoundingClientRect().width))
      setMeasuredWidth(w)
      onViewportWidthChange(w)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [onViewportWidthChange])

  const onPanDown = (e: ReactPointerEvent<SVGRectElement>) => {
    e.preventDefault()
    panStart.current = e.clientX
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPanMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (panStart.current === null) return
    const delta = e.clientX - panStart.current
    panStart.current = e.clientX
    onPanChange(Math.min(canvasWidthPx - measuredWidth, Math.max(0, viewportPanPx - delta)))
  }
  const onPanUp = (e: ReactPointerEvent<SVGRectElement>) => {
    panStart.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const onRulerDown = (e: ReactPointerEvent<SVGRectElement>) => {
    e.preventDefault()
    rulerStart.current = e.clientX
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onRulerMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (rulerStart.current === null) return
    const delta = e.clientX - rulerStart.current
    rulerStart.current = e.clientX
    onRulerDeltaPx(delta)
  }
  const onRulerUp = (e: ReactPointerEvent<SVGRectElement>) => {
    rulerStart.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }
  const panHandlers = {
    onPointerDown: onPanDown,
    onPointerMove: onPanMove,
    onPointerUp: onPanUp,
    onPointerCancel: () => { panStart.current = null },
  }
  const rulerHandlers = {
    onPointerDown: onRulerDown,
    onPointerMove: onRulerMove,
    onPointerUp: onRulerUp,
    onPointerCancel: () => { rulerStart.current = null },
  }

  const tapeStart = cmToCanvasX(-0.5, pxPerCm, originPx)
  const tapeEnd = cmToCanvasX(30.5, pxPerCm, originPx)

  return (
    <div className="te-mag-block">
      <div className="te-mag-head">
        <strong>放大观察区（{magnification}×）</strong>
        <span className="te-mag-scale" data-e1="scale-spec">
          {magnification}× 放大 · 1 cm = 10 mm，按毫米刻度估读到 0.01 cm
        </span>
      </div>
      <p className="te-hint">
        目标点位置固定；拖动上方空白处横向平移视口，拖动刻度尺尺身调整零刻度对 p₀。
        观察毫米刻度线自行估读到 0.01 cm，输入框不会自动填入读数。
      </p>
      <div
        ref={viewportRef}
        className="te-mag-viewport"
        style={{ height: HEIGHT }}
        data-e1="mag-viewport"
      >
        <div
          className="te-mag-canvas"
          style={{ width: canvasWidthPx, transform: `translateX(${-viewportPanPx}px)` }}
          data-e1="mag-canvas"
          data-viewport-pan={viewportPanPx}
          data-ruler-offset={rulerOffsetCm}
        >
          <svg
            width={canvasWidthPx}
            height={HEIGHT}
            role="img"
            aria-label={`${magnification}倍放大纸带与毫米刻度尺`}
            className="te-mag-svg"
          >
            <rect
              x={0}
              y={0}
              width={canvasWidthPx}
              height={RULER_TOP_Y - 4}
              className="te-pan-hit"
              data-e1="pan-area"
              {...panHandlers}
            />
            <rect
              x={tapeStart}
              y={TAPE_Y - 12}
              width={tapeEnd - tapeStart}
              height={28}
              className="te-tape-strip"
            />
            {dots.map(dot => {
              const x = cmToCanvasX(dot.cm, pxPerCm, originPx)
              if (x < -20 || x > canvasWidthPx + 20) return null
              const isTarget = dot.countIndex !== null && dot.countIndex === targetIndex
              if (dot.isCountPoint) {
                return (
                  <g key={dot.index}>
                    <circle
                      cx={x}
                      cy={TAPE_Y}
                      r={isTarget ? 6 : 4.2}
                      className={isTarget ? 'te-dot-target' : 'te-dot-count'}
                      data-e1={isTarget ? 'target-point' : 'count-point'}
                      data-count-index={dot.countIndex}
                      onPointerDown={e => {
                        e.stopPropagation()
                        onSelectCountPoint(dot.countIndex as number)
                      }}
                    />
                    {(isTarget || dot.countIndex === 0) && (
                      <text
                        x={x}
                        y={TAPE_Y - 20}
                        textAnchor="middle"
                        className="te-dot-label"
                        data-e1={dot.countIndex === 0 ? 'p0-label' : 'target-label'}
                      >
                        p{dot.countIndex}
                      </text>
                    )}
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
                  data-e1="tape-dot"
                />
              )
            })}
            <RulerScale
              pxPerCm={pxPerCm}
              rulerOffsetCm={rulerOffsetCm}
              originPx={originPx}
              maxCm={30}
              width={canvasWidthPx}
              height={HEIGHT}
              topY={RULER_TOP_Y}
              compact
            />
            <rect
              x={0}
              y={RULER_TOP_Y}
              width={canvasWidthPx}
              height={HEIGHT - RULER_TOP_Y}
              fill="transparent"
              className="te-ruler-drag-overlay"
              data-e1="ruler-drag-overlay"
              {...rulerHandlers}
            />
          </svg>
        </div>
      </div>
    </div>
  )
}
