import { useEffect, useRef, useState } from 'react'
import './App.css'
import { drawChart, drawStage } from './draw'
import {
  A_MAX,
  A_MIN,
  DEFAULT_A,
  DEFAULT_SPEED,
  DEFAULT_V0,
  T_MAX,
  V0_MAX,
  V0_MIN,
  displacement,
  turningTime,
  velocity,
} from './physics'

interface Sim {
  /** 物理仿真时间（秒），暂停时冻结 */
  t: number
  v0: number
  a: number
  playing: boolean
  speed: number
  /** 上一帧时间戳，仅在播放时有效 */
  lastTs: number | null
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

interface SliderProps {
  label: string
  symbol: string
  unit: string
  min: number
  max: number
  step: number
  accent: string
  value?: number
  defaultValue?: number
  inputRef?: React.RefObject<HTMLInputElement | null>
  valueRef?: React.RefObject<HTMLSpanElement | null>
  onChange: (value: number) => void
}

function ParamSlider({
  label,
  symbol,
  unit,
  min,
  max,
  step,
  accent,
  value,
  defaultValue,
  inputRef,
  valueRef,
  onChange,
}: SliderProps) {
  const controlled = inputRef === undefined
  const percent = controlled && value !== undefined ? ((value - min) / (max - min)) * 100 : 0
  return (
    <div className="param">
      <div className="param-head">
        <span className="param-label">
          {label} <span className="param-symbol">{symbol}</span>
        </span>
        <span className="param-value" style={{ color: accent }}>
          {valueRef ? (
            <span ref={valueRef} />
          ) : (
            <>
              {value?.toFixed(1)} <small>{unit}</small>
            </>
          )}
        </span>
      </div>
      <input
        ref={inputRef}
        type="range"
        min={min}
        max={max}
        step={step}
        {...(controlled ? { value } : { defaultValue })}
        onChange={(e) => onChange(Number(e.target.value))}
        style={
          {
            '--fill': `${percent}%`,
            '--accent': accent,
          } as React.CSSProperties
        }
        aria-label={`${label} ${symbol}`}
      />
      <div className="param-bounds">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>
    </div>
  )
}

function App() {
  const [v0, setV0] = useState(DEFAULT_V0)
  const [a, setA] = useState(DEFAULT_A)
  const [playing, setPlaying] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeed] = useState(DEFAULT_SPEED)

  // 高频变化的仿真状态放在 ref 中，避免每帧触发 React 重渲染
  const simRef = useRef<Sim>({
    t: 0,
    v0: DEFAULT_V0,
    a: DEFAULT_A,
    playing: false,
    speed: DEFAULT_SPEED,
    lastTs: null,
  })

  const stageRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<HTMLCanvasElement>(null)
  const tInputRef = useRef<HTMLInputElement>(null)
  const tValueRef = useRef<HTMLSpanElement>(null)
  const tTextRef = useRef<HTMLSpanElement>(null)
  const vTextRef = useRef<HTMLSpanElement>(null)
  const xTextRef = useRef<HTMLSpanElement>(null)

  // 唯一的动画循环：挂载时启动一次，卸载时销毁
  useEffect(() => {
    let raf = 0

    const renderFrame = () => {
      const sim = simRef.current

      const stage = prepareCanvas(stageRef.current)
      if (stage) drawStage(stage.ctx, stage.width, stage.height, sim)
      const chart = prepareCanvas(chartRef.current)
      if (chart) drawChart(chart.ctx, chart.width, chart.height, sim)

      const v = velocity(sim.v0, sim.a, sim.t)
      const s = displacement(sim.v0, sim.a, sim.t)
      setText(tTextRef.current, sim.t.toFixed(2))
      setText(vTextRef.current, v.toFixed(2))
      setText(xTextRef.current, s.toFixed(2))
      setText(tValueRef.current, `${sim.t.toFixed(1)} s`)

      const input = tInputRef.current
      if (input && Number(input.value) !== Number(sim.t.toFixed(2))) {
        input.value = String(sim.t)
        input.style.setProperty('--fill', `${(sim.t / T_MAX) * 100}%`)
      }
    }

    const frame = (now: number) => {
      const sim = simRef.current
      if (sim.playing) {
        if (sim.lastTs !== null) {
          // 仿真时间只在播放时累加；暂停时 lastTs 置空，仿真时间被冻结
          const dt = Math.min((now - sim.lastTs) / 1000, 0.1) * sim.speed
          sim.t = Math.min(T_MAX, sim.t + dt)
          if (sim.t >= T_MAX) {
            sim.playing = false
            sim.lastTs = null
            setPlaying(false)
            setFinished(true)
          }
        }
        if (sim.playing) sim.lastTs = now
      }
      renderFrame()
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const handleToggle = () => {
    const sim = simRef.current
    if (!sim.playing && sim.t >= T_MAX) sim.t = 0
    sim.playing = !sim.playing
    sim.lastTs = null
    setFinished(false)
    setPlaying(sim.playing)
  }

  const handleReset = () => {
    const sim = simRef.current
    sim.playing = false
    sim.lastTs = null
    sim.t = 0
    sim.v0 = DEFAULT_V0
    sim.a = DEFAULT_A
    sim.speed = DEFAULT_SPEED
    setPlaying(false)
    setFinished(false)
    setV0(DEFAULT_V0)
    setA(DEFAULT_A)
    setSpeed(DEFAULT_SPEED)
  }

  const handleV0 = (val: number) => {
    simRef.current.v0 = val
    setV0(val)
  }

  const handleA = (val: number) => {
    simRef.current.a = val
    setA(val)
  }

  const handleSpeed = (val: number) => {
    simRef.current.speed = val
    setSpeed(val)
  }

  const handleT = (val: number) => {
    const sim = simRef.current
    sim.playing = false
    sim.lastTs = null
    sim.t = val
    setPlaying(false)
    setFinished(false)
  }

  const turn = turningTime(v0, a)
  const vEnd = velocity(v0, a, T_MAX)
  const xEnd = displacement(v0, a, T_MAX)

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="eyebrow">物理交互实验 · React + TypeScript + Vite</div>
          <h1>匀变速直线运动</h1>
        </div>
        <div className="formula">
          <span>v = v₀ + at</span>
          <span>x = v₀t + ½at²</span>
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

          <div className="readouts">
            <div className="readout">
              <span className="readout-label">当前时刻 t</span>
              <strong>
                <span ref={tTextRef}>0.00</span> <small>s</small>
              </strong>
            </div>
            <div className="readout accent-blue">
              <span className="readout-label">瞬时速度 v</span>
              <strong>
                <span ref={vTextRef}>0.00</span> <small>m/s</small>
              </strong>
            </div>
            <div className="readout accent-amber">
              <span className="readout-label">累计位移 x</span>
              <strong>
                <span ref={xTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="readout">
              <span className="readout-label">加速度 a</span>
              <strong>
                {a.toFixed(1)} <small>m/s²</small>
              </strong>
            </div>
          </div>

          <div className="controls">
            <button type="button" className="btn primary" onClick={handleToggle}>
              {playing ? '⏸ 暂停' : '▶ 播放'}
            </button>
            <button type="button" className="btn" onClick={handleReset}>
              ↺ 重置
            </button>
            <div className="speed-group" role="group" aria-label="播放倍速">
              {[0.5, 1, 2].map((s) => (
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
            <span className="control-hint">拖动时间轴可手动定位</span>
          </div>
        </section>

        <aside className="card params-card">
          <div className="card-head">
            <h2>参数设置</h2>
          </div>
          <ParamSlider
            label="初速度"
            symbol="v₀"
            unit="m/s"
            min={V0_MIN}
            max={V0_MAX}
            step={0.5}
            value={v0}
            accent="var(--blue)"
            onChange={handleV0}
          />
          <ParamSlider
            label="加速度"
            symbol="a"
            unit="m/s²"
            min={A_MIN}
            max={A_MAX}
            step={0.2}
            value={a}
            accent="var(--amber)"
            onChange={handleA}
          />
          <ParamSlider
            label="时刻"
            symbol="t"
            unit="s"
            min={0}
            max={T_MAX}
            step={0.05}
            defaultValue={0}
            inputRef={tInputRef}
            valueRef={tValueRef}
            accent="var(--green)"
            onChange={handleT}
          />
          <div className="insight">
            <div className="insight-title">运动状态</div>
            <p>
              {a === 0
                ? '加速度为 0，小车做匀速直线运动。'
                : turn !== null
                  ? `小车在 t = ${turn.toFixed(2)} s 时速度减为零并反向。`
                  : a > 0
                    ? '速度与加速度同向，小车持续加速。'
                    : '小车沿当前方向减速运动。'}
            </p>
            <p>
              在 {T_MAX} s 内：末速度 {vEnd.toFixed(1)} m/s，总位移 {xEnd.toFixed(1)} m。
            </p>
          </div>
        </aside>

        <section className="card chart-card">
          <div className="card-head">
            <h2>速度—时间图像 (v–t)</h2>
            <span className="chart-legend">
              <i className="dot blue" /> 速度曲线
              <i className="dot amber" /> 位移面积（图线与 t 轴围成）
            </span>
          </div>
          <canvas ref={chartRef} className="chart-canvas" aria-label="速度时间图像" />
        </section>
      </main>
    </div>
  )
}

export default App
