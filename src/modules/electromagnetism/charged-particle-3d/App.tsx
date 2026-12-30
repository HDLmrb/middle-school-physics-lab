import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import Scene3D from '../../../core/three/Scene3D'
import { createArrow3D, createAxes3D, createGridPlane3D, createLabel3D, createPoint3D, createTrajectory3D } from '../../../core/three'
import type { ArrowHandle, LabelHandle, PointHandle, ThreeStage, TrajectoryHandle } from '../../../core/three'
import { advancePlayback, createPlaybackController } from './controller'
import { buildPlan, DEFAULT_PARAMS, HELICAL_PRESET, stateAt } from './physics'
import type { ParticleParams } from './physics'
import './App.css'

interface SceneRefs {
  stage: ThreeStage
  axes: ReturnType<typeof createAxes3D>
  grid: ReturnType<typeof createGridPlane3D>
  fieldArrows: ArrowHandle[]
  trajectory: TrajectoryHandle
  particle: PointHandle
  velocity: ArrowHandle
  force: ArrowHandle
  titleLabel: LabelHandle
}

const COLORS = {
  field: 0x7c3aed,
  trajectory: 0xea580c,
  particle: 0xdc2626,
  velocity: 0x2563eb,
  force: 0x059669,
}

const fmt = (n: number, digits = 2) => (Number.isFinite(n) ? n.toFixed(digits) : '—')

export default function App() {
  const [params, setParams] = useState<ParticleParams>(DEFAULT_PARAMS)
  const [playback, setPlayback] = useState(() => createPlaybackController().get())
  const [showField, setShowField] = useState(true)
  const [showVectors, setShowVectors] = useState(true)
  const [stageReady, setStageReady] = useState(false)

  const controller = useRef(createPlaybackController())
  const sceneRef = useRef<SceneRefs | null>(null)

  const plan = useMemo(() => buildPlan(params), [params])

  const current = useMemo(() => stateAt(plan, playback.t), [plan, playback.t])
  const isCircular = params.angleDeg === 90

  // 建立一次三维场景对象，统一由 stage.tracker 登记资源
  const handleStageReady = (stage: ThreeStage | null) => {
    if (!stage) {
      sceneRef.current = null
      setStageReady(false)
      return
    }
    const tracker = stage.tracker
    const axes = createAxes3D(tracker, { length: 4 })
    const grid = createGridPlane3D(tracker, 14, 14)
    const fieldArrows = [0, 1, 2].map((i) =>
      createArrow3D(tracker, {
        color: COLORS.field,
        shaftRadius: 0.038,
        headRadius: 0.1,
        headLength: 0.28,
        label: i === 1 ? 'B' : undefined,
      }),
    )

    const trajectory = createTrajectory3D(tracker, { color: COLORS.trajectory, opacity: 0.95 })
    const particle = createPoint3D(tracker, COLORS.particle, 0.22)
    const velocity = createArrow3D(tracker, {
      color: COLORS.velocity,
      shaftRadius: 0.05,
      headRadius: 0.13,
      headLength: 0.32,
      label: 'v',
    })
    const force = createArrow3D(tracker, {
      color: COLORS.force,
      shaftRadius: 0.05,
      headRadius: 0.13,
      headLength: 0.32,
      label: 'F',
    })
    const titleLabel = createLabel3D(tracker, '匀强磁场 B ↑', { color: '#5b21b6' })

    stage.add(axes, grid, trajectory.line, particle.mesh, velocity.group, force.group, titleLabel.sprite, ...fieldArrows.map((a) => a.group))
    stage.controls.setState({
      azimuth: Math.PI * 0.26,
      polar: Math.PI * 0.36,
      distance: plan.bounds.suggestedDistance,
      target: [0, 0, plan.radius * 0.4],
    })
    sceneRef.current = { stage, axes, grid, fieldArrows, trajectory, particle, velocity, force, titleLabel }
    setStageReady(true)
  }

  // 参数变化：更新静态场景（轨迹、坐标轴、磁场箭头）
  useEffect(() => {
    const refs = sceneRef.current
    if (!refs) return
    const { stage, axes, grid, fieldArrows, trajectory } = refs
    const R = plan.radius
    const axisLen = Math.max(3.4, R * 1.35)
    const scale = axisLen / 4
    axes.scale.setScalar(scale)

    grid.position.y = plan.bounds.min[1] - 1.2
    const fieldLen = Math.max(5, plan.bounds.max[1] - plan.bounds.min[1] + 2.4)
    const fieldStartY = plan.bounds.min[1] - 1.2
    const xs = [-R * 0.65, 0, R * 0.65]
    for (let i = 0; i < 3; i++) {
      const arrow = fieldArrows[i]
      arrow.setOrigin([xs[i], fieldStartY, -1.6])
      arrow.setDirection([0, 1, 0], fieldLen)
      arrow.setVisible(showField)
    }
    refs.titleLabel.sprite.position.set(-R - 1.4, fieldStartY + fieldLen + 0.55, -1.6)

    const pts = trajectoryPoints(plan)
    trajectory.setPoints(pts)
    stage.controls.setState({
      ...stage.controls.current,
      distance: plan.bounds.suggestedDistance,
      target: [0, 0, R * 0.4],
    })
    stage.render()
  }, [plan, stageReady, showField])

  // 时刻与显隐变化：更新粒子、速度与洛伦兹力方向箭头
  useEffect(() => {
    const refs = sceneRef.current
    if (!refs) return
    const { stage, particle, velocity, force } = refs
    const p = current.position
    const v = current.velocity
    const f = current.force
    particle.setPosition(p)
    const arrowLen = Math.max(1.4, Math.min(3.2, plan.radius * 0.95))
    velocity.setOrigin(p)
    velocity.setDirection(v, arrowLen)
    force.setOrigin(p)
    force.setDirection(f, arrowLen)
    velocity.setVisible(showVectors)
    force.setVisible(showVectors)
    stage.render()
  }, [current, plan, showVectors, stageReady])

  useEffect(() => {
    const refs = sceneRef.current
    if (refs) {
      for (const arrow of refs.fieldArrows) arrow.setVisible(showField)
      refs.stage.render()
    }
  }, [showField, stageReady])

  // 单一 rAF 时钟驱动播放
  useEffect(() => {
    if (!playback.playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const currentState = controller.current.get()
      if (!currentState.playing) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const next = advancePlayback(currentState, dt, plan.duration)
      controller.current.set(next)
      setPlayback(next)
      if (next.playing) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playback.playing, plan.duration])

  function updateParams(next: ParticleParams) {
    setParams(next)
    const reset = controller.current.reset()
    controller.current.set(reset)
    setPlayback(reset)
  }

  function togglePlay() {
    const next = controller.current.toggle()
    setPlayback(next)
  }

  function reset() {
    const next = controller.current.reset()
    setPlayback(next)
  }

  function seek(t: number) {
    const next = controller.current.seek(t, plan.duration)
    setPlayback(next)
  }

  return (
    <div className="cp3d-root" data-cp3d-status="testing">
      <div className="cp3d-eyebrow">中学科学互动实验室 · 物理 · 电磁学 · 匀强磁场中的带电粒子三维运动（测试版）</div>
      <div className="cp3d-head">
        <h1 className="cp3d-title">匀强磁场中的带电粒子三维运动（测试版）</h1>
        <span className="cp3d-tag">测试中 · 三维技术验证模型</span>
      </div>
      <p className="cp3d-desc">
        匀强磁场沿 +Y 方向，带正电粒子（q = +1 C，m = 1 kg）在洛伦兹力 F = q(v × B) 作用下运动。
        磁场力始终垂直于速度，只改变运动方向，不改变速率。拖动旋转视角，双指或滚轮缩放观察三维空间关系。
      </p>

      <div className="cp3d-layout">
        <div className="cp3d-stage-col">
          <div className="cp3d-stage" data-cp3d-stage="true">
            <Scene3D onStageReady={handleStageReady} ariaLabel="匀强磁场中带电粒子三维运动场景" />
            {!stageReady && <div className="cp3d-stage-error">三维场景初始化失败：当前浏览器未启用 WebGL</div>}
          </div>

          <div className="cp3d-playbar" data-cp3d-playbar="true">
            <button type="button" className="cp3d-btn cp3d-btn-primary" onClick={togglePlay} data-cp3d-play="true">
              {playback.playing ? '暂停' : '播放'}
            </button>
            <button type="button" className="cp3d-btn" onClick={reset} data-cp3d-reset="true">重置</button>
            <span className="cp3d-time" data-cp3d-time="true">{fmt(playback.t)} / {fmt(plan.duration)} s</span>
            <input
              type="range"
              className="cp3d-slider cp3d-time-slider"
              min={0}
              max={plan.duration}
              step={0.01}
              value={playback.t}
              aria-label="时间进度"
              data-cp3d-timeline="true"
              onChange={(e) => seek(Number(e.target.value))}
            />
          </div>

          <div className="cp3d-legend" data-cp3d-legend="true">
            <span><i style={{ background: '#7c3aed' }} />匀强磁场 B（+Y）</span>
            <span><i style={{ background: '#ea580c' }} />真实物理轨迹</span>
            <span><i style={{ background: '#dc2626' }} />带电粒子</span>
            <span><i style={{ background: '#2563eb' }} />速度 v</span>
            <span><i style={{ background: '#059669' }} />洛伦兹力 F</span>
          </div>
        </div>

        <div className="cp3d-side" data-cp3d-side="true">
          <section className="cp3d-card">
            <h2 className="cp3d-card-title">运动情景</h2>
            <div className="cp3d-scenarios">
              <button
                type="button"
                className={`cp3d-btn ${isCircular ? 'cp3d-btn-active' : ''}`}
                data-cp3d-scenario="circular"
                onClick={() => updateParams(DEFAULT_PARAMS)}
              >
                纯垂直入射 · 圆周
              </button>
              <button
                type="button"
                className={`cp3d-btn ${!isCircular ? 'cp3d-btn-active' : ''}`}
                data-cp3d-scenario="helical"
                onClick={() => updateParams(HELICAL_PRESET)}
              >
                含平行分量 · 螺旋
              </button>
            </div>

            <div className="cp3d-fields">
              <label className="cp3d-field">
                <span>初速度 v₀：<strong>{fmt(params.speed)} m/s</strong></span>
                <input
                  type="range" min={2} max={4} step={0.1} value={params.speed}
                  data-cp3d-param="speed"
                  onChange={(e) => updateParams({ ...params, speed: Number(e.target.value) })}
                />
              </label>
              <label className="cp3d-field">
                <span>入射角 α（与 +Y 夹角）：<strong>{fmt(params.angleDeg, 0)}°</strong></span>
                <input
                  type="range" min={75} max={90} step={1} value={params.angleDeg}
                  data-cp3d-param="angle"
                  onChange={(e) => updateParams({ ...params, angleDeg: Number(e.target.value) })}
                />
              </label>
              <label className="cp3d-field">
                <span>磁感应强度 B：<strong>{fmt(params.magneticField)} T</strong></span>
                <input
                  type="range" min={1} max={2.5} step={0.1} value={params.magneticField}
                  data-cp3d-param="field"
                  onChange={(e) => updateParams({ ...params, magneticField: Number(e.target.value) })}
                />
              </label>
            </div>
          </section>

          <section className="cp3d-card">
            <h2 className="cp3d-card-title">显示与视角</h2>
            <label className="cp3d-check">
              <input type="checkbox" checked={showField} data-cp3d-toggle="field" onChange={(e) => setShowField(e.target.checked)} />
              <span>显示匀强磁场方向箭头 B</span>
            </label>
            <label className="cp3d-check">
              <input type="checkbox" checked={showVectors} data-cp3d-toggle="vectors" onChange={(e) => setShowVectors(e.target.checked)} />
              <span>显示速度 v 与洛伦兹力 F 方向箭头</span>
            </label>
            <div className="cp3d-view-btns">
              <button
                type="button"
                className="cp3d-btn"
                data-cp3d-view="reset"
                onClick={() => sceneRef.current?.stage.controls.setState({
                  azimuth: Math.PI * 0.26,
                  polar: Math.PI * 0.36,
                  distance: plan.bounds.suggestedDistance,
                  target: [0, 0, plan.radius * 0.4],
                })}
              >恢复初始视角</button>
              <button type="button" className="cp3d-btn" data-cp3d-view="zoom-in" onClick={() => sceneRef.current?.stage.controls.zoomBy(1.25)}>放大</button>
              <button type="button" className="cp3d-btn" data-cp3d-view="zoom-out" onClick={() => sceneRef.current?.stage.controls.zoomBy(0.8)}>缩小</button>
            </div>
          </section>

          <section className="cp3d-card">
            <h2 className="cp3d-card-title">实时物理量</h2>
            <div className="cp3d-readout" data-cp3d-readout="true">
              <div><span>位置 (x, y, z)</span><strong data-cp3d-pos="true">({fmt(current.position[0])}, {fmt(current.position[1])}, {fmt(current.position[2])}) m</strong></div>
              <div><span>速率 |v|</span><strong data-cp3d-speed="true">{fmt(current.speed)} m/s</strong></div>
              <div><span>洛伦兹力 |F|</span><strong data-cp3d-force="true">{fmt(Math.hypot(...current.force))} N</strong></div>
              <div><span>回旋半径 R</span><strong data-cp3d-radius="true">{fmt(plan.radius)} m</strong></div>
              <div><span>回旋周期 T</span><strong data-cp3d-period="true">{fmt(plan.period)} s</strong></div>
              <div><span>运动类型</span><strong data-cp3d-kind="true">{isCircular ? '圆周运动（v⊥ = v₀, v∥ = 0）' : `螺旋运动（螺距 ${fmt(plan.pitch)} m）`}</strong></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function trajectoryPoints(plan: ReturnType<typeof buildPlan>): THREE.Vector3[] {
  const count = 240
  const out: THREE.Vector3[] = []
  for (let i = 0; i <= count; i++) {
    const s = stateAt(plan, (i / count) * plan.duration)
    out.push(new THREE.Vector3(s.position[0], s.position[1], s.position[2]))
  }
  return out
}
