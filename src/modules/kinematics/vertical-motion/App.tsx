import { useEffect, useRef, useState } from 'react'
import './App.css'
import ParamField from './components/ParamField'
import { drawVerticalChart } from './draw/charts'
import { drawVerticalStage } from './draw/stage'
import {
  buildPlan,
  DEFAULT_PARAMS,
  LIMITS,
  sampleSeries,
  SCENARIOS,
  stateAt,
  validateParams,
  type VerticalParams,
  type VerticalPlan,
  type VerticalScenario,
  type VerticalSeries,
} from './physics'
import {
  advance,
  createSim,
  seek,
  setPlaying,
  SPEED_OPTIONS,
  stepBy,
  type Sim,
} from './simulation'

function prepareCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) return null
  const dpr = window.devicePixelRatio || 1
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  if (cssW === 0 || cssH === 0) return null
  const targetW = Math.round(cssW * dpr)
  const targetH = Math.round(cssH * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { ctx, width: cssW, height: cssH }
}

function setText(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
}

const STEP_DELTA = 0.1

function v0Range(scenario: VerticalScenario): { min: number; max: number; disabled: boolean } {
  if (scenario === 'free-fall') return { min: 0, max: 0, disabled: true }
  if (scenario === 'upward') return { min: 0.5, max: LIMITS.v0.max, disabled: false }
  return { min: LIMITS.v0.min, max: -0.5, disabled: false }
}

export default function App() {
  const initialPlan = buildPlan(DEFAULT_PARAMS)
  const [params, setParams] = useState<VerticalParams>(DEFAULT_PARAMS)
  const [plan, setPlan] = useState<VerticalPlan>(initialPlan)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [notice, setNotice] = useState<string | null>(null)
  const [jumpText, setJumpText] = useState('')
  const [jumpError, setJumpError] = useState<string | null>(null)

  // 高频状态放在 ref：动画、读数与三图共用唯一时钟与同一采样序列
  const simRef = useRef<Sim>(createSim(initialPlan))
  const seriesRef = useRef<VerticalSeries>(sampleSeries(initialPlan))

  const stageRef = useRef<HTMLCanvasElement>(null)
  const sChartRef = useRef<HTMLCanvasElement>(null)
  const vChartRef = useRef<HTMLCanvasElement>(null)
  const aChartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const hTextRef = useRef<HTMLSpanElement>(null)
  const sTextRef = useRef<HTMLSpanElement>(null)
  const vTextRef = useRef<HTMLSpanElement>(null)
  const aTextRef = useRef<HTMLSpanElement>(null)
  const dirTextRef = useRef<HTMLSpanElement>(null)
  const tValueRef = useRef<HTMLSpanElement>(null)
  const tInputRef = useRef<HTMLInputElement>(null)

  // 单一 rAF 循环
  useEffect(() => {
    let raf = 0

    const renderFrame = () => {
      const sim = simRef.current
      const currentPlan = sim.plan
      const state = stateAt(currentPlan, sim.t)

      const stage = prepareCanvas(stageRef.current)
      if (stage) drawVerticalStage(stage.ctx, stage.width, stage.height, currentPlan, state)

      const series = seriesRef.current
      const sChart = prepareCanvas(sChartRef.current)
      if (sChart) drawVerticalChart(sChart.ctx, sChart.width, sChart.height, series, state, 's')
      const vChart = prepareCanvas(vChartRef.current)
      if (vChart) drawVerticalChart(vChart.ctx, vChart.width, vChart.height, series, state, 'v')
      const aChart = prepareCanvas(aChartRef.current)
      if (aChart) drawVerticalChart(aChart.ctx, aChart.width, aChart.height, series, state, 'a')

      setText(tTextRef.current, state.t.toFixed(2))
      setText(hTextRef.current, state.h.toFixed(2))
      setText(sTextRef.current, state.s.toFixed(2))
      setText(vTextRef.current, Math.abs(state.v).toFixed(2))
      setText(aTextRef.current, state.a.toFixed(2))
      setText(
        dirTextRef.current,
        state.phase === 'landed'
          ? '已落地 · 仿真结束'
          : Math.abs(state.v) < 0.005
            ? '瞬时静止（最高点）'
            : state.v > 0
              ? '竖直向上'
              : '竖直向下',
      )
      setText(tValueRef.current, `${state.t.toFixed(2)} s`)

      const input = tInputRef.current
      if (input) {
        const target = String(Number(state.t.toFixed(2)))
        if (input.value !== target) input.value = target
        const pct = currentPlan.duration > 1e-9 ? (state.t / currentPlan.duration) * 100 : 100
        input.style.setProperty('--fill', `${pct}%`)
      }
    }

    const frame = (now: number) => {
      if (advance(simRef.current, now)) {
        setPlayingState(false)
        setFinished(true)
      }
      renderFrame()
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  /** 统一应用参数：重算阶段边界与落地时刻，并回到起点同步动画与三图 */
  const applyParams = (next: VerticalParams, source: 'param' | 'scenario' | 'reset') => {
    const errors = validateParams(next)
    if (errors.length > 0) {
      setNotice(`参数未应用：${errors.join('；')}`)
      return
    }
    const nextPlan = buildPlan(next)
    const nextSeries = sampleSeries(nextPlan)
    const sim = simRef.current
    sim.plan = nextPlan
    sim.t = 0
    setPlaying(sim, false)
    seriesRef.current = nextSeries
    setParams(next)
    setPlan(nextPlan)
    setPlayingState(false)
    setFinished(nextPlan.landedAtStart)
    setJumpError(null)
    setNotice(
      source === 'reset'
        ? '已重置为默认情景'
        : source === 'scenario'
          ? '已载入情景默认参数，实验回到起点（t = 0），点击播放开始'
          : '参数已更新，实验回到起点（t = 0），点击播放开始',
    )
  }

  const handleToggle = () => {
    const sim = simRef.current
    if (!sim.playing && sim.t >= sim.plan.duration) sim.t = 0
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
    setNotice(null)
  }

  const handleReset = () => {
    setSpeedState(1)
    simRef.current.speed = 1
    setJumpText('')
    applyParams(DEFAULT_PARAMS, 'reset')
  }

  const handleStep = (delta: number) => {
    const sim = simRef.current
    setPlaying(sim, false)
    stepBy(sim, delta)
    setPlayingState(false)
    setFinished(sim.t >= sim.plan.duration - 1e-9)
  }

  const handleJump = () => {
    const text = jumpText.trim()
    if (!/^[+-]?\d*\.?\d+$/.test(text)) {
      setJumpError('请输入有效的时间数值')
      return
    }
    const value = Number(text)
    const duration = simRef.current.plan.duration
    if (value < 0 || value > duration) {
      setJumpError(`时间范围 0 ~ ${duration.toFixed(2)} s`)
      return
    }
    setJumpError(null)
    const sim = simRef.current
    setPlaying(sim, false)
    seek(sim, value)
    setPlayingState(false)
    setFinished(sim.t >= duration - 1e-9)
    setNotice(`已跳转到 t = ${value} s`)
  }

  const handleSpeed = (value: number) => {
    simRef.current.speed = value
    setSpeedState(value)
  }

  const activeScenario = SCENARIOS.find((s) => s.id === params.scenario) ?? SCENARIOS[0]
  const v0RangeValue = v0Range(params.scenario)

  return (
    <div className="vm-app">
      <header className="vm-topbar">
        <div>
          <div className="vm-eyebrow">中学科学互动实验室 · 运动学 · 直线运动</div>
          <h1>竖直运动</h1>
        </div>
        <div className="vm-formula">
          <span>h(t) = h₀ + v₀t − ½gt²</span>
          <span>v(t) = v₀ − gt</span>
          <span>a = −g（向上为正）</span>
        </div>
      </header>

      <main className="vm-layout">
        <section className="vm-card vm-stage-card">
          <div className="vm-card-head">
            <h2>竖直运动观察区</h2>
            <div className="vm-head-meta">
              <span className="vm-badge" data-vm-status="phase">
                {playing ? '播放中' : finished ? '已落地 · 仿真结束' : '已暂停'}
              </span>
              <span className="vm-badge accent">{activeScenario.name}</span>
            </div>
          </div>

          <canvas ref={stageRef} className="vm-stage-canvas" aria-label="小球竖直运动动画" />
        </section>

        <section className="vm-card vm-control-card" aria-label="实时读数与播放控制">
          <div className="vm-readouts" aria-live="off">
            <div className="vm-readout">
              <span className="vm-readout-label">当前时间 t</span>
              <strong><span ref={tTextRef}>0.00</span> <small>s</small></strong>
            </div>
            <div className="vm-readout accent-amber">
              <span className="vm-readout-label">当前高度 h</span>
              <strong><span ref={hTextRef}>{params.h0.toFixed(2)}</span> <small>m</small></strong>
            </div>
            <div className="vm-readout accent-amber">
              <span className="vm-readout-label">位移 s（相对初始位置）</span>
              <strong><span ref={sTextRef}>0.00</span> <small>m</small></strong>
            </div>
            <div className="vm-readout accent-blue">
              <span className="vm-readout-label">速度大小 |v|</span>
              <strong><span ref={vTextRef}>{Math.abs(params.v0).toFixed(2)}</span> <small>m/s</small></strong>
            </div>
            <div className="vm-readout accent-blue">
              <span className="vm-readout-label">速度方向 / 状态</span>
              <strong className="vm-dir-text">
                <span ref={dirTextRef}>{params.v0 === 0 ? '瞬时静止' : params.v0 > 0 ? '竖直向上' : '竖直向下'}</span>
              </strong>
            </div>
            <div className="vm-readout accent-green">
              <span className="vm-readout-label">加速度 a</span>
              <strong><span ref={aTextRef}>{(-params.g).toFixed(2)}</span> <small>m/s²</small></strong>
            </div>
          </div>

          <div className="vm-controls">
            <button type="button" className="vm-btn primary" onClick={handleToggle}>
              {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
            </button>
            <button type="button" className="vm-btn" onClick={handleReset}>↺ 重置</button>
            <div className="vm-step-group" role="group" aria-label="单步控制">
              <button type="button" className="vm-btn step" onClick={() => handleStep(-STEP_DELTA)}>
                ⟲ 后退 {STEP_DELTA}s
              </button>
              <button type="button" className="vm-btn step" onClick={() => handleStep(STEP_DELTA)}>
                前进 {STEP_DELTA}s ⟳
              </button>
            </div>
            <div className="vm-speed-group" role="group" aria-label="仿真倍速">
              {SPEED_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`vm-speed-btn ${speed === s ? 'active' : ''}`}
                  onClick={() => handleSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="vm-time-control">
            <label className="vm-time-label" htmlFor="vm-time-slider">
              当前时刻 <strong ref={tValueRef}>0.00 s</strong>
            </label>
            <input
              id="vm-time-slider"
              ref={tInputRef}
              className="vm-time-slider"
              type="range"
              min={0}
              max={Math.max(plan.duration, 0.01)}
              step="any"
              defaultValue={0}
              aria-label="当前时刻滑块"
              onChange={(e) => {
                const sim = simRef.current
                setPlaying(sim, false)
                seek(sim, Number(e.target.value))
                setPlayingState(false)
                setFinished(sim.t >= sim.plan.duration - 1e-9)
              }}
            />
            <div className="vm-jump">
              <input
                className={`vm-jump-input ${jumpError ? 'invalid' : ''}`}
                type="text"
                placeholder={`0 ~ ${plan.duration.toFixed(2)}`}
                value={jumpText}
                aria-label="跳转到指定时间"
                onChange={(e) => {
                  setJumpText(e.target.value)
                  if (jumpError) setJumpError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJump()
                }}
              />
              <span className="vm-param-unit">s</span>
              <button type="button" className="vm-btn small" onClick={handleJump}>跳转</button>
            </div>
          </div>
          {jumpError && <p className="vm-param-error" role="alert">{jumpError}</p>}
          {notice && <p className="vm-notice">{notice}</p>}
        </section>

        <section className="vm-card vm-charts-card">
          <div className="vm-card-head">
            <h2>运动学图像联动</h2>
            <span className="vm-chart-legend">
              s = h − h₀，与高度 h 区分；落地竖线标示仿真结束
            </span>
          </div>
          <div className="vm-charts-grid">
            <canvas ref={sChartRef} className="vm-chart-canvas" aria-label="位移时间图像" />
            <canvas ref={vChartRef} className="vm-chart-canvas" aria-label="速度时间图像" />
            <canvas ref={aChartRef} className="vm-chart-canvas" aria-label="加速度时间图像" />
          </div>
        </section>

        <div className="vm-scenarios" role="group" aria-label="运动情景">
          <span className="vm-scenarios-title">典型情景</span>
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`vm-scenario-btn ${params.scenario === s.id ? 'active' : ''}`}
              onClick={() => applyParams({ ...s.params }, 'scenario')}
            >
              <span className="vm-scenario-name">{s.name}</span>
              <span className="vm-scenario-desc">{s.desc}</span>
            </button>
          ))}
        </div>

        <section className="vm-card vm-params-card">
          <div className="vm-card-head">
            <h2>实验参数与关键数据</h2>
            <span className="vm-card-sub">总时长 {plan.duration.toFixed(2)} s</span>
          </div>

          <div className="vm-params-grid">
            <ParamField
              label="初始高度"
              symbol="h₀"
              unit="m"
              value={params.h0}
              min={LIMITS.h0.min}
              max={LIMITS.h0.max}
              step={LIMITS.h0.step}
              decimals={1}
              accent="var(--amber)"
              onApply={(v) => applyParams({ ...params, h0: v }, 'param')}
            />
            <ParamField
              label="初速度（向上为正）"
              symbol="v₀"
              unit="m/s"
              value={params.v0}
              min={v0RangeValue.min}
              max={v0RangeValue.max}
              step={LIMITS.v0.step}
              decimals={1}
              accent="var(--blue)"
              disabled={v0RangeValue.disabled}
              hint={params.scenario === 'free-fall' ? '自由落体恒为 0' : undefined}
              onApply={(v) => applyParams({ ...params, v0: v }, 'param')}
            />
            <ParamField
              label="重力加速度大小"
              symbol="g"
              unit="m/s²"
              value={params.g}
              min={LIMITS.g.min}
              max={LIMITS.g.max}
              step={LIMITS.g.step}
              decimals={1}
              accent="var(--green)"
              onApply={(v) => applyParams({ ...params, g: v }, 'param')}
            />
          </div>

          <div className="vm-key-data" aria-label="关键时刻与关键位置">
            <div className="vm-key-item">
              <span>落地时间</span>
              <strong>{plan.tLand.toFixed(2)} <small>s</small></strong>
            </div>
            <div className="vm-key-item">
              <span>落地前速度</span>
              <strong>{plan.vLand.toFixed(2)} <small>m/s</small></strong>
            </div>
            <div className="vm-key-item">
              <span>落地位移 s</span>
              <strong>{plan.sLand.toFixed(2)} <small>m</small></strong>
            </div>
            {plan.tApex !== null && plan.hApex !== null ? (
              <>
                <div className="vm-key-item">
                  <span>到达最高点时间</span>
                  <strong>{plan.tApex.toFixed(2)} <small>s</small></strong>
                </div>
                <div className="vm-key-item accent">
                  <span>最高点高度 h</span>
                  <strong>{plan.hApex.toFixed(2)} <small>m</small></strong>
                </div>
              </>
            ) : (
              <div className="vm-key-item">
                <span>最高点</span>
                <strong>无上升段</strong>
              </div>
            )}
          </div>

          <div className="vm-knowledge" aria-label="竖直运动知识要点">
            <div className="vm-knowledge-title">知识要点</div>
            <p>统一取竖直向上为正方向。位移 s = h − h₀ 是相对初始位置的变化量，与高度 h 不同；加速度全程恒为 a = −g。</p>
            <p>自由落体 v₀ = 0；竖直上抛 v₀ &gt; 0，最高点速度为零但加速度仍为 −g；竖直下抛 v₀ &lt; 0，速度向下且大小持续增大。</p>
            <p>落地时刻取 h(t) = 0 的正根，到达地面后停止本次仿真，不模拟碰撞反弹；图中落地竖线区分运动过程与仿真结束状态。</p>
          </div>
        </section>
      </main>
    </div>
  )
}
