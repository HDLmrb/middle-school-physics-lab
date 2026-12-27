import { useEffect, useRef, useState } from 'react'
import './App.css'
import {
  advance,
  createClock,
  resetClock,
  seek,
  setPlaying,
  SPEED_OPTIONS,
  type SimClock,
} from '../../../core/kinematics2d/clock'
import { PALETTE, UI_LIMITS, clockDurationOf, createInitialState, isHeadingLocked, selectPreset, updateParams, vectorScale, type InteractionState } from './controller'
import { drawTimeChart } from './draw/chart'
import { drawComponents } from './draw/components'
import { drawRiverStage } from './draw/stage'
import { drawVectorDiagram } from './draw/vectorDiagram'
import { stateAt, type PresetId, type RiverParams } from './physics'
import ParamField from './components/ParamField'
import PresetBar from './components/PresetBar'

function setText(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
}

const fmt = (v: number | null, digits = 2) => (v === null ? '—' : v.toFixed(digits))

export default function App() {
  const [ui, setUi] = useState<InteractionState>(createInitialState)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [showVectors, setShowVectors] = useState(true)
  const [showTrail, setShowTrail] = useState(true)
  const [showAux, setShowAux] = useState(true)

  const simRef = useRef<SimClock | null>(null)
  if (simRef.current === null) simRef.current = createClock(clockDurationOf(ui))
  const viewRef = useRef({ ui, showVectors, showTrail, showAux })
  useEffect(() => {
    viewRef.current = { ui, showVectors, showTrail, showAux }
  }, [ui, showVectors, showTrail, showAux])

  const stageRef = useRef<HTMLCanvasElement>(null)
  const vectorRef = useRef<HTMLCanvasElement>(null)
  const componentRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const xTextRef = useRef<HTMLSpanElement>(null)
  const yTextRef = useRef<HTMLSpanElement>(null)
  const vxTextRef = useRef<HTMLSpanElement>(null)
  const vyTextRef = useRef<HTMLSpanElement>(null)
  const trackTextRef = useRef<HTMLSpanElement>(null)
  const speedTextRef = useRef<HTMLSpanElement>(null)
  const statusTextRef = useRef<HTMLSpanElement>(null)
  const timeValueRef = useRef<HTMLSpanElement>(null)
  const timeSliderRef = useRef<HTMLInputElement>(null)

  // 单一 rAF：动画、轨迹、矢量、分运动、图像与全部读数共用 simRef 的唯一时钟
  useEffect(() => {
    let raf = 0
    const getCtx = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return null
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (w <= 0 || h <= 0) return null
      const tw = Math.round(w * dpr)
      const th = Math.round(h * dpr)
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw
        canvas.height = th
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      return { ctx, w, h }
    }

    const renderFrame = () => {
      const sim = simRef.current!
      const view = viewRef.current
      const plan = view.ui.plan
      const blocked = view.ui.targetBlocked !== null
      const state = stateAt(plan, blocked ? 0 : sim.t)

      const vectorFrame = getCtx(vectorRef.current)
      const pxPerMs = vectorScale(
        plan,
        vectorFrame?.w ?? 320,
        vectorFrame?.h ?? 220,
      )
      if (vectorFrame) drawVectorDiagram(vectorFrame.ctx, vectorFrame.w, vectorFrame.h, plan, view.showAux)

      const stageFrame = getCtx(stageRef.current)
      if (stageFrame) {
        drawRiverStage(stageFrame.ctx, stageFrame.w, stageFrame.h, plan, state, {
          showVectors: view.showVectors,
          showTrail: view.showTrail && !blocked,
          pxPerMs,
        })
      }

      const compFrame = getCtx(componentRef.current)
      if (compFrame) drawComponents(compFrame.ctx, compFrame.w, compFrame.h, plan, state)
      const chartFrame = getCtx(chartRef.current)
      if (chartFrame) drawTimeChart(chartFrame.ctx, chartFrame.w, chartFrame.h, plan, state)

      setText(tTextRef.current, state.t.toFixed(2))
      setText(xTextRef.current, state.displacementX.toFixed(1))
      setText(yTextRef.current, state.displacementY.toFixed(1))
      setText(vxTextRef.current, state.vResultant.x.toFixed(1))
      setText(vyTextRef.current, state.vResultant.y.toFixed(1))
      setText(trackTextRef.current, state.trackAngleDeg === null ? '—' : `${state.trackAngleDeg.toFixed(1)}°`)
      setText(speedTextRef.current, state.resultantSpeed.toFixed(2))
      setText(
        statusTextRef.current,
        blocked
          ? '目标不可达'
          : !plan.reachable
            ? '无法渡河（vy = 0）'
            : state.finished
              ? '已到岸 · 停止'
              : sim.playing
                ? '播放中'
                : '已暂停',
      )
      setText(timeValueRef.current, `${state.t.toFixed(2)} s`)
      const input = timeSliderRef.current
      if (input) {
        const target = state.t.toFixed(2)
        if (input.value !== target) input.value = target
        const pct = sim.duration > 1e-9 ? (state.t / sim.duration) * 100 : 100
        input.style.setProperty('--fill', `${pct}%`)
      }
    }

    const frame = (now: number) => {
      if (advance(simRef.current!, now)) {
        setPlayingState(false)
        setFinished(true)
      }
      renderFrame()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const applyState = (next: InteractionState) => {
    const sim = simRef.current!
    resetClock(sim, clockDurationOf(next))
    setUi(next)
    setPlayingState(false)
    setFinished(false)
  }

  const handlePreset = (id: PresetId) => applyState(selectPreset(ui, id))

  const handleParam = (patch: Partial<RiverParams>, changeAngle = false) =>
    applyState(updateParams(ui, patch, changeAngle))

  const handleToggle = () => {
    const sim = simRef.current!
    if (ui.targetBlocked !== null || !ui.plan.reachable || sim.duration <= 0) return
    if (!sim.playing && sim.t >= sim.duration - 1e-9) seek(sim, 0)
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
  }

  const handleResetProgress = () => {
    const sim = simRef.current!
    resetClock(sim, clockDurationOf(ui))
    setPlayingState(false)
    setFinished(false)
    setUi({ ...ui, notice: '已重置当前实验进度（参数与预设保持不变）' })
  }

  const handleRestoreDefaults = () => {
    setSpeedState(1)
    if (simRef.current) simRef.current.speed = 1
    applyState(createInitialState())
  }

  const handleSeek = (t: number) => {
    const sim = simRef.current!
    setPlaying(sim, false)
    seek(sim, t)
    setPlayingState(false)
    setFinished(sim.duration > 0 && sim.t >= sim.duration - 1e-9)
  }

  const handleSpeed = (s: number) => {
    simRef.current!.speed = s
    setSpeedState(s)
  }

  const blocked = ui.targetBlocked !== null || !ui.plan.reachable
  const duration = clockDurationOf(ui)
  const headingLocked = isHeadingLocked(ui)

  return (
    <div className="mc-app">
      <header className="mc-topbar">
        <div>
          <div className="mc-eyebrow">中学科学互动实验室 · 运动学 · 小船渡河模型</div>
          <h1>运动的合成与分解：小船渡河</h1>
          <p className="mc-intro">
            船相对水的速度与水相对岸的速度合成实际航迹；船头指向不一定等于实际运动方向，
            沿河岸与垂直河岸两个分运动始终同时开始、同时结束。
          </p>
        </div>
        <div className="mc-formula">
          <span>v合 = v船相对水 + v水相对岸</span>
          <span>vx = u + v·sinθ</span>
          <span>vy = v·cosθ</span>
        </div>
      </header>

      <PresetBar active={ui.preset} onSelect={handlePreset} />

      {ui.targetBlocked && (
        <div className="mc-blocked" role="alert">
          <div>
            <strong>正对岸渡河不可实现</strong>
            <p>{ui.targetBlocked}</p>
          </div>
          <button type="button" className="mc-btn primary" onClick={() => handlePreset('free')}>
            进入自由调节
          </button>
        </div>
      )}
      {!ui.targetBlocked && !ui.plan.reachable && (
        <div className="mc-blocked" role="alert">
          <div>
            <strong>无法在有限时间内到达对岸</strong>
            <p>{ui.plan.unreachableReason}</p>
          </div>
        </div>
      )}

      <main className="mc-layout">
        <div className="mc-main-pane">
          <section className="mc-card mc-stage-card">
            <div className="mc-card-head">
              <h2>俯视河道 · 实际运动观察区</h2>
              <div className="mc-head-meta">
                <span className="mc-badge" data-mc-status={blocked ? 'blocked' : playing ? 'playing' : 'idle'}>
                  <span ref={statusTextRef}>已暂停</span>
                </span>
                <span className="mc-legend-inline">
                  <i style={{ background: PALETTE.boat }} /> v船
                  <i style={{ background: PALETTE.current }} /> u水
                  <i style={{ background: PALETTE.resultant }} /> v合
                </span>
              </div>
            </div>
            <canvas ref={stageRef} className="mc-canvas mc-stage-canvas" aria-label="小船渡河俯视动画" />
          </section>

          <section className="mc-playbar" aria-label="播放控制栏">
            <div className="mc-playbar-row">
              <button
                type="button"
                className="mc-btn primary"
                data-playing={playing ? 'true' : 'false'}
                disabled={blocked}
                onClick={handleToggle}
              >
                {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
              </button>
              <button type="button" className="mc-btn" onClick={handleResetProgress}>↺ 重置进度</button>
              <div className="mc-playbar-time">
                <span>当前时间</span>
                <strong ref={timeValueRef}>0.00 s</strong>
                <small>{duration > 0 ? `总时长 ${duration.toFixed(2)} s` : '当前不可达'}</small>
              </div>
              <div className="mc-speed-group" role="group" aria-label="播放倍速">
                {SPEED_OPTIONS.map((s) => (
                  <button key={s} type="button" className={`mc-speed-btn ${speed === s ? 'active' : ''}`} onClick={() => handleSpeed(s)}>
                    {s}×
                  </button>
                ))}
              </div>
            </div>
            <div className="mc-playbar-seek">
              <input
                id="mc-time-slider"
                ref={timeSliderRef}
                className="mc-time-slider"
                type="range"
                min={0}
                max={Math.max(duration, 0.01)}
                step="any"
                defaultValue={0}
                disabled={blocked}
                aria-label="时间进度滑块"
                onChange={(e) => handleSeek(Number(e.target.value))}
              />
            </div>
          </section>
        </div>

        <div className="mc-side-pane">
          <section className="mc-card mc-vector-card">
            <div className="mc-card-head">
              <h2>速度矢量合成图</h2>
              <label className="mc-toggle">
                <input type="checkbox" checked={showAux} onChange={(e) => setShowAux(e.target.checked)} />
                合成辅助线
              </label>
            </div>
            <canvas ref={vectorRef} className="mc-canvas mc-vector-canvas" aria-label="速度矢量合成图" />
          </section>

          <section className="mc-card mc-component-card">
            <div className="mc-card-head">
              <h2>x / y 分运动同步观察</h2>
              <span className="mc-card-sub">与主画面同一时刻 t</span>
            </div>
            <canvas ref={componentRef} className="mc-canvas mc-component-canvas" aria-label="分运动同步展示" />
          </section>
        </div>

        <section className="mc-card mc-readout-card" aria-label="实时读数与显示选项">
          <div className="mc-card-head">
            <h2>实时物理量读数</h2>
            <div className="mc-readout-actions">
              <label className="mc-toggle"><input type="checkbox" checked={showVectors} onChange={(e) => setShowVectors(e.target.checked)} />主画面速度矢量</label>
              <label className="mc-toggle"><input type="checkbox" checked={showTrail} onChange={(e) => setShowTrail(e.target.checked)} />实际航迹</label>
              <label className="mc-toggle"><input type="checkbox" checked={showAux} onChange={(e) => setShowAux(e.target.checked)} />合成辅助线</label>
              <button type="button" className="mc-btn subtle mc-restore-btn" onClick={handleRestoreDefaults}>恢复默认参数</button>
            </div>
          </div>
          <div className="mc-readouts">
            <div className="mc-readout"><span>当前时间 t</span><strong><span ref={tTextRef}>0.00</span> <small>s</small></strong></div>
            <div className="mc-readout accent-x"><span>x 位移</span><strong><span ref={xTextRef}>0.0</span> <small>m</small></strong></div>
            <div className="mc-readout accent-y"><span>y 位移</span><strong><span ref={yTextRef}>0.0</span> <small>m</small></strong></div>
            <div className="mc-readout accent-x"><span>vx 分速度</span><strong><span ref={vxTextRef}>0.0</span> <small>m/s</small></strong></div>
            <div className="mc-readout accent-y"><span>vy 分速度</span><strong><span ref={vyTextRef}>0.0</span> <small>m/s</small></strong></div>
            <div className="mc-readout accent-resultant"><span>合速度大小</span><strong><span ref={speedTextRef}>0.00</span> <small>m/s</small></strong></div>
            <div className="mc-readout accent-resultant"><span>实际航迹偏角</span><strong><span ref={trackTextRef}>—</span></strong></div>
          </div>
          {ui.notice && <p className="mc-notice">{ui.notice}</p>}
        </section>

        <section className="mc-card mc-params-card">
          <div className="mc-card-head">
            <h2>实验参数</h2>
            <span className="mc-card-sub">
              渡河时间 {fmt(ui.plan.crossingTime)} s · 下游偏移 {fmt(ui.plan.downstreamOffset, 1)} m · 航程 {fmt(ui.plan.pathLength, 2)} m
            </span>
          </div>
          <div className="mc-params-grid">
            <ParamField label="河宽" symbol="D" unit="m" value={ui.params.width}
              min={UI_LIMITS.width.min} max={UI_LIMITS.width.max} step={UI_LIMITS.width.step} decimals={0}
              accent="#475569" onApply={(v) => handleParam({ width: v })} />
            <ParamField label="船相对水的速度" symbol="v" unit="m/s" value={ui.params.boatSpeed}
              min={UI_LIMITS.boatSpeed.min} max={UI_LIMITS.boatSpeed.max} step={UI_LIMITS.boatSpeed.step} decimals={1}
              accent={PALETTE.boat} onApply={(v) => handleParam({ boatSpeed: v })} />
            <ParamField label="水流速度" symbol="u" unit="m/s" value={ui.params.currentSpeed}
              min={UI_LIMITS.currentSpeed.min} max={UI_LIMITS.currentSpeed.max} step={UI_LIMITS.currentSpeed.step} decimals={1}
              accent={PALETTE.current} onApply={(v) => handleParam({ currentSpeed: v })} />
            <ParamField label="船头角度（下游为正）" symbol="θ" unit="°" value={ui.params.headingAngleDeg}
              min={UI_LIMITS.headingAngleDeg.min} max={UI_LIMITS.headingAngleDeg.max} step={UI_LIMITS.headingAngleDeg.step} decimals={0}
              accent={PALETTE.resultant} disabled={headingLocked}
              hint={headingLocked ? '由预设物理目标决定' : '-90° 与 +90° 均无法渡河'}
              onApply={(v) => handleParam({ headingAngleDeg: v }, true)}
              onUnlockAngle={() => handlePreset('free')} />
          </div>
        </section>

        <section className="mc-card mc-chart-card">
          <div className="mc-card-head">
            <h2>x-t 与 y-t 同轴图像</h2>
            <span className="mc-chart-legend">
              <i style={{ background: PALETTE.xSeries }} /> x(t)，斜率 = vx
              <i style={{ background: PALETTE.ySeries }} /> y(t)，斜率 = vy
            </span>
          </div>
          <canvas ref={chartRef} className="mc-canvas mc-chart-canvas" aria-label="位移时间同轴图像" />
        </section>
      </main>
    </div>
  )
}
