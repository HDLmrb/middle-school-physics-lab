/**
 * 阶段 E1 —— 虚拟纸带与刻度尺测量交互入口
 *
 * 仅实现理想纸带显示、计数点选择、虚拟毫米刻度尺、4×/8× 放大估读与读数录入。
 * 不计算位移/速度、不作 v-t 图、不注册平台路由、不修改阶段 C/D 任何文件。
 */

import { useCallback, useMemo, useState } from 'react'
import {
  applyRulerDrag,
  autoCenterPan,
  buildTapeGeometry,
  CANVAS_MARGIN_PX,
  cmToCanvasX,
  DEFAULT_MAGNIFICATION,
  E1_PARAMS,
  E1_PX_PER_CM,
  magnifiedCanvasWidth,
  nudgeRulerOffset,
  snapOffsetToP0,
  validateReading,
  type Magnification,
} from './geometry'
import { MagnifiedView } from './components/MagnifiedView'
import { OVERVIEW_PX_PER_CM, RulerTapeView } from './components/RulerTapeView'
import { ReadingInput } from './components/ReadingInput'
import './measurement.css'

/** E2 外层数据控制器注入的最小受控接口；不提供时 E1 保持原有独立交互行为 */
export interface E1DataBridge {
  draft: string
  savedRaw: Record<number, string>
  feedback: { message: string; error: boolean } | null
  onDraftChange: (raw: string) => void
  /** 提交当前草稿原文；返回 void，由控制器判定是否覆盖已确认读数 */
  onConfirm: (raw: string) => void
  /** 返回 true 表示允许切换（无未确认草稿冲突或已通过离开确认） */
  onSelectCountPoint: (index: number) => boolean
}

interface E1State {
  targetIndex: number | null
  /** 刻度尺整体相对 p₀ 的偏移（cm），唯一尺身几何状态 */
  rulerOffsetCm: number
  /** 放大视口平移量（CSS 逻辑 px），只影响可见区段 */
  viewportPanPx: number
  magnification: Magnification
  viewportWidthPx: number
  /** 当前输入框原文（初始为空） */
  draft: string
  /** 仅 E1 本地录入记录，键为计数点编号，值为原始字符串 */
  savedRaw: Record<number, string>
  feedback: { message: string; error: boolean } | null
}

const INITIAL_STATE: E1State = {
  targetIndex: null,
  rulerOffsetCm: 0,
  viewportPanPx: 0,
  magnification: DEFAULT_MAGNIFICATION,
  viewportWidthPx: 600,
  draft: '',
  savedRaw: {},
  feedback: null,
}

export default function E1App({ bridge }: { bridge?: E1DataBridge } = {}) {
  const [state, setState] = useState<E1State>(INITIAL_STATE)
  const params = E1_PARAMS
  const { dots, countPoints } = useMemo(() => buildTapeGeometry(params), [params])
  const pxPerCm = E1_PX_PER_CM[state.magnification]
  const originPx = CANVAS_MARGIN_PX
  const canvasWidthPx = useMemo(() => magnifiedCanvasWidth(pxPerCm, 30), [pxPerCm])

  const targetCm = useMemo(() => {
    if (state.targetIndex === null) return null
    const dotIndex = countPoints[state.targetIndex]?.dotIndex
    return dotIndex === undefined ? null : dots.find(d => d.index === dotIndex)?.cm ?? null
  }, [state.targetIndex, countPoints, dots])

  const centerOnTarget = useCallback(
    (targetIndex: number | null, pxPerCmNow: number, viewportW: number, canvasW: number) => {
      if (targetIndex === null) return 0
      const cp = countPoints[targetIndex]
      if (!cp) return 0
      const cm = dots.find(d => d.index === cp.dotIndex)?.cm ?? 0
      const targetX = cmToCanvasX(cm, pxPerCmNow, originPx)
      return autoCenterPan(targetX, viewportW, canvasW)
    },
    [countPoints, dots, originPx],
  )

  const selectCountPoint = useCallback(
    (index: number) => {
      if (index < 1 || index > 10) return
      if (bridge) {
        // 离开未确认草稿由 E2 控制器弹出明确确认；仅允许切换时重定位视口
        if (!bridge.onSelectCountPoint(index)) return
        setState(prev => ({
          ...prev,
          targetIndex: index,
          viewportPanPx: centerOnTarget(index, E1_PX_PER_CM[prev.magnification], prev.viewportWidthPx,
            magnifiedCanvasWidth(E1_PX_PER_CM[prev.magnification], 30)),
        }))
        return
      }
      setState(prev => ({
        ...prev,
        targetIndex: index,
        draft: '',
        feedback: null,
        viewportPanPx: centerOnTarget(index, E1_PX_PER_CM[prev.magnification], prev.viewportWidthPx,
          magnifiedCanvasWidth(E1_PX_PER_CM[prev.magnification], 30)),
      }))
    },
    [bridge, centerOnTarget],
  )

  const setMagnification = useCallback(
    (level: Magnification) => {
      setState(prev => {
        if (prev.magnification === level) return prev
        const px = E1_PX_PER_CM[level]
        const width = magnifiedCanvasWidth(px, 30)
        return {
          ...prev,
          magnification: level,
          // rulerOffsetCm 完全不变：切换放大倍数不改变物理测量关系
          viewportPanPx: centerOnTarget(prev.targetIndex, px, prev.viewportWidthPx, width),
        }
      })
    },
    [centerOnTarget],
  )

  const onViewportWidthChange = useCallback(
    (width: number) => {
      setState(prev => {
        if (prev.viewportWidthPx === width) return prev
        return {
          ...prev,
          viewportWidthPx: width,
          viewportPanPx: centerOnTarget(prev.targetIndex, E1_PX_PER_CM[prev.magnification], width,
            magnifiedCanvasWidth(E1_PX_PER_CM[prev.magnification], 30)),
        }
      })
    },
    [centerOnTarget],
  )

  /** 尺身拖动：只改 rulerOffsetCm */
  const onRulerDeltaPx = useCallback((deltaPx: number, pxPerCmNow: number) => {
    setState(prev => ({
      ...prev,
      rulerOffsetCm: applyRulerDrag(prev.rulerOffsetCm, deltaPx, pxPerCmNow),
    }))
  }, [])

  /** 微调只改 rulerOffsetCm */
  const onNudge = useCallback((deltaMm: number) => {
    setState(prev => ({
      ...prev,
      rulerOffsetCm: nudgeRulerOffset(prev.rulerOffsetCm, deltaMm),
    }))
  }, [])

  const onSnap = useCallback(() => {
    setState(prev => ({ ...prev, rulerOffsetCm: snapOffsetToP0() }))
  }, [])

  /** 横向平移只改 viewportPanPx */
  const onPanChange = useCallback((panPx: number) => {
    setState(prev => ({ ...prev, viewportPanPx: panPx }))
  }, [])

  const onConfirm = useCallback(() => {
    if (bridge) {
      bridge.onConfirm(bridge.draft)
      return
    }
    setState(prev => {
      if (prev.targetIndex === null) return prev
      const result = validateReading(prev.draft)
      if (!result.valid) {
        return { ...prev, feedback: { message: result.message, error: true } }
      }
      const raw = prev.draft.trim()
      return {
        ...prev,
        savedRaw: { ...prev.savedRaw, [prev.targetIndex]: raw },
        draft: '',
        feedback: { message: `已记录 p${prev.targetIndex} = ${raw} cm。${result.message}`, error: false },
      }
    })
  }, [bridge])

  const aligned = Math.abs(state.rulerOffsetCm) < 1e-6

  return (
    <div className="te-app" data-e1="e1-app">
      <header className="te-header">
        <div>
          <p className="te-eyebrow">中学科学互动实验室 · 纸带测量</p>
          <h1>虚拟纸带与刻度尺测量</h1>
          <p className="te-sub">
            观察理想纸带 → 选择计数点 → 零刻度对准 p₀ → 放大观察毫米刻度 → 自行估读并录入。
          </p>
        </div>
        <span className="te-chip" data-e1="default-magnification">
          默认 {DEFAULT_MAGNIFICATION}× 精细估读
        </span>
      </header>

      <p className="te-boundary">
        本界面使用理想模型生成的纸带，模拟毫米刻度尺的读数操作，
        不等同于实体刻度尺测量；系统不会添加误差，也不会自动显示或纠正你的读数。
      </p>

      <section className="te-card" aria-label="纸带总览">
        <RulerTapeView
          dots={dots}
          rulerOffsetCm={state.rulerOffsetCm}
          targetIndex={state.targetIndex}
          onSelectCountPoint={selectCountPoint}
          onRulerDeltaPx={delta => onRulerDeltaPx(delta, OVERVIEW_PX_PER_CM)}
        />
      </section>

      <section className="te-card" aria-label="测量工作区">
        <div className="te-sec-head">
          <strong>第一步：选择待测计数点（可按任意顺序）</strong>
          <span className="te-hint">p₀ 固定为累计距离零点</span>
        </div>
        <div className="te-chip-list" data-e1="count-selector">
          <span className="te-chip te-chip-fixed">p₀ 零点</span>
          {Array.from({ length: 10 }, (_, i) => i + 1).map(j => (
            <button
              key={j}
              type="button"
              className={`te-chip te-chip-btn ${state.targetIndex === j ? 'te-chip-active' : ''}`}
              onClick={() => selectCountPoint(j)}
              data-e1="select-count"
              data-count-index={j}
            >
              p{j}
            </button>
          ))}
        </div>

        <div className="te-sec-head">
          <strong>第二步：刻度尺对齐与放大档位</strong>
          <span className="te-hint" data-e1="align-status">
            {aligned ? '零刻度已对准 p₀' : '零刻度未对准 p₀（可拖动、吸附或微调）'}
          </span>
        </div>
        <div className="te-control-row">
          <button
            type="button"
            className="te-btn te-btn-primary"
            onClick={onSnap}
            data-e1="snap-p0"
          >
            吸附 p₀
          </button>
          <span className="te-control-group" aria-label="刻度尺整体微调">
            <button type="button" className="te-btn" onClick={() => onNudge(-1)} data-e1="nudge-minus-1mm">−1 mm</button>
            <button type="button" className="te-btn" onClick={() => onNudge(1)} data-e1="nudge-plus-1mm">+1 mm</button>
            <button type="button" className="te-btn" onClick={() => onNudge(-0.1)} data-e1="nudge-minus-01mm">−0.1 mm</button>
            <button type="button" className="te-btn" onClick={() => onNudge(0.1)} data-e1="nudge-plus-01mm">+0.1 mm</button>
          </span>
          <span className="te-control-group" aria-label="放大档位">
            <button
              type="button"
              className={`te-btn ${state.magnification === 4 ? 'te-btn-active' : ''}`}
              onClick={() => setMagnification(4)}
              data-e1="zoom-4"
            >
              4× 普通观察
            </button>
            <button
              type="button"
              className={`te-btn ${state.magnification === 8 ? 'te-btn-active' : ''}`}
              onClick={() => setMagnification(8)}
              data-e1="zoom-8"
            >
              8× 精细估读
            </button>
          </span>
        </div>
        <p className="te-hint">
          微调控件仅移动整把刻度尺，不移动纸带点迹，也不输出目标点读数。
          {state.targetIndex !== null && targetCm !== null
            ? ` 当前目标：计数点 p${state.targetIndex}（原始打点序号 ${countPoints[state.targetIndex].dotIndex}，t = ${countPoints[state.targetIndex].t.toFixed(2)} s）。`
            : ' 请选择一个计数点进入测量。'}
        </p>

        <MagnifiedView
          dots={dots}
          pxPerCm={pxPerCm}
          magnification={state.magnification}
          rulerOffsetCm={state.rulerOffsetCm}
          originPx={originPx}
          canvasWidthPx={canvasWidthPx}
          viewportPanPx={state.viewportPanPx}
          viewportWidthPx={state.viewportWidthPx}
          targetIndex={state.targetIndex}
          onViewportWidthChange={onViewportWidthChange}
          onPanChange={onPanChange}
          onRulerDeltaPx={delta => onRulerDeltaPx(delta, pxPerCm)}
          onSelectCountPoint={selectCountPoint}
        />

        <ReadingInput
          targetIndex={state.targetIndex}
          draft={bridge ? bridge.draft : state.draft}
          onDraftChange={draft => bridge
            ? bridge.onDraftChange(draft)
            : setState(prev => ({ ...prev, draft, feedback: null }))}
          onConfirm={onConfirm}
          savedRaw={bridge ? bridge.savedRaw : state.savedRaw}
          onReturnTo={selectCountPoint}
          feedback={bridge ? bridge.feedback : state.feedback}
        />
      </section>
    </div>
  )
}
