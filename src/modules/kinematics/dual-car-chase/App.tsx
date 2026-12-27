/**
 * 双车追及与相遇 —— 阶段 E 运动场景、实时读数与三张物理图像正式联动。
 *
 * 页面结构、配色、预设条、读数卡片、控制区、参数区与三张图像布局完全继承
 * uniform-acceleration 与阶段 A 已验收的视觉原型，不重新设计页面。
 *
 * 唯一真实数据来源：
 *  - physics.ts：stateAt / solveCoincidences / carTurningTime / relativeTurningTime / isCoincidentAt / sampleDualSeries
 *  - simulation.ts：与单车模型语义一致统一仿真时钟
 *  - scenes.ts：六个典型情景真实参数与事件文案
 *  - draw/chartModel.ts：仅在参数变更时构建三图采样、纵轴范围与关键事件
 *  - jumpDraft.ts：数字跳转输入草稿，与 sim.t 分离，不在每帧覆盖用户输入
 *
 * 模块仍维持 testing，真实 iPad 硬件验收（阶段 E）尚未执行。
 */

import { useEffect, useRef, useState } from 'react'
import './App.css'
import { CarParamGroup } from './components/CarParamControl'
import { buildChartData, type DualChartData } from './draw/chartModel'
import { drawDualChart } from './draw/charts'
import { drawDualStage } from './draw/stage'
import {
  carTurningTime,
  isCoincidentAt,
  relativeStateAt,
  relativeTurningTime,
  solveCoincidences,
  stateAt,
  type CoincidenceResult,
  type DualCarParams,
} from './physics'
import {
  createJumpDraft,
  editJumpDraft,
  parseJumpTime,
  setJumpEditing,
  syncJumpDraft,
  type JumpDraft,
} from './jumpDraft'
import { CAR_COLORS } from './prototypeData'
import {
  DEFAULT_DUAL_SCENE,
  DUAL_CAR_SCENES,
  cloneParams,
  dualTargetRange,
  eventLabel,
  formatCoincidenceEvents,
  formatMotionInsight,
} from './scenes'
import {
  SPEED_OPTIONS,
  advance,
  createSim,
  seek,
  setPlaying,
  stepBy,
  type Sim,
} from './simulation'
import { CAR_LENGTH_M, approachRange, expandToContain, type ViewRange } from '../uniform-acceleration/view'

const STEP_DELTA = 0.1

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
  const initialParams = cloneParams(DEFAULT_DUAL_SCENE.params)
  const initialResult = solveCoincidences(initialParams)
  const initialRange = dualTargetRange(initialParams)

  const [params, setParams] = useState<DualCarParams>(initialParams)
  const [activeSceneId, setActiveSceneId] = useState<string>(DEFAULT_DUAL_SCENE.id)
  const [playing, setPlayingState] = useState(false)
  const [finished, setFinished] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const [notice, setNotice] = useState<string | null>(null)
  const [jumpDraft, setJumpDraft] = useState<JumpDraft>(() => createJumpDraft())
  const [result, setResult] = useState<CoincidenceResult>(initialResult)
  const [insightLines, setInsightLines] = useState<string[]>(() =>
    formatMotionInsight(
      initialParams,
      carTurningTime,
      relativeTurningTime,
      (p, t) => relativeStateAt(p, t).gap,
    ),
  )

  // 高频状态放在 ref：唯一仿真时钟、真实事件结果、标尺范围、三图预计算数据
  const simRef = useRef<Sim>(createSim(initialParams))
  const resultRef = useRef<CoincidenceResult>(initialResult)
  const chartDataRef = useRef<DualChartData>(buildChartData(initialParams, initialResult))
  const sourceRangeRef = useRef<ViewRange>({ ...initialRange })
  const targetRangeRef = useRef<ViewRange>(initialRange)

  const stageRef = useRef<HTMLCanvasElement>(null)
  const xChartRef = useRef<HTMLCanvasElement>(null)
  const vChartRef = useRef<HTMLCanvasElement>(null)
  const aChartRef = useRef<HTMLCanvasElement>(null)

  const tTextRef = useRef<HTMLSpanElement>(null)
  const xaTextRef = useRef<HTMLSpanElement>(null)
  const xbTextRef = useRef<HTMLSpanElement>(null)
  const vaTextRef = useRef<HTMLSpanElement>(null)
  const vbTextRef = useRef<HTMLSpanElement>(null)
  const aaTextRef = useRef<HTMLSpanElement>(null)
  const abTextRef = useRef<HTMLSpanElement>(null)
  const gapTextRef = useRef<HTMLSpanElement>(null)
  const tValueRef = useRef<HTMLSpanElement>(null)
  const tInputRef = useRef<HTMLInputElement>(null)

  // 唯一的动画循环：挂载时启动一次，卸载时销毁
  useEffect(() => {
    let raf = 0

    const renderFrame = () => {
      const sim = simRef.current
      const state = stateAt(sim.params, sim.t)
      const events = resultRef.current

      // 标尺范围：参数应用时确定目标范围；运动中保持稳定，仅在越界时平滑扩展
      let range = approachRange(sourceRangeRef.current, targetRangeRef.current)
      range = expandToContain(range, state.carA.x, CAR_LENGTH_M / 2)
      range = expandToContain(range, state.carB.x, CAR_LENGTH_M / 2)
      sourceRangeRef.current = range

      const stage = prepareCanvas(stageRef.current)
      if (stage) {
        drawDualStage(stage.ctx, stage.width, stage.height, state, range, {
          events: events.events,
          alwaysCoincident: events.alwaysCoincident,
          coincidentNow: isCoincidentAt(sim.params, state.t),
        })
      }

      // 三张图像共享参数变更时预计算的数据与当前帧 stateAt 精确状态，不重复采样
      const chartData = chartDataRef.current
      const xChart = prepareCanvas(xChartRef.current)
      if (xChart) drawDualChart(xChart.ctx, xChart.width, xChart.height, chartData, state, 'x')
      const vChart = prepareCanvas(vChartRef.current)
      if (vChart) drawDualChart(vChart.ctx, vChart.width, vChart.height, chartData, state, 'v')
      const aChart = prepareCanvas(aChartRef.current)
      if (aChart) drawDualChart(aChart.ctx, aChart.width, aChart.height, chartData, state, 'a')

      // 全部读数来自同一份 stateAt 结果
      setText(tTextRef.current, state.t.toFixed(2))
      setText(xaTextRef.current, state.carA.x.toFixed(2))
      setText(xbTextRef.current, state.carB.x.toFixed(2))
      setText(vaTextRef.current, state.carA.v.toFixed(2))
      setText(vbTextRef.current, state.carB.v.toFixed(2))
      setText(aaTextRef.current, state.carA.a.toFixed(2))
      setText(abTextRef.current, state.carB.a.toFixed(2))
      setText(gapTextRef.current, state.gap.toFixed(2))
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

  /** 统一应用真实双车参数：暂停并回到起点，立即清除旧事件并重新计算 */
  const applyParams = (next: DualCarParams, source: 'param' | 'preset' | 'reset') => {
    const sim = simRef.current
    sim.params = cloneParams(next)
    sim.t = 0
    setPlaying(sim, false)
    const nextResult = solveCoincidences(sim.params)
    resultRef.current = nextResult
    chartDataRef.current = buildChartData(sim.params, nextResult)
    setResult(nextResult)
    setInsightLines(
      formatMotionInsight(
        sim.params,
        carTurningTime,
        relativeTurningTime,
        (p, t) => relativeStateAt(p, t).gap,
      ),
    )
    const nextRange = dualTargetRange(sim.params)
    targetRangeRef.current = nextRange
    sourceRangeRef.current = { ...nextRange }
    setParams(sim.params)
    setPlayingState(false)
    setFinished(false)
    // 显式参数 / 时长 / 预设 / 重置操作：仿真时间归零，跳转输入草稿同步归零
    setJumpDraft(createJumpDraft(sim.t))
    if (source === 'preset') {
      setNotice('已载入典型情景参数，实验回到起点（t = 0），点击播放开始')
    } else if (source === 'reset') {
      setNotice('已重置为默认情景，实验回到起点（t = 0）')
    } else {
      setNotice('参数已更新，追及 / 相遇事件已重新计算，实验回到起点（t = 0）')
    }
  }

  /** 唯一跳转入口：场景、读数与时间轴共享 sim.t，草稿同步当前时刻 */
  const seekTo = (t: number, message?: string | null) => {
    const sim = simRef.current
    setPlaying(sim, false)
    seek(sim, t)
    setPlayingState(false)
    setFinished(sim.t >= sim.params.duration)
    setNotice(message ?? null)
    setJumpDraft((draft) => syncJumpDraft(draft, sim.t))
  }

  const handleToggle = () => {
    const sim = simRef.current
    const restart = !sim.playing && sim.t >= sim.params.duration
    if (restart) {
      sim.t = 0
      setJumpDraft((draft) => syncJumpDraft(draft, 0))
    }
    setPlaying(sim, !sim.playing)
    setFinished(false)
    setPlayingState(sim.playing)
    setNotice(null)
  }

  const handleReset = () => {
    setActiveSceneId(DEFAULT_DUAL_SCENE.id)
    setSpeedState(1)
    simRef.current.speed = 1
    applyParams(DEFAULT_DUAL_SCENE.params, 'reset')
  }

  const handleStep = (delta: number) => {
    const sim = simRef.current
    setPlaying(sim, false)
    stepBy(sim, delta)
    setPlayingState(false)
    setFinished(sim.t >= sim.params.duration)
    setJumpDraft((draft) => syncJumpDraft(draft, sim.t))
  }

  const handleJump = () => {
    const parsed = parseJumpTime(jumpDraft.text, simRef.current.params.duration)
    if ('error' in parsed) {
      setJumpDraft((draft) => ({ ...draft, error: parsed.error }))
      return
    }
    seekTo(parsed.time, `已跳转到 t = ${parsed.time} s`)
  }

  const handleSpeed = (value: number) => {
    simRef.current.speed = value
    setSpeedState(value)
  }

  const handlePreset = (preset: (typeof DUAL_CAR_SCENES)[number]) => {
    setActiveSceneId(preset.id)
    applyParams(preset.params, 'preset')
  }

  const updateCar = (car: 'A' | 'B', patch: Partial<DualCarParams['carA']>) => {
    setActiveSceneId('')
    const key = car === 'A' ? 'carA' : 'carB'
    const current = simRef.current.params
    applyParams({ ...current, [key]: { ...current[key], ...patch } }, 'param')
  }

  const activeScene = DUAL_CAR_SCENES.find((s) => s.id === activeSceneId)

  return (
    <div className="dc-app">
      <header className="dc-topbar">
        <div>
          <div className="dc-eyebrow">中学科学互动实验室 · 运动学</div>
          <h1>双车追及与相遇</h1>
        </div>
        <div className="dc-formula">
          <span>x<sub>A</sub>(t) = x<sub>A0</sub> + v<sub>A0</sub>·t + ½·a<sub>A</sub>·t²</span>
          <span>x<sub>B</sub>(t) = x<sub>B0</sub> + v<sub>B0</sub>·t + ½·a<sub>B</sub>·t²</span>
          <span>v(t) = v₀ + a·t</span>
        </div>
      </header>

      <main className="dc-layout">
        <section className="dc-card dc-stage-card">
          <div className="dc-card-head">
            <h2>双车运动轨道</h2>
            <div className="dc-head-meta">
              <span className="dc-car-legend">
                <i style={{ background: CAR_COLORS.a }} /> A 车
                <i style={{ background: CAR_COLORS.b }} /> B 车
              </span>
              <span className="dc-badge">
                {playing ? '播放中' : finished ? '已到达终点' : '已暂停'}
              </span>
            </div>
          </div>

          <canvas ref={stageRef} className="dc-stage-canvas" aria-label="双车运动轨道" />

          <div className="dc-readouts" aria-live="off">
            <div className="dc-readout">
              <span className="dc-readout-label">仿真时间 t</span>
              <strong>
                <span ref={tTextRef}>0.00</span> <small>s</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-a">
              <span className="dc-readout-label">A 车位置 x<sub>A</sub></span>
              <strong>
                <span ref={xaTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-b">
              <span className="dc-readout-label">B 车位置 x<sub>B</sub></span>
              <strong>
                <span ref={xbTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-a">
              <span className="dc-readout-label">A 车速度 v<sub>A</sub></span>
              <strong>
                <span ref={vaTextRef}>0.00</span> <small>m/s</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-b">
              <span className="dc-readout-label">B 车速度 v<sub>B</sub></span>
              <strong>
                <span ref={vbTextRef}>0.00</span> <small>m/s</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-a">
              <span className="dc-readout-label">A 车加速度 a<sub>A</sub></span>
              <strong>
                <span ref={aaTextRef}>0.00</span> <small>m/s²</small>
              </strong>
            </div>
            <div className="dc-readout accent-car-b">
              <span className="dc-readout-label">B 车加速度 a<sub>B</sub></span>
              <strong>
                <span ref={abTextRef}>0.00</span> <small>m/s²</small>
              </strong>
            </div>
            <div className="dc-readout accent-gap">
              <span className="dc-readout-label">两车间距 d</span>
              <strong>
                <span ref={gapTextRef}>0.00</span> <small>m</small>
              </strong>
            </div>
            <div className="dc-readout">
              <span className="dc-readout-label">追及 / 相遇事件</span>
              <strong className="dc-event-text">{formatCoincidenceEvents(result)}</strong>
            </div>
          </div>

          <div className="dc-controls">
            <button type="button" className="dc-btn primary" onClick={handleToggle}>
              {playing ? '⏸ 暂停' : finished ? '▶ 重新播放' : '▶ 播放'}
            </button>
            <button type="button" className="dc-btn" onClick={handleReset}>
              ↺ 重置
            </button>
            <div className="dc-step-group" role="group" aria-label="单步控制">
              <button type="button" className="dc-btn step" onClick={() => handleStep(-STEP_DELTA)}>
                ⟲ 后退 {STEP_DELTA}s
              </button>
              <button type="button" className="dc-btn step" onClick={() => handleStep(STEP_DELTA)}>
                前进 {STEP_DELTA}s ⟳
              </button>
            </div>
            <div className="dc-speed-group" role="group" aria-label="仿真倍速">
              {SPEED_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`dc-speed-btn ${speed === s ? 'active' : ''}`}
                  onClick={() => handleSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="dc-time-control">
            <label className="dc-time-label" htmlFor="dc-time-slider">
              当前时刻 <strong ref={tValueRef}>0.00 s</strong>
              <span className="dc-time-total"> / {params.duration.toFixed(2)} s</span>
            </label>
            <input
              id="dc-time-slider"
              ref={tInputRef}
              className="dc-time-slider"
              type="range"
              min={0}
              max={params.duration}
              step={0.05}
              defaultValue={0}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="当前时刻滑块"
            />
            <div className="dc-jump">
              <input
                className={`dc-jump-input ${jumpDraft.error ? 'invalid' : ''}`}
                type="text"
                placeholder={`0 ~ ${params.duration}`}
                value={jumpDraft.text}
                onChange={(e) => setJumpDraft((draft) => editJumpDraft(draft, e.target.value))}
                onFocus={() => setJumpDraft((draft) => setJumpEditing(draft, true))}
                onBlur={() => setJumpDraft((draft) => setJumpEditing(draft, false))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJump()
                }}
                aria-label="跳转到指定时间"
              />
              <span className="dc-param-unit">s</span>
              <button type="button" className="dc-btn small" onClick={handleJump}>
                跳转
              </button>
            </div>
          </div>

          {jumpDraft.error && (
            <p className="dc-param-error" role="alert">
              {jumpDraft.error}
            </p>
          )}
          {notice && <p className="dc-notice">{notice}</p>}
        </section>

        <aside className="dc-card dc-params-card">
          <div className="dc-card-head">
            <h2>实验参数</h2>
            <span className="dc-card-sub">A、B 两车独立设置</span>
          </div>

          <div className="dc-car-grid">
            <CarParamGroup
              car="A"
              color={CAR_COLORS.a}
              params={params.carA}
              onChange={(patch) => updateCar('A', patch)}
            />
            <CarParamGroup
              car="B"
              color={CAR_COLORS.b}
              params={params.carB}
              onChange={(patch) => updateCar('B', patch)}
            />
          </div>

          <div className="dc-duration">
            <CarParamControlDuration
              duration={params.duration}
              onApply={(duration) => {
                setActiveSceneId('')
                applyParams({ ...simRef.current.params, duration }, 'param')
              }}
            />
          </div>

          <div className="dc-insight">
            <div className="dc-insight-title">运动状态分析</div>
            <p>{activeScene ? activeScene.desc : '当前为自定义双车参数。'}</p>
            <p>{formatCoincidenceEvents(result)}</p>
            {result.events.length > 0 && !result.alwaysCoincident && (
              <div className="dc-event-list" aria-label="有效重合事件定位">
                {result.events.map((ev, i) => (
                  <button
                    key={`${ev.t}-${i}`}
                    type="button"
                    className="dc-event-chip"
                    onClick={() => {
                      seekTo(ev.t, `已定位到${eventLabel(ev)}时刻 t = ${ev.t.toFixed(2)} s`)
                      setJumpDraft(createJumpDraft(ev.t))
                    }}
                  >
                    {eventLabel(ev)} t={ev.t.toFixed(2)}s · 定位
                  </button>
                ))}
              </div>
            )}
            {insightLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </aside>

        <section className="dc-card dc-charts-card">
          <div className="dc-card-head">
            <h2>运动学图像联动</h2>
            <span className="dc-chart-legend">
              三图共用当前参数与时刻 · 速度相等 ≠ 位置相遇 ·{' '}
              <i style={{ background: CAR_COLORS.a }} /> A 车 ·{' '}
              <i style={{ background: CAR_COLORS.b }} /> B 车
            </span>
          </div>
          <div className="dc-charts-grid">
            <canvas ref={xChartRef} className="dc-chart-canvas" aria-label="位置时间图像" />
            <canvas ref={vChartRef} className="dc-chart-canvas" aria-label="速度时间图像" />
            <canvas ref={aChartRef} className="dc-chart-canvas" aria-label="加速度时间图像" />
          </div>
          <div className="dc-chart-notes" aria-label="图像标记辅助说明">
            <p>
              竖虚线对应位置重合时刻；v-t 中两车圆点为该时刻各自速度（速度相等 ≠ 位置相遇）；
              a-t 中加速度相同时 B 车以虚线区分，数值与纵坐标不偏移。
            </p>
            {result.events.length > 0 && !result.alwaysCoincident && (
              <p className="dc-chart-notes-events">
                {result.events.slice(0, 3).map((ev, i) => {
                  const st = stateAt(params, ev.t)
                  return `#${i + 1} t=${ev.t.toFixed(2)}s：vA ${st.carA.v.toFixed(2)} / vB ${st.carB.v.toFixed(2)} m/s`
                }).join(' ｜ ')}
              </p>
            )}
          </div>
        </section>

        <div className="dc-presets" role="group" aria-label="典型情景">
          <span className="dc-presets-title">典型情景</span>
          {DUAL_CAR_SCENES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`dc-preset-btn ${activeSceneId === preset.id ? 'active' : ''}`}
              onClick={() => handlePreset(preset)}
              title={preset.desc}
            >
              <span className="dc-preset-name">{preset.name}</span>
              <span className="dc-preset-desc">{preset.desc}</span>
            </button>
          ))}
        </div>

        <div className="dc-prototype-banner" role="note">
          <strong>阶段 E 最终联调</strong> · 运动轨道、实时读数、追及 / 相遇事件与 x-t / v-t / a-t 三图均来自同一组真实参数与统一时钟；
          模块处于 testing，真实设备验收尚未执行。
        </div>
      </main>
    </div>
  )
}

/** 实验总时长控件（沿用原模型实验时间参数样式） */
function CarParamControlDuration({
  duration,
  onApply,
}: {
  duration: number
  onApply: (value: number) => void
}) {
  const min = 1
  const max = 20
  const step = 0.5
  const percent = ((duration - min) / (max - min)) * 100
  return (
    <div className="dc-param dc-duration-param">
      <div className="dc-param-head">
        <label className="dc-param-label" htmlFor="dc-input-duration">
          实验时间 <span className="dc-param-symbol">T</span>
        </label>
        <span className="dc-param-applied">
          当前 <strong style={{ color: 'var(--amber)' }}>{duration.toFixed(1)}</strong> s
        </span>
      </div>
      <div className="dc-param-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={duration}
          onChange={(e) => onApply(Number(e.target.value))}
          style={{ '--fill': `${percent}%`, '--accent': 'var(--amber)' } as React.CSSProperties}
          aria-label="实验时间滑块"
        />
        <div className="dc-param-input-wrap">
          <input
            id="dc-input-duration"
            className="dc-param-input"
            type="number"
            min={min}
            max={max}
            step={step}
            value={duration}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v >= min && v <= max) onApply(v)
            }}
            aria-label="实验时间数值输入"
          />
          <span className="dc-param-unit">s</span>
        </div>
      </div>
      <div className="dc-param-bounds">
        <span>{min} s</span>
        <span>{max} s</span>
      </div>
    </div>
  )
}
