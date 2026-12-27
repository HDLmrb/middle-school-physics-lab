import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  advance,
  createClock,
  resetClock,
  seek,
  setPlaying,
  SPEED_OPTIONS,
  stepBy,
  type SimClock,
} from '../../../core/kinematics2d/clock'
import { prepareCanvas } from '../../../core/kinematics2d/canvas'
import {
  applyParams,
  createInitialState,
  DEFAULT_DISPLAY,
  durationOf,
  PALETTE,
  PRESETS,
  selectPreset,
  switchMode,
  UI_LIMITS,
  type DisplayOptions,
  type InteractionState,
  type PresetId,
} from './controller'
import { stateAt, type ProjectileMode } from './physics'
import { drawProjectileStage } from './draw/stage'
import {
  drawCompareHorizontalComponents,
  drawCompareVerticalComponents,
  drawHorizontalComponent,
  drawVerticalComponent,
} from './draw/components'
import { CHART_TABS, drawTimeChart, type ChartKey } from './draw/chart'
import ParamField from './components/ParamField'
import './App.css'

function setText(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text
}

/**
 * 模块内设备像素级清屏后执行绘制：
 * WebKit 高 DPR 下同一帧内二次 CSS 尺寸 clearRect 可能残留抗锯齿白边，
 * 因此先按设备像素整幅清空，再抑制绘制函数内冗余的二次 clearRect。
 * 不修改公共画布核心，也不影响绘制函数被单元测试独立调用。
 */
function drawClean(ctx: CanvasRenderingContext2D, draw: () => void): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
  ctx.clearRect = () => {}
  try {
    draw()
  } finally {
    delete (ctx as Partial<CanvasRenderingContext2D>).clearRect
  }
}

const fmt = (v: number | null, digits = 2) => (v === null ? '—' : v.toFixed(digits))

export default function App() {
  const [ui, setUi] = useState<InteractionState>(createInitialState)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [opts, setOpts] = useState<DisplayOptions>({ ...DEFAULT_DISPLAY })
  const [chartKey, setChartKey] = useState<ChartKey>('x-t')

  const simRef = useRef<SimClock | null>(null)
  if (simRef.current === null) simRef.current = createClock(durationOf(ui))
  const viewRef = useRef({ ui, opts, chartKey })
  useEffect(() => {
    viewRef.current = { ui, opts, chartKey }
  }, [ui, opts, chartKey])

  const stageRef = useRef<HTMLCanvasElement>(null)
  const compXRef = useRef<HTMLCanvasElement>(null)
  const compYRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const xTextRef = useRef<HTMLSpanElement>(null)
  const yTextRef = useRef<HTMLSpanElement>(null)
  const dyTextRef = useRef<HTMLSpanElement>(null)
  const vxTextRef = useRef<HTMLSpanElement>(null)
  const vyTextRef = useRef<HTMLSpanElement>(null)
  const speedTextRef = useRef<HTMLSpanElement>(null)
  const axTextRef = useRef<HTMLSpanElement>(null)
  const ayTextRef = useRef<HTMLSpanElement>(null)
  const statusTextRef = useRef<HTMLSpanElement>(null)
  const timeValueRef = useRef<HTMLSpanElement>(null)
  const timeSliderRef = useRef<HTMLInputElement>(null)

  // 单一 rAF：主场景、两个分运动观察区、四图与全部读数共用 simRef 唯一时钟
  useEffect(() => {
    let raf = 0
    const renderFrame = () => {
      const sim = simRef.current!
      const view = viewRef.current
      const state = stateAt(view.ui.plan, sim.t)

      const stage = prepareCanvas(stageRef.current)
      if (stage) {
        drawClean(stage.ctx, () =>
          drawProjectileStage(stage.ctx, stage.width, stage.height, view.ui, sim.t, view.opts))
      }
      const compX = prepareCanvas(compXRef.current)
      if (compX) {
        drawClean(compX.ctx, () => {
          if (view.ui.compare) {
            drawCompareHorizontalComponents(compX.ctx, compX.width, compX.height, view.ui, sim.t)
          } else {
            drawHorizontalComponent(compX.ctx, compX.width, compX.height, view.ui, state)
          }
        })
      }
      const compY = prepareCanvas(compYRef.current)
      if (compY) {
        drawClean(compY.ctx, () => {
          if (view.ui.compare) {
            drawCompareVerticalComponents(compY.ctx, compY.width, compY.height, view.ui, sim.t)
          } else {
            drawVerticalComponent(compY.ctx, compY.width, compY.height, view.ui, state)
          }
        })
      }
      const chart = prepareCanvas(chartRef.current)
      if (chart) {
        drawClean(chart.ctx, () =>
          drawTimeChart(chart.ctx, chart.width, chart.height, view.ui, sim.t, view.chartKey))
      }

      setText(tTextRef.current, state.t.toFixed(2))
      setText(xTextRef.current, state.x.toFixed(2))
      setText(yTextRef.current, state.y.toFixed(2))
      setText(dyTextRef.current, state.deltaY.toFixed(2))
      setText(vxTextRef.current, state.vx.toFixed(2))
      setText(vyTextRef.current, state.vy.toFixed(2))
      setText(speedTextRef.current, state.speed.toFixed(2))
      setText(axTextRef.current, state.acceleration.x.toFixed(2))
      setText(ayTextRef.current, state.acceleration.y.toFixed(2))
      setText(
        statusTextRef.current,
        sim.duration <= 1e-9 ? '零时长退化'
          : state.finished ? '已落地 · 停止'
            : sim.playing ? '播放中' : '已暂停',
      )
      setText(timeValueRef.current, `${state.t.toFixed(2)} s`)

      const input = timeSliderRef.current
      if (input) {
        const target = state.t.toFixed(2)
        if (input.value !== target) input.value = target
        const maxAttr = Math.max(sim.duration, 0.01).toFixed(3)
        if (input.max !== maxAttr) input.max = maxAttr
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
    resetClock(sim, durationOf(next))
    setUi(next)
    setPlayingState(false)
    setFinished(false)
  }

  const handleMode = (mode: ProjectileMode) => applyState(switchMode(ui, mode))
  const handlePreset = (id: PresetId) => applyState(selectPreset(ui, id))
  const handleParam = (patch: Partial<typeof ui.params>, changeAngle = false) =>
    applyState(applyParams(ui, patch, changeAngle))

  const zeroDuration = durationOf(ui) <= 1e-9

  const handleToggle = () => {
    const sim = simRef.current!
    if (zeroDuration) return
    if (!sim.playing && sim.t >= sim.duration - 1e-9) seek(sim, 0)
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
  }

  const handleStep = () => {
    const sim = simRef.current!
    if (zeroDuration) return
    setPlaying(sim, false)
    stepBy(sim, 0.1)
    setPlayingState(false)
    setFinished(sim.t >= sim.duration - 1e-9)
  }

  const handleReset = () => {
    resetClock(simRef.current!, durationOf(ui))
    setPlayingState(false)
    setFinished(false)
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
    setFinished(sim.duration > 1e-9 && sim.t >= sim.duration - 1e-9)
  }

  const handleSpeed = (s: number) => {
    simRef.current!.speed = s
    setSpeedState(s)
  }

  const handleApexJump = () => {
    const sim = simRef.current!
    const apex = ui.plan.apex
    if (!apex || apex.t > ui.plan.duration + 1e-9 || ui.compare) return
    setPlaying(sim, false)
    seek(sim, apex.t)
    setPlayingState(false)
    setFinished(false)
  }

  const toggleOpt = (key: keyof DisplayOptions) => {
    setOpts((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const apexAvailable = ui.plan.apex !== null && ui.plan.apex.t <= ui.plan.duration + 1e-9 && !ui.compare
  const duration = durationOf(ui)
  const horizontal = ui.mode === 'horizontal'

  return (
    <div className="pm-app">
      <header className="pm-topbar">
        <div>
          <div className="pm-eyebrow">中学科学互动实验室 · 运动学 · 抛体运动模型</div>
          <h1>抛体运动：平抛与斜抛的统一观察</h1>
          <p className="pm-intro">
            水平方向做匀速直线运动，竖直方向做匀变速直线运动，两个分运动同时开始、同时结束。
            同一画面展示真实轨迹、速度分解、重力加速度与同步分运动。
          </p>
        </div>
        <div className="pm-formula">
          <span>x = v₀cosθ · t</span>
          <span>y = h + v₀sinθ · t − ½gt²</span>
          <span>vx = v₀cosθ，vy = v₀sinθ − gt</span>
        </div>
      </header>

      <div className="pm-toolbar">
        <div className="pm-mode-switch" role="group" aria-label="运动模式">
          <button
            type="button"
            data-pm-mode="horizontal"
            className={`pm-mode-btn ${horizontal ? 'active' : ''}`}
            aria-pressed={horizontal}
            onClick={() => handleMode('horizontal')}
          >
            平抛运动 <small>θ = 0°</small>
          </button>
          <button
            type="button"
            data-pm-mode="oblique"
            className={`pm-mode-btn ${!horizontal ? 'active' : ''}`}
            aria-pressed={!horizontal}
            onClick={() => handleMode('oblique')}
          >
            斜抛运动 <small>0° ~ 90°</small>
          </button>
        </div>
        <div className="pm-preset-bar" role="group" aria-label="典型教学情景">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-pm-preset={p.id}
              className={`pm-preset-btn ${ui.preset === p.id ? 'active' : ''}`}
              onClick={() => handlePreset(p.id)}
            >
              <strong>{p.name}</strong>
              <span>{p.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <main className="pm-layout" data-pm-compare={ui.compare ? 'true' : 'false'}>
        <div className="pm-main-pane">
          <section className="pm-card pm-stage-card">
            <div className="pm-card-head">
              <h2>抛体运动主观察区</h2>
              <div className="pm-head-meta">
                <span className="pm-badge" data-pm-status={playing ? 'playing' : finished ? 'finished' : 'idle'}>
                  <span ref={statusTextRef}>已暂停</span>
                </span>
                {ui.compare ? (
                  <span className="pm-legend-inline" data-pm-compare-legend>
                    {ui.compareTrajectories.map((item) => (
                      <em key={item.angleDeg}><i style={{ background: item.color }} />{item.angleDeg}°</em>
                    ))}
                  </span>
                ) : (
                  <span className="pm-legend-inline">
                    <em><i style={{ background: PALETTE.x }} />vx</em>
                    <em><i style={{ background: PALETTE.y }} />vy</em>
                    <em><i style={{ background: PALETTE.resultant }} />v</em>
                    <em><i style={{ background: PALETTE.gravity }} />g（独立比例尺）</em>
                  </span>
                )}
              </div>
            </div>
            <canvas ref={stageRef} className="pm-canvas pm-stage-canvas" data-pm="stage" aria-label="抛体运动主观察区" />
          </section>

          <section className="pm-playbar" data-pm="playbar" aria-label="播放控制栏">
            <div className="pm-playbar-row">
              <button
                type="button"
                className="pm-btn primary"
                data-pm-action="toggle"
                disabled={zeroDuration}
                onClick={handleToggle}
              >
                {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
              </button>
              <button type="button" className="pm-btn" data-pm-action="step" disabled={zeroDuration} onClick={handleStep}>
                ⏭ 单步 +0.1s
              </button>
              <button type="button" className="pm-btn" data-pm-action="reset" onClick={handleReset}>
                ↺ 重置进度
              </button>
              <button
                type="button"
                className="pm-btn"
                data-pm-action="apex"
                disabled={!apexAvailable}
                onClick={handleApexJump}
              >
                ⌃ 跳至最高点
              </button>
              <div className="pm-playbar-time">
                <span>当前时间</span>
                <strong ref={timeValueRef}>0.00 s</strong>
                <small>{duration > 1e-9 ? `总时长 ${duration.toFixed(2)} s` : '零时长'}</small>
              </div>
              <div className="pm-speed-group" role="group" aria-label="播放倍速">
                {SPEED_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`pm-speed-btn ${speed === s ? 'active' : ''}`}
                    data-pm-speed={s}
                    onClick={() => handleSpeed(s)}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
            <div className="pm-playbar-seek">
              <input
                id="pm-time-slider"
                ref={timeSliderRef}
                className="pm-time-slider"
                type="range"
                min={0}
                max={Math.max(duration, 0.01)}
                step="any"
                defaultValue={0}
                disabled={zeroDuration}
                aria-label="时间进度滑块"
                onChange={(e) => handleSeek(Number(e.target.value))}
              />
            </div>
          </section>
        </div>

        <div className="pm-side-pane">
          <section className="pm-card pm-comp-card" data-pm="comp-x" data-pm-comp={ui.compare ? 'compare' : 'single'}>
            <div className="pm-card-head">
              <h2>{ui.compare ? '水平分运动对比' : '水平分运动'}</h2>
              <span className="pm-card-sub">
                {ui.compare ? '30° / 45° / 60° · 统一水平比例尺' : '匀速直线运动 · 与主场景同一时刻'}
              </span>
            </div>
            <canvas ref={compXRef} className="pm-canvas pm-comp-canvas" aria-label={ui.compare ? '三角度水平分运动对比观察区' : '水平分运动观察区'} />
          </section>
          <section className="pm-card pm-comp-card" data-pm="comp-y" data-pm-comp={ui.compare ? 'compare' : 'single'}>
            <div className="pm-card-head">
              <h2>{ui.compare ? '竖直分运动对比' : '竖直分运动'}</h2>
              <span className="pm-card-sub">
                {ui.compare ? '30° / 45° / 60° · 统一竖直比例尺' : '匀变速直线运动 · ay = −g'}
              </span>
            </div>
            <canvas ref={compYRef} className="pm-canvas pm-comp-canvas" aria-label={ui.compare ? '三角度竖直分运动对比观察区' : '竖直分运动观察区'} />
          </section>
        </div>

        <section className="pm-card pm-params-card" data-pm="params">
          <div className="pm-card-head">
            <h2>实验参数</h2>
            <span className="pm-card-sub">
              总运动时间 {fmt(ui.plan.landingTime)} s · 水平射程 {fmt(ui.plan.range, 1)} m
              {ui.plan.equalHeightApplicable ? ` · 等高射程 ${fmt(ui.plan.equalHeightRange, 1)} m` : ' · 非等高，不使用等高射程公式'}
            </span>
          </div>
          <div className="pm-params-grid">
            <ParamField label="初速度" symbol="v₀" unit="m/s" value={ui.params.v0}
              min={UI_LIMITS.v0.min} max={UI_LIMITS.v0.max} step={UI_LIMITS.v0.step} decimals={1}
              accent={PALETTE.resultant} onApply={(v) => handleParam({ v0: v })} />
            <ParamField label="发射角（水平向上）" symbol="θ" unit="°" value={ui.params.angleDeg}
              min={UI_LIMITS.angleDeg.min} max={UI_LIMITS.angleDeg.max} step={UI_LIMITS.angleDeg.step} decimals={0}
              accent={PALETTE.apex} disabled={horizontal}
              hint={horizontal ? '平抛模式固定 θ = 0°' : '0° 退化为平抛，90° 为竖直上抛'}
              onApply={(v) => handleParam({ angleDeg: v }, true)} />
            <ParamField label="初始高度" symbol="h" unit="m" value={ui.params.h}
              min={UI_LIMITS.h.min} max={UI_LIMITS.h.max} step={UI_LIMITS.h.step} decimals={1}
              accent={PALETTE.y} onApply={(v) => handleParam({ h: v })} />
            <ParamField label="重力加速度" symbol="g" unit="m/s²" value={ui.params.g}
              min={UI_LIMITS.g.min} max={UI_LIMITS.g.max} step={UI_LIMITS.g.step} decimals={1}
              accent={PALETTE.gravity} onApply={(v) => handleParam({ g: v })} />
          </div>
          <div className="pm-params-foot">
            <button type="button" className="pm-btn subtle" data-pm-action="restore" onClick={handleRestoreDefaults}>
              恢复默认参数（v₀=20，θ=45°，h=20，g=9.8）
            </button>
          </div>
        </section>

        <section className="pm-card pm-readout-card" data-pm="readouts">
          <div className="pm-card-head">
            <h2>实时物理量读数</h2>
            <div className="pm-readout-actions">
              <label className="pm-toggle"><input type="checkbox" checked={opts.vectors} onChange={() => toggleOpt('vectors')} />合速度矢量</label>
              <label className="pm-toggle"><input type="checkbox" checked={opts.components} onChange={() => toggleOpt('components')} />速度分解</label>
              <label className="pm-toggle"><input type="checkbox" checked={opts.gravity} onChange={() => toggleOpt('gravity')} />重力加速度</label>
              <label className="pm-toggle"><input type="checkbox" checked={opts.projections} onChange={() => toggleOpt('projections')} />投影辅助线</label>
              <label className="pm-toggle"><input type="checkbox" checked={opts.equalMarks} onChange={() => toggleOpt('equalMarks')} />等时间位置点</label>
            </div>
          </div>
          <div className="pm-readouts">
            <div className="pm-readout"><span>运动时间 t</span><strong><span ref={tTextRef}>0.00</span> <small>s</small></strong></div>
            <div className="pm-readout accent-x"><span>水平位置 x</span><strong><span ref={xTextRef}>0.00</span> <small>m</small></strong></div>
            <div className="pm-readout accent-y"><span>离地高度 y</span><strong><span ref={yTextRef}>0.00</span> <small>m</small></strong></div>
            <div className="pm-readout accent-y"><span>相对发射点 Δy</span><strong><span ref={dyTextRef}>0.00</span> <small>m</small></strong></div>
            <div className="pm-readout accent-x"><span>水平速度 vx</span><strong><span ref={vxTextRef}>0.00</span> <small>m/s</small></strong></div>
            <div className="pm-readout accent-y"><span>竖直速度 vy</span><strong><span ref={vyTextRef}>0.00</span> <small>m/s</small></strong></div>
            <div className="pm-readout accent-resultant"><span>合速度 v</span><strong><span ref={speedTextRef}>0.00</span> <small>m/s</small></strong></div>
            <div className="pm-readout accent-x"><span>水平加速度 ax</span><strong><span ref={axTextRef}>0.00</span> <small>m/s²</small></strong></div>
            <div className="pm-readout accent-y"><span>竖直加速度 ay</span><strong><span ref={ayTextRef}>0.00</span> <small>m/s²</small></strong></div>
            <div className="pm-readout"><span>总运动时间</span><strong>{fmt(ui.plan.landingTime)} <small>s</small></strong></div>
            <div className="pm-readout accent-x"><span>落地水平距离 L</span><strong>{fmt(ui.plan.range, 1)} <small>m</small></strong></div>
            <div className="pm-readout accent-y"><span>最高点离地高度</span><strong>{fmt(ui.plan.apex?.y ?? null, 1)} <small>m</small></strong></div>
          </div>
          <p className="pm-note">
            y 为相对地面的竖直高度，Δy 为相对发射点的竖直位移；重力加速度矢量使用独立显示比例尺，不能与速度箭头长度直接比较。
          </p>
        </section>

        <section className="pm-card pm-chart-card" data-pm="charts">
          <div className="pm-card-head">
            <h2>运动图像</h2>
            <div className="pm-chart-tabs" role="tablist" aria-label="图像类型">
              {CHART_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={chartKey === tab.key}
                  data-pm-chart={tab.key}
                  className={`pm-chart-tab ${chartKey === tab.key ? 'active' : ''}`}
                  onClick={() => setChartKey(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <canvas ref={chartRef} className="pm-canvas pm-chart-canvas" data-pm="chart" aria-label="运动时间图像" />
        </section>

        {ui.compare && (
          <section className="pm-card pm-compare-card" data-pm="compare-card">
            <div className="pm-card-head">
              <h2>发射角对比（30° / 45° / 60°）</h2>
              <span className="pm-card-sub">相同 v₀ = {ui.params.v0.toFixed(1)} m/s、h = {ui.params.h.toFixed(1)} m、g = {ui.params.g.toFixed(1)} m/s²</span>
            </div>
            <div className="pm-compare-table">
              {ui.compareTrajectories.map((item) => (
                <div key={item.angleDeg} className="pm-compare-item" style={{ '--cmp-color': item.color } as CSSProperties}>
                  <strong><i /> {item.angleDeg}°</strong>
                  <span>飞行时间 {fmt(item.plan.landingTime)} s</span>
                  <span>最大高度 {fmt(item.plan.apex?.y ?? item.plan.params.h, 1)} m</span>
                  <span>水平射程 {fmt(item.plan.range, 1)} m</span>
                </div>
              ))}
            </div>
            <p className="pm-note">
              {ui.params.h === 0
                ? '在忽略空气阻力、发射点与落地点等高（h = 0）、初速度相同的条件下，45° 发射的水平射程最大；30° 与 60° 射程相同。'
                : '当前 h ≠ 0，发射点与落地点不等高：等高射程公式 R = v₀²sin(2θ)/g 及「45° 射程最大」的结论均不适用，请直接比较三条轨迹的实际落地距离。'}
            </p>
          </section>
        )}
      </main>
    </div>
  )
}
