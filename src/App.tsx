import { useEffect, useRef, useState } from 'react'
import './App.css'

const T_MAX = 20
const V0_MIN = -20
const V0_MAX = 30
const A_MIN = -8
const A_MAX = 8

function displacement(v0: number, a: number, t: number): number {
  return v0 * t + 0.5 * a * t * t
}

function velocity(v0: number, a: number, t: number): number {
  return v0 + a * t
}

function format(n: number, digits = 2): string {
  return n.toFixed(digits)
}

function niceStep(range: number, targetTicks: number): number {
  const raw = range / targetTicks
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * pow
}

function makeTicks(min: number, max: number, targetTicks: number): number[] {
  const step = niceStep(max - min, targetTicks)
  const start = Math.ceil(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toFixed(6)))
  }
  return ticks
}

interface SliderProps {
  label: string
  symbol: string
  unit: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  accent: string
}

function ParamSlider({
  label,
  symbol,
  unit,
  value,
  min,
  max,
  step,
  onChange,
  accent,
}: SliderProps) {
  const percent = ((value - min) / (max - min)) * 100
  return (
    <div className="param">
      <div className="param-head">
        <span className="param-label">
          {label} <span className="param-symbol">{symbol}</span>
        </span>
        <span className="param-value" style={{ color: accent }}>
          {format(value, 1)} <small>{unit}</small>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${percent}%`, '--accent': accent } as React.CSSProperties}
        aria-label={`${label} ${symbol}`}
      />
      <div className="param-bounds">
        <span>
          {format(min, 0)} {unit}
        </span>
        <span>
          {format(max, 0)} {unit}
        </span>
      </div>
    </div>
  )
}

function App() {
  const [v0, setV0] = useState(6)
  const [a, setA] = useState(1.2)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const lastFrameRef = useRef<number | null>(null)

  useEffect(() => {
    if (!playing) {
      lastFrameRef.current = null
      return
    }
    let raf = 0
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dt = ((now - lastFrameRef.current) / 1000) * speed
        setT((prev) => {
          const next = Math.min(T_MAX, prev + dt)
          if (next >= T_MAX) setPlaying(false)
          return next
        })
      }
      lastFrameRef.current = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      lastFrameRef.current = null
    }
  }, [playing, speed])

  const vNow = velocity(v0, a, t)
  const xNow = displacement(v0, a, t)
  const vEnd = velocity(v0, a, T_MAX)
  const xEnd = displacement(v0, a, T_MAX)
  const turningPoint = a !== 0 ? -v0 / a : null
  const hasTurningPoint =
    turningPoint !== null && turningPoint > 0 && turningPoint < T_MAX
  const xExtremes = [0, xEnd]
  if (hasTurningPoint && turningPoint !== null) {
    xExtremes.push(displacement(v0, a, turningPoint))
  }
  const xMin = Math.min(...xExtremes)
  const xMax = Math.max(...xExtremes)
  const xSpan = Math.max(xMax - xMin, 10)
  const xPad = xSpan * 0.16
  const trackMin = xMin - xPad
  const trackMax = xMax + xPad
  const carPercent = ((xNow - trackMin) / (trackMax - trackMin)) * 100
  const startPercent = ((0 - trackMin) / (trackMax - trackMin)) * 100
  const xTicks = makeTicks(trackMin, trackMax, 8)
  const wheelAngle = (xNow / 0.35) * (180 / Math.PI)

  // v-t 图坐标
  const W = 720
  const H = 270
  const pad = { left: 62, right: 22, top: 22, bottom: 38 }
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  const vValues = [v0, vEnd, 0]
  if (hasTurningPoint && turningPoint !== null) vValues.push(0)
  const vMin = Math.min(...vValues)
  const vMax = Math.max(...vValues)
  const vPad = Math.max((vMax - vMin) * 0.15, 2)
  const vAxisMin = vMin - vPad
  const vAxisMax = vMax + vPad
  const toPx = (time: number) => pad.left + (time / T_MAX) * plotW
  const toPy = (vel: number) =>
    pad.top + ((vAxisMax - vel) / (vAxisMax - vAxisMin)) * plotH
  const vTicks = makeTicks(vAxisMin, vAxisMax, 6)
  const tTicks = makeTicks(0, T_MAX, 5)
  const zeroY = toPy(0)
  const curX = toPx(t)
  const curY = toPy(vNow)
  const endY = toPy(vEnd)
  const startY = toPy(v0)
  // 0 → t 的位移面积路径
  const areaPath = `M ${toPx(0)} ${zeroY} L ${toPx(0)} ${startY} L ${curX} ${curY} L ${curX} ${zeroY} Z`
  const areaSign = xNow >= 0 ? 'var(--pos)' : 'var(--neg)'

  const togglePlay = () => {
    if (!playing && t >= T_MAX) setT(0)
    setPlaying((p) => !p)
  }

  const reset = () => {
    setPlaying(false)
    setT(0)
  }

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
              {playing ? '播放中' : t >= T_MAX ? '已到达终点' : '已暂停'}
            </span>
          </div>

          <div className="track-wrap">
            <div className="track-axis">
              {xTicks.map((tick) => (
                <div
                  key={tick}
                  className="tick"
                  style={{ left: `${((tick - trackMin) / (trackMax - trackMin)) * 100}%` }}
                >
                  <span className="tick-line" />
                  <span className="tick-label">{format(tick, 0)} m</span>
                </div>
              ))}
              <div className="origin" style={{ left: `${startPercent}%` }}>
                <span>起点 x=0</span>
              </div>
            </div>

            <div className="road">
              <div className="road-dashes" />
              <div
                className="car"
                style={{
                  left: `${carPercent}%`,
                  transform: `translateX(-50%) scaleX(${vNow < 0 ? -1 : 1})`,
                }}
              >
                <svg viewBox="0 0 120 62" width="120" height="62" aria-label="运动小车">
                  <ellipse cx="60" cy="57" rx="48" ry="4" fill="rgba(15,23,42,.18)" />
                  <path
                    d="M12 44 L18 27 Q20 22 27 22 L74 22 Q82 22 88 29 L101 38 Q106 40 106 44 L106 48 L12 48 Z"
                    fill="var(--car-body)"
                    stroke="var(--car-stroke)"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M28 26 L48 26 L48 39 L22 39 L25 29 Q26 26 28 26 Z M54 26 L72 26 Q78 26 82 31 L91 39 L54 39 Z"
                    fill="var(--car-window)"
                  />
                  <rect x="101" y="38" width="6" height="5" rx="2" fill="#fbbf24" />
                  <g style={{ transform: `rotate(${wheelAngle}deg)`, transformOrigin: '32px 48px' }}>
                    <circle cx="32" cy="48" r="9" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
                    <circle cx="32" cy="48" r="3.6" fill="#cbd5e1" />
                    <line x1="32" y1="40" x2="32" y2="44" stroke="#94a3b8" strokeWidth="1.5" />
                  </g>
                  <g style={{ transform: `rotate(${wheelAngle}deg)`, transformOrigin: '86px 48px' }}>
                    <circle cx="86" cy="48" r="9" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
                    <circle cx="86" cy="48" r="3.6" fill="#cbd5e1" />
                    <line x1="86" y1="40" x2="86" y2="44" stroke="#94a3b8" strokeWidth="1.5" />
                  </g>
                </svg>
              </div>
            </div>
          </div>

          <div className="readouts">
            <div className="readout">
              <span className="readout-label">当前时刻 t</span>
              <strong>{format(t)} <small>s</small></strong>
            </div>
            <div className="readout accent-blue">
              <span className="readout-label">瞬时速度 v</span>
              <strong>{format(vNow)} <small>m/s</small></strong>
            </div>
            <div className="readout accent-amber">
              <span className="readout-label">累计位移 x</span>
              <strong>{format(xNow)} <small>m</small></strong>
            </div>
            <div className="readout">
              <span className="readout-label">加速度 a</span>
              <strong>{format(a, 1)} <small>m/s²</small></strong>
            </div>
          </div>

          <div className="controls">
            <button type="button" className="btn primary" onClick={togglePlay}>
              {playing ? '⏸ 暂停' : '▶ 播放'}
            </button>
            <button type="button" className="btn" onClick={reset}>
              ↺ 重置
            </button>
            <div className="speed-group" role="group" aria-label="播放倍速">
              {[0.5, 1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`speed-btn ${speed === s ? 'active' : ''}`}
                  onClick={() => setSpeed(s)}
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
            label="初速度" symbol="v₀" unit="m/s"
            value={v0} min={V0_MIN} max={V0_MAX} step={0.5}
            onChange={setV0} accent="var(--blue)"
          />
          <ParamSlider
            label="加速度" symbol="a" unit="m/s²"
            value={a} min={A_MIN} max={A_MAX} step={0.2}
            onChange={setA} accent="var(--amber)"
          />
          <ParamSlider
            label="时刻" symbol="t" unit="s"
            value={t} min={0} max={T_MAX} step={0.05}
            onChange={(val) => {
              setPlaying(false)
              setT(val)
            }}
            accent="var(--green)"
          />
          <div className="insight">
            <div className="insight-title">运动状态</div>
            <p>
              {a === 0
                ? '加速度为 0，小车做匀速直线运动。'
                : v0 * vEnd <= 0
                  ? `小车在 t = ${format(turningPoint ?? 0, 2)} s 时速度减为零并反向。`
                  : a > 0
                    ? '速度与加速度同向，小车持续加速。'
                    : '小车沿当前方向减速运动。'}
            </p>
            <p>在 {T_MAX} s 内：末速度 {format(vEnd, 1)} m/s，总位移 {format(xEnd, 1)} m。</p>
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
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="速度时间图像">
            {vTicks.map((val) => (
              <g key={`v-${val}`}>
                <line
                  x1={pad.left} x2={W - pad.right}
                  y1={toPy(val)} y2={toPy(val)}
                  className={val === 0 ? 'axis-zero' : 'grid'}
                />
                <text x={pad.left - 10} y={toPy(val) + 4} className="axis-text" textAnchor="end">
                  {format(val, 0)}
                </text>
              </g>
            ))}
            {tTicks.map((val) => (
              <g key={`t-${val}`}>
                <line
                  x1={toPx(val)} x2={toPx(val)}
                  y1={pad.top} y2={H - pad.bottom}
                  className="grid"
                />
                <text x={toPx(val)} y={H - pad.bottom + 20} className="axis-text" textAnchor="middle">
                  {format(val, 0)}
                </text>
              </g>
            ))}
            <text x={pad.left - 46} y={pad.top - 6} className="axis-title">v (m/s)</text>
            <text x={W - pad.right} y={H - 6} className="axis-title" textAnchor="end">t (s)</text>

            <path d={areaPath} fill={areaSign} fillOpacity="0.18" />
            <line
              x1={toPx(0)} y1={startY}
              x2={toPx(T_MAX)} y2={endY}
              className="v-line"
            />
            <line x1={curX} x2={curX} y1={pad.top} y2={H - pad.bottom} className="cursor-line" />
            <circle cx={curX} cy={curY} r="6.5" className="cursor-dot" />
            <circle cx={curX} cy={curY} r="11" className="cursor-halo" />
            <rect x={Math.min(curX + 10, W - 128)} y={Math.max(curY - 32, 6)} width="118" height="24" rx="6" className="label-bg" />
            <text
              x={Math.min(curX + 18, W - 120)}
              y={Math.max(curY - 16, 22)}
              className="label-text"
            >
              t={format(t, 1)}s · v={format(vNow, 1)}
            </text>
          </svg>
        </section>
      </main>
    </div>
  )
}

export default App
