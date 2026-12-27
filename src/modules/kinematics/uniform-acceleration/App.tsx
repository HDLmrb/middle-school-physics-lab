import { useEffect, useRef, useState } from 'react'
import './App.css'
import ParamControl from './components/ParamControl'
import PresetBar, { PRESETS, type Preset } from './components/PresetBar'
import { drawMotionChart } from './draw/charts'
import { drawStage } from './draw/stage'
import {
  DEFAULT_PARAMS,
  LIMITS,
  displacement,
  sampleSeries,
  stateAt,
  turningTime,
  velocity,
  type MotionParams,
  type MotionSeries,
} from './physics'
import {
  SPEED_OPTIONS,
  advance,
  createSim,
  seek,
  setPlaying,
  stepBy,
  type Sim,
} from './simulation'
import {
  CAR_LENGTH_M,
  approachRange,
  expandToContain,
  targetRange,
  type ViewRange,
} from './view'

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

export default function App() {
  const [params, setParams] = useState<MotionParams>(DEFAULT_PARAMS)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [presetId, setPresetId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [jumpText, setJumpText] = useState('')
  const [jumpError, setJumpError] = useState<string | null>(null)

  // 高频状态放在 ref：仿真时钟、标尺显示范围、图像采样序列
  const simRef = useRef<Sim>(createSim(DEFAULT_PARAMS))
  const rangeRef = useRef<ViewRange>(targetRange(DEFAULT_PARAMS))
  const targetRef = useRef<ViewRange>(targetRange(DEFAULT_PARAMS))
  const seriesRef = useRef<MotionSeries>(sampleSeries(DEFAULT_PARAMS))

  const stageRef = useRef<HTMLCanvasElement>(null)
  const sChartRef = useRef<HTMLCanvasElement>(null)
  const vChartRef = useRef<HTMLCanvasElement>(null)
  const aChartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const vTextRef = useRef<HTMLSpanElement>(null)
  const sTextRef = useRef<HTMLSpanElement>(null)
  const pathTextRef = useRef<HTMLSpanElement>(null)
  const tInputRef = useRef<HTMLInputElement>(null)
  const tValueRef = useRef<HTMLSpanElement>(null)

  // 唯一的动画循环：挂载时启动一次，卸载时销毁
  useEffect(() => {
    let raf = 0

    const renderFrame = () => {
      const sim = simRef.current
      const state = stateAt(sim.params, sim.t)

      // 标尺范围：目标范围在参数应用时确定；运动中保持稳定，仅在越界时平滑扩展
      let range = approachRange(rangeRef.current, targetRef.current)
      range = expandToContain(range, state.s, CAR_LENGTH_M / 2)
      rangeRef.current = range

      const stage = prepareCanvas(stageRef.current)
      if (stage) drawStage(stage.ctx, stage.width, stage.height, state, range)

      const series = seriesRef.current
      const sChart = prepareCanvas(sChartRef.current)
      if (sChart) drawMotionChart(sChart.ctx, sChart.width, sChart.height, series, state, 's')
      const vChart = prepareCanvas(vChartRef.current)
      if (vChart) drawMotionChart(vChart.ctx, vChart.width, vChart.height, series, state, 'v')
      const aChart = prepareCanvas(aChartRef.current)
      if (aChart) drawMotionChart(aChart.ctx, aChart.width, aChart.height, series, state, 'a')

      setText(tTextRef.current, state.t.toFixed(2))
      setText(vTextRef.current, state.v.toFixed(2))
      setText(sTextRef.current, state.s.toFixed(2))
      setText(pathTextRef.current, state.path.toFixed(2))
      setText(tValueRef.current, `${state.t.toFixed(2)} s`)

      const input = tInputRef.current
      if (input && Number(input.value) !== Number(state.t.toFixed(2))) {
        input.value = String(state.t)
        input.style.setProperty('--fill', `${(state.t / sim.params.duration) * 100}%`)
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

  /** 统一应用参数：暂停并回到起点，动画、读数、标尺与三张图像使用同一份新参数 */
  const applyParams = (next: MotionParams, source: 'slider' | 'input' | 'preset' | 'reset') => {
    const sim = simRef.current
    sim.params = { ...next }
    sim.t = 0
    setPlaying(sim, false)
    seriesRef.current = sampleSeries(next)
    targetRef.current = targetRange(next)
    setParams(next)
    setPlayingState(false)
    setFinished(false)
    if (source === 'preset') setNotice('已载入预设，实验回到起点（t = 0），点击播放开始')
    else if (source === 'reset') setNotice('已重置为初始状态')
    else setNotice('参数已更新，实验回到起点（t = 0），点击播放开始')
  }

  const handleToggle = () => {
    const sim = simRef.current
    if (!sim.playing && sim.t >= sim.params.duration) sim.t = 0
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
    setNotice(null)
  }

  const handleReset = () => {
    setPresetId(null)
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
    const { duration } = simRef.current.params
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

  const handlePreset = (preset: Preset) => {
    setPresetId(preset.id)
    applyParams(preset.params, 'preset')
  }

  const matchPreset = PRESETS.find(
    (p) => p.params.v0 === params.v0 && p.params.a === params.a && p.params.duration === params.duration,
  )

  const turn = turningTime(params)
  const vEnd = velocity(params, params.duration)
  const sEnd = displacement(params, params.duration)

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="eyebrow">中学物理互动实验室 · V2.0</div>
          <h1>匀变速直线运动</h1>
        </div>
        <div className="formula">
          <span>v = v₀ + a·t</span>
          <span>s = v₀·t + ½·a·t²</span>
        </div>
      </header>

      <main className="layout">
        <section className="card stage-card">
          <div className="card-head">
            <h2>运动轨道</h2>
            <span className="badge">
              {playing ? '播放中' : finished ? '已到达终点' : '已暂停'}
            </span>
          </div>

          <canvas ref={stageRef} className="stage-canvas" aria-label="小车运动动画" />

          <div className="readouts" aria-live="off">
            <div className="readout">
              <span className="readout-label">仿真时间 t</span>
              <strong>
                <span ref={tTextRef}>0.00</span> <small>s</small>
              </strong>
            </div>
            <div className="readout">
              <span className="readout-label">初速度 v₀</span>
              <strong>
                {params.v0.toFixed(2)} <small>m/s</small>
              </strong>
            </div>
            <div className="readout accent-blue">
              <span className="readout-label">当前速度 v</span>
              <strong>
                <span ref={vTextRef}>0.00</span> <small>m/s</small>
              </strong>
            </div>
            <div className="readout accent-amber">
              <span className="readout-label">当前位移 s</span>
              <strong>
                <span ref={sTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="readout accent-green">
              <span className="readout-label">当前加速度 a</span>
              <strong>
                {params.a.toFixed(2)} <small>m/s²</small>
              </strong>
            </div>
            <div className="readout">
              <span className="readout-label">累计路程</span>
              <strong>
                <span ref={pathTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
          </div>

          <div className="controls">
            <button type="button" className="btn primary" onClick={handleToggle}>
              {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
            </button>
            <button type="button" className="btn" onClick={handleReset}>
              ↺ 重置
            </button>
            <div className="step-group" role="group" aria-label="单步控制">
              <button type="button" className="btn step" onClick={() => handleStep(-STEP_DELTA)}>
                ⟲ 后退 {STEP_DELTA}s
              </button>
              <button type="button" className="btn step" onClick={() => handleStep(STEP_DELTA)}>
                前进 {STEP_DELTA}s ⟳
              </button>
            </div>
            <div className="speed-group" role="group" aria-label="仿真倍速">
              {SPEED_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`speed-btn ${speed === s ? 'active' : ''}`}
                  onClick={() => handleSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="time-control">
            <label className="time-label" htmlFor="time-slider">
              当前时刻 <strong ref={tValueRef}>0.00 s</strong>
            </label>
            <input
              id="time-slider"
              ref={tInputRef}
              className="time-slider"
              type="range"
              min={0}
              max={params.duration}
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
            <div className="jump">
              <input
                className={`jump-input ${jumpError ? 'invalid' : ''}`}
                type="text"
                placeholder={`0 ~ ${params.duration}`}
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
              <span className="param-unit">s</span>
              <button type="button" className="btn small" onClick={handleJump}>
                跳转
              </button>
            </div>
          </div>

          {jumpError && (
            <p className="param-error" role="alert">
              {jumpError}
            </p>
          )}
          {notice && <p className="notice">{notice}</p>}
        </section>

        <aside className="card params-card">
          <div className="card-head">
            <h2>实验参数</h2>
          </div>
          <ParamControl
            label="初速度"
            symbol="v₀"
            unit="m/s"
            applied={params.v0}
            min={LIMITS.v0.min}
            max={LIMITS.v0.max}
            step={LIMITS.v0.step}
            decimals={2}
            accent="var(--blue)"
            onApply={(value) => {
              setPresetId(null)
              applyParams({ ...params, v0: value }, 'slider')
            }}
          />
          <ParamControl
            label="加速度"
            symbol="a"
            unit="m/s²"
            applied={params.a}
            min={LIMITS.a.min}
            max={LIMITS.a.max}
            step={LIMITS.a.step}
            decimals={2}
            accent="var(--green)"
            onApply={(value) => {
              setPresetId(null)
              applyParams({ ...params, a: value }, 'slider')
            }}
          />
          <ParamControl
            label="实验时间"
            symbol="T"
            unit="s"
            applied={params.duration}
            min={LIMITS.duration.min}
            max={LIMITS.duration.max}
            step={LIMITS.duration.step}
            decimals={1}
            accent="var(--amber)"
            onApply={(value) => {
              setPresetId(null)
              applyParams({ ...params, duration: value }, 'slider')
            }}
          />
          <div className="insight">
            <div className="insight-title">运动状态</div>
            <p>
              {params.a === 0
                ? '加速度为 0，小车做匀速直线运动。'
                : turn !== null
                  ? `小车在 t = ${turn.toFixed(2)} s 时速度减为零并反向。`
                  : params.a > 0
                    ? '速度与加速度同向，小车持续加速。'
                    : '小车沿当前方向减速运动。'}
            </p>
            <p>
              在 {params.duration} s 内：末速度 {vEnd.toFixed(2)} m/s，总位移 {sEnd.toFixed(2)} m。
            </p>
          </div>
        </aside>

        <section className="card charts-card">
          <div className="card-head">
            <h2>运动学图像联动</h2>
            <span className="chart-legend">三条曲线共用同一套仿真时间与物理数据</span>
          </div>
          <div className="charts-grid">
            <canvas ref={sChartRef} className="chart-canvas" aria-label="位移时间图像" />
            <canvas ref={vChartRef} className="chart-canvas" aria-label="速度时间图像" />
            <canvas ref={aChartRef} className="chart-canvas" aria-label="加速度时间图像" />
          </div>
        </section>

        <PresetBar activeId={matchPreset?.id ?? presetId} onSelect={handlePreset} />
      </main>
    </div>
  )
}
