import { useEffect, useRef, useState } from 'react'
import './App.css'
import ParamField from './components/ParamField'
import { drawMotionChart } from './draw/charts'
import { drawStage } from './draw/stage'
import {
  buildPlan,
  DEFAULT_PARAMS,
  LIMITS,
  PRESETS,
  sampleSeries,
  stateAt,
  validateParams,
  type MotionPlan,
  type MotionSeries,
  type PiecewiseParams,
  type StageSpec,
} from './physics'
import {
  advance,
  createSim,
  seek,
  setPlaying,
  SPEED_OPTIONS,
  STEP_DELTA,
  stepBy,
  type Sim,
} from './simulation'
import { approachRange, expandToContain, targetRange, type ViewRange } from './view'

const STAGE_HALF_WIDTH_M = 1.2

function cloneParams(p: PiecewiseParams): PiecewiseParams {
  return { s0: p.s0, v0: p.v0, stages: p.stages.map((st) => ({ ...st })) }
}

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

export default function App() {
  const initialPlan = buildPlan(DEFAULT_PARAMS)
  const [params, setParams] = useState<PiecewiseParams>(() => cloneParams(DEFAULT_PARAMS))
  const [plan, setPlan] = useState<MotionPlan>(initialPlan)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [presetId, setPresetId] = useState<string | null>('default')
  const [notice, setNotice] = useState<string | null>(null)
  const [jumpText, setJumpText] = useState('')
  const [jumpError, setJumpError] = useState<string | null>(null)

  // 高频状态放在 ref：动画、读数与三图共用同一时钟、同一物理预计算与同一采样序列
  const simRef = useRef<Sim>(createSim(initialPlan.duration))
  const planRef = useRef<MotionPlan>(initialPlan)
  const seriesRef = useRef<MotionSeries>(sampleSeries(initialPlan))
  const rangeRef = useRef<ViewRange>(targetRange(initialPlan))
  const targetRef = useRef<ViewRange>(targetRange(initialPlan))

  const stageCanvasRef = useRef<HTMLCanvasElement>(null)
  const sChartRef = useRef<HTMLCanvasElement>(null)
  const vChartRef = useRef<HTMLCanvasElement>(null)
  const aChartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const sTextRef = useRef<HTMLSpanElement>(null)
  const vTextRef = useRef<HTMLSpanElement>(null)
  const aTextRef = useRef<HTMLSpanElement>(null)
  const pathTextRef = useRef<HTMLSpanElement>(null)
  const stageTextRef = useRef<HTMLSpanElement>(null)
  const tValueRef = useRef<HTMLSpanElement>(null)
  const tInputRef = useRef<HTMLInputElement>(null)

  // 唯一 rAF 循环
  useEffect(() => {
    let raf = 0

    const renderFrame = () => {
      const sim = simRef.current
      const currentPlan = planRef.current
      const state = stateAt(currentPlan, sim.t)

      let range = approachRange(rangeRef.current, targetRef.current)
      range = expandToContain(range, state.s, STAGE_HALF_WIDTH_M)
      rangeRef.current = range

      const stage = prepareCanvas(stageCanvasRef.current)
      if (stage) drawStage(stage.ctx, stage.width, stage.height, currentPlan, state, range)

      const series = seriesRef.current
      const sChart = prepareCanvas(sChartRef.current)
      if (sChart) drawMotionChart(sChart.ctx, sChart.width, sChart.height, series, state, 's')
      const vChart = prepareCanvas(vChartRef.current)
      if (vChart) drawMotionChart(vChart.ctx, vChart.width, vChart.height, series, state, 'v')
      const aChart = prepareCanvas(aChartRef.current)
      if (aChart) drawMotionChart(aChart.ctx, aChart.width, aChart.height, series, state, 'a')

      setText(tTextRef.current, state.t.toFixed(2))
      setText(sTextRef.current, state.s.toFixed(2))
      setText(vTextRef.current, state.v.toFixed(2))
      setText(aTextRef.current, state.a.toFixed(2))
      setText(pathTextRef.current, state.path.toFixed(2))
      setText(stageTextRef.current, `阶段 ${state.stageIndex + 1} / ${currentPlan.stages.length}`)
      setText(tValueRef.current, `${state.t.toFixed(2)} s`)

      const input = tInputRef.current
      if (input && Number(input.value) !== Number(state.t.toFixed(2))) {
        input.value = String(state.t)
        input.style.setProperty('--fill', `${(state.t / currentPlan.duration) * 100}%`)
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

  /** 统一应用参数：暂停并回到起点，所有视图切换为同一份新计划 */
  const applyParams = (next: PiecewiseParams, source: 'param' | 'preset' | 'reset'): boolean => {
    const errors = validateParams(next)
    if (errors.length > 0) {
      setNotice(`参数未应用：${errors.join('；')}`)
      return false
    }
    const nextPlan = buildPlan(next)
    const nextSeries = sampleSeries(nextPlan)
    const nextRange = targetRange(nextPlan)
    planRef.current = nextPlan
    seriesRef.current = nextSeries
    targetRef.current = nextRange
    rangeRef.current = { ...nextRange }
    const sim = simRef.current
    sim.duration = nextPlan.duration
    sim.t = 0
    setPlaying(sim, false)
    setParams(cloneParams(nextPlan.params))
    setPlan(nextPlan)
    setPlayingState(false)
    setFinished(false)
    setNotice(
      source === 'preset'
        ? '已载入预设，实验回到起点（t = 0），点击播放开始'
        : source === 'reset'
          ? '已重置为默认参数'
          : '参数已更新，实验回到起点（t = 0），点击播放开始',
    )
    return true
  }

  const handleToggle = () => {
    const sim = simRef.current
    if (!sim.playing && sim.t >= sim.duration) sim.t = 0
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
    setNotice(null)
  }

  const handleReset = () => {
    setPresetId('default')
    setSpeedState(1)
    simRef.current.speed = 1
    setJumpText('')
    setJumpError(null)
    applyParams(DEFAULT_PARAMS, 'reset')
  }

  const handleStep = (delta: number) => {
    const sim = simRef.current
    setPlaying(sim, false)
    stepBy(sim, delta)
    setPlayingState(false)
    setFinished(false)
  }

  const handleJump = () => {
    const text = jumpText.trim()
    if (text === '' || !/^[+-]?\d*\.?\d+$/.test(text)) {
      setJumpError('请输入有效的时间数值')
      return
    }
    const value = Number(text)
    const { duration } = simRef.current
    if (value < 0 || value > duration) {
      setJumpError(`时间范围 0 ~ ${duration} s`)
      return
    }
    setJumpError(null)
    const sim = simRef.current
    setPlaying(sim, false)
    seek(sim, value)
    setPlayingState(false)
    setFinished(false)
    setNotice(`已跳转到 t = ${value} s`)
  }

  const handleSpeed = (value: number) => {
    simRef.current.speed = value
    setSpeedState(value)
  }

  const handlePreset = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) return
    setPresetId(id)
    applyParams(cloneParams(preset.params), 'preset')
  }

  const changeGlobal = (patch: Partial<Pick<PiecewiseParams, 's0' | 'v0'>>) => {
    setPresetId(null)
    applyParams({ ...params, ...patch }, 'param')
  }

  const resizeStages = (count: number) => {
    if (count < LIMITS.stageCount.min || count > LIMITS.stageCount.max) return
    const current = params.stages
    const next: StageSpec[] =
      current.length > count
        ? current.slice(0, count)
        : [
            ...current,
            ...Array.from({ length: count - current.length }, () => ({ a: 0, duration: 3 })),
          ]
    setPresetId(null)
    applyParams({ ...params, stages: next }, 'param')
  }

  const updateStage = (index: number, patch: Partial<StageSpec>) => {
    const next = params.stages.map((st, i) => (i === index ? { ...st, ...patch } : st))
    setPresetId(null)
    applyParams({ ...params, stages: next }, 'param')
  }

  return (
    <div className="pa-app">
      <header className="pa-topbar">
        <div>
          <div className="pa-eyebrow">中学科学互动实验室 · 运动学</div>
          <h1 className="pa-title">分阶段变加速直线运动</h1>
        </div>
        <div className="pa-formula">
          <span>v = vₖ + aₖ·τ</span>
          <span>s = sₖ + vₖ·τ + ½·aₖ·τ²</span>
        </div>
      </header>

      <main className="pa-layout">
        <section className="pa-card pa-stage-card">
          <div className="pa-card-head">
            <h2 className="pa-card-title">运动轨道</h2>
            <div className="pa-head-meta">
              <span className="pa-badge" ref={stageTextRef}>
                阶段 1 / {plan.stages.length}
              </span>
              <span className="pa-badge">
                {playing ? '播放中' : finished ? '已到达终点' : '已暂停'}
              </span>
            </div>
          </div>

          <canvas ref={stageCanvasRef} className="pa-stage-canvas" aria-label="小车运动动画" />

          <div className="pa-readouts" aria-live="off">
            <div className="pa-readout">
              <span className="pa-readout-label">仿真时间 t</span>
              <strong>
                <span ref={tTextRef}>0.00</span> <small>s</small>
              </strong>
            </div>
            <div className="pa-readout">
              <span className="pa-readout-label">初始位置 s₀</span>
              <strong>
                {params.s0.toFixed(2)} <small>m</small>
              </strong>
            </div>
            <div className="pa-readout">
              <span className="pa-readout-label">初始速度 v₀</span>
              <strong>
                {params.v0.toFixed(2)} <small>m/s</small>
              </strong>
            </div>
            <div className="pa-readout accent-amber">
              <span className="pa-readout-label">当前位置 s</span>
              <strong>
                <span ref={sTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="pa-readout accent-blue">
              <span className="pa-readout-label">当前速度 v</span>
              <strong>
                <span ref={vTextRef}>0.00</span> <small>m/s</small>
              </strong>
            </div>
            <div className="pa-readout accent-green">
              <span className="pa-readout-label">当前加速度 a</span>
              <strong>
                <span ref={aTextRef}>{plan.stages[0].a.toFixed(2)}</span> <small>m/s²</small>
              </strong>
            </div>
            <div className="pa-readout">
              <span className="pa-readout-label">累计路程</span>
              <strong>
                <span ref={pathTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
          </div>

          <div className="pa-controls">
            <button type="button" className="pa-btn primary" onClick={handleToggle}>
              {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
            </button>
            <button type="button" className="pa-btn" onClick={handleReset}>
              ↺ 重置
            </button>
            <div className="pa-step-group" role="group" aria-label="单步控制">
              <button type="button" className="pa-btn step" onClick={() => handleStep(-STEP_DELTA)}>
                ⟲ 后退 {STEP_DELTA}s
              </button>
              <button type="button" className="pa-btn step" onClick={() => handleStep(STEP_DELTA)}>
                前进 {STEP_DELTA}s ⟳
              </button>
            </div>
            <div className="pa-speed-group" role="group" aria-label="仿真倍速">
              {SPEED_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`pa-speed-btn ${speed === s ? 'active' : ''}`}
                  onClick={() => handleSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="pa-time-control">
            <label className="pa-time-label" htmlFor="pa-time-slider">
              当前时刻 <strong ref={tValueRef}>0.00 s</strong>
              <span className="pa-time-total"> / {plan.duration.toFixed(2)} s</span>
            </label>
            <input
              id="pa-time-slider"
              ref={tInputRef}
              className="pa-time-slider"
              type="range"
              min={0}
              max={plan.duration}
              step={0.05}
              defaultValue={0}
              onChange={(e) => {
                const sim = simRef.current
                setPlaying(sim, false)
                seek(sim, Number(e.target.value))
                setPlayingState(false)
                setFinished(false)
              }}
              aria-label="当前时刻滑块"
            />
            <div className="pa-jump">
              <input
                className={`pa-jump-input ${jumpError ? 'invalid' : ''}`}
                type="text"
                inputMode="decimal"
                placeholder={`0 ~ ${plan.duration.toFixed(2)}`}
                value={jumpText}
                onChange={(e) => {
                  setJumpText(e.target.value)
                  if (jumpError) setJumpError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJump()
                }}
                aria-label="跳转到指定时间"
              />
              <span className="pa-unit">s</span>
              <button type="button" className="pa-btn small" onClick={handleJump}>
                跳转
              </button>
            </div>
          </div>

          {jumpError && (
            <p className="pa-error" role="alert">
              {jumpError}
            </p>
          )}
          {notice && <p className="pa-notice">{notice}</p>}
        </section>

        <aside className="pa-card pa-params-card">
          <div className="pa-card-head">
            <h2 className="pa-card-title">实验参数</h2>
            <span className="pa-card-sub">总时长 {plan.duration.toFixed(2)} s</span>
          </div>

          <ParamField
            fieldId="pa-input-s0"
            label="初始位置"
            symbol="s₀"
            unit="m"
            applied={params.s0}
            min={LIMITS.s0.min}
            max={LIMITS.s0.max}
            step={LIMITS.s0.step}
            decimals={1}
            accent="var(--amber)"
            onApply={(value) => changeGlobal({ s0: value })}
          />
          <ParamField
            fieldId="pa-input-v0"
            label="初始速度"
            symbol="v₀"
            unit="m/s"
            applied={params.v0}
            min={LIMITS.v0.min}
            max={LIMITS.v0.max}
            step={LIMITS.v0.step}
            decimals={1}
            accent="var(--blue)"
            onApply={(value) => changeGlobal({ v0: value })}
          />

          <div className="pa-stage-count">
            <span className="pa-field-label">
              阶段数量 <span className="pa-field-symbol">N</span>
            </span>
            <div className="pa-count-group" role="group" aria-label="阶段数量">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`pa-count-btn ${plan.stages.length === n ? 'active' : ''}`}
                  onClick={() => resizeStages(n)}
                >
                  {n} 段
                </button>
              ))}
            </div>
          </div>

          <div className="pa-stage-list">
            {plan.stages.map((st, i) => {
              const endState = stateAt(plan, st.t1)
              return (
                <div className="pa-stage-item" key={i}>
                  <div className="pa-stage-item-head">
                    <span className="pa-stage-index">阶段 {i + 1}</span>
                    <span className="pa-stage-interval">
                      {st.t0.toFixed(1)} ~ {st.t1.toFixed(1)} s
                    </span>
                  </div>
                  <ParamField
                    fieldId={`pa-input-a-${i}`}
                    label="加速度"
                    symbol={`a${i + 1}`}
                    unit="m/s²"
                    applied={st.a}
                    min={LIMITS.a.min}
                    max={LIMITS.a.max}
                    step={LIMITS.a.step}
                    decimals={1}
                    accent="var(--green)"
                    onApply={(value) => updateStage(i, { a: value })}
                  />
                  <ParamField
                    fieldId={`pa-input-d-${i}`}
                    label="持续时间"
                    symbol={`Δt${i + 1}`}
                    unit="s"
                    applied={st.duration}
                    min={LIMITS.duration.min}
                    max={LIMITS.duration.max}
                    step={LIMITS.duration.step}
                    decimals={1}
                    accent="var(--amber)"
                    onApply={(value) => updateStage(i, { duration: value })}
                  />
                  <div className="pa-stage-end">
                    阶段末：s = {endState.s.toFixed(2)} m，v = {endState.v.toFixed(2)} m/s
                  </div>
                </div>
              )
            })}
          </div>
        </aside>

        <section className="pa-card pa-charts-card">
          <div className="pa-card-head">
            <h2 className="pa-card-title">运动学图像联动</h2>
            <span className="pa-card-sub">三图与动画共用同一解析计算与仿真时间 · 虚线为阶段边界</span>
          </div>
          <div className="pa-charts-grid">
            <canvas ref={sChartRef} className="pa-chart-canvas" aria-label="位置时间图像" />
            <canvas ref={vChartRef} className="pa-chart-canvas" aria-label="速度时间图像" />
            <canvas ref={aChartRef} className="pa-chart-canvas" aria-label="加速度时间图像" />
          </div>
        </section>

        <div className="pa-presets" role="group" aria-label="典型实验预设">
          <span className="pa-presets-title">典型实验</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`pa-preset-btn ${presetId === preset.id ? 'active' : ''}`}
              onClick={() => handlePreset(preset.id)}
              title={preset.desc}
            >
              <span className="pa-preset-name">{preset.name}</span>
              <span className="pa-preset-desc">{preset.desc}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  )
}
