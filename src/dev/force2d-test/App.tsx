/**
 * force2d 公共绘图层测试页（开发验收用途，非正式教学模型）。
 *
 * 严格直接调用 src/core/force2d/index.ts 公共入口：
 * - Scene2D 场景数据 → createViewport → projectScene（每次绘制唯一一次）
 * - measureLabel + layoutLabels（每次绘制唯一一次）→ RenderLabel[]
 * - renderScene 与 buildHitTargets 消费同一份 Scene2DView 与 LabelPlacement[]
 * - hitTest 执行实际命中检测；可视化仅使用公共绘图原语
 */

import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  DEFAULT_FONT,
  DEFAULT_LABEL_MARGIN,
  buildHitTargets,
  clearSurface,
  createViewport,
  drawCircle,
  drawLine,
  hitTest,
  layoutLabels,
  measureLabel,
  prepareSurface,
  projectScene,
  renderScene,
} from '../../core/force2d'
import type {
  HitTarget,
  LabelPlacement,
  LabelSpec,
  RenderLabel,
  Scene2DView,
  ScreenPoint,
  SurfaceMetrics,
  Viewport,
} from '../../core/force2d'
import { SCENARIOS, getScenario, type ScenarioDefinition, type ScenarioId } from './scenarios'
import './styles.css'

type PartFilter = 'all' | HitTarget['part']

interface HitDisplay {
  id: string
  part: HitTarget['part']
  kind: string
  distance: number
  priority: number
}

interface DebugInfo {
  cssWidth: number
  cssHeight: number
  dpr: number
  deviceWidth: number
  deviceHeight: number
  mode: string
  scale: number
  panX: number
  panY: number
  originX: number
  originY: number
  projectSceneCalls: number
  layoutLabelsCalls: number
  totalDrawCalls: number
  vectorCount: number
  labelCount: number
  crowdedCount: number
  targetCount: number
  measureFailed: number
  error: string
}

interface DrawParams {
  scenario: ScenarioDefinition
  showAxes: boolean
  showAux: boolean
  showLabels: boolean
  showHitViz: boolean
  vpMode: 'fit' | 'fixed'
  fixedScale: number
  panX: number
  panY: number
}

interface DrawSnapshot {
  debug: DebugInfo
  targets: readonly HitTarget[]
  placements: readonly LabelPlacement[]
  view: Scene2DView | null
  viewport: Viewport | null
  metrics: SurfaceMetrics | null
}

const EMPTY_DEBUG: DebugInfo = {
  cssWidth: 0, cssHeight: 0, dpr: 0, deviceWidth: 0, deviceHeight: 0,
  mode: '-', scale: 0, panX: 0, panY: 0, originX: 0, originY: 0,
  projectSceneCalls: 0, layoutLabelsCalls: 0, totalDrawCalls: 0,
  vectorCount: 0, labelCount: 0, crowdedCount: 0, targetCount: 0,
  measureFailed: 0, error: '',
}

const KIND_LABEL: Record<HitTarget['part'], string> = {
  handle: '手柄圆域',
  endpoint: '矢量端点',
  label: '标签矩形',
  segment: '线段 / 辅助线 / 弧采样',
}

/** 命中可视化：仅使用公共原语，坐标与半径全部取自 HitTarget[]，不另写命中或坐标算法 */
function drawHitOverlay(ctx: CanvasRenderingContext2D, targets: readonly HitTarget[]): void {
  ctx.save()
  try {
    for (const target of targets) {
      switch (target.part) {
        case 'endpoint':
        case 'handle': {
          const radius = target.hitRadius ?? 22
          drawCircle(ctx, target.center, radius, {
            stroke: target.part === 'handle' ? '#e11d48' : '#0284c7',
            lineWidth: 1.2,
            dash: [3, 3],
          })
          break
        }
        case 'segment': {
          drawLine(ctx, target.start, target.end, { color: '#f59e0b', lineWidth: 1.4, dash: [2, 4] })
          const radius = target.hitRadius ?? 22
          drawCircle(ctx, target.start, radius, { stroke: '#f59e0b', lineWidth: 0.8, dash: [2, 4] })
          break
        }
        case 'label': {
          const r = target.rect
          const style = { color: '#7c3aed', lineWidth: 1.2, dash: [4, 2] }
          const tl = { x: r.x, y: r.y }
          const tr = { x: r.x + r.width, y: r.y }
          const br = { x: r.x + r.width, y: r.y + r.height }
          const bl = { x: r.x, y: r.y + r.height }
          drawLine(ctx, tl, tr, style)
          drawLine(ctx, tr, br, style)
          drawLine(ctx, br, bl, style)
          drawLine(ctx, bl, tl, style)
          break
        }
      }
    }
  } finally {
    ctx.setLineDash([])
    ctx.restore()
  }
}

/** 单次完整绘制：projectScene 唯一一次、layoutLabels 唯一一次、renderScene 与 buildHitTargets 共享 */
function drawOnce(canvas: HTMLCanvasElement, p: DrawParams, totalDrawCalls: number): DrawSnapshot {
  const frame = prepareSurface(canvas)
  if (!frame) {
    return {
      debug: { ...EMPTY_DEBUG, totalDrawCalls, error: 'prepareSurface 返回空（Canvas 尺寸或 DPR 无效）' },
      targets: [], placements: [], view: null, viewport: null, metrics: null,
    }
  }
  const { ctx, metrics } = frame
  const vpResult = createViewport(
    { mode: p.vpMode, fixedScale: p.fixedScale, pan: { x: p.panX, y: p.panY } },
    p.scenario.bounds,
    metrics,
  )
  if (!vpResult.ok) {
    return {
      debug: { ...EMPTY_DEBUG, totalDrawCalls, error: `createViewport 失败：${vpResult.reason}` },
      targets: [], placements: [], view: null, viewport: null, metrics,
    }
  }
  const viewport = vpResult.viewport
  const built = p.scenario.build()

  const view = projectScene(built.scene, viewport)

  const texts = new Map<string, string>()
  const fonts = new Map<string, string>()
  const items: LabelSpec[] = []
  let measureFailed = 0
  for (const spec of built.labels) {
    const font = spec.font ?? DEFAULT_FONT
    const size = measureLabel(ctx, spec.text, font)
    if (!(size.width > 0 && size.height > 0)) {
      measureFailed += 1
      continue
    }
    const anchor = viewport.toScreen(spec.anchor)
    texts.set(spec.id, spec.text)
    fonts.set(spec.id, font)
    items.push({
      id: spec.id,
      text: spec.text,
      anchor,
      size,
      priority: spec.priority,
      offset: spec.offset,
      autoAdjust: spec.autoAdjust,
    })
  }
  const placements = layoutLabels({ items, surface: metrics, margin: DEFAULT_LABEL_MARGIN })
  const renderLabels: RenderLabel[] = placements.map((placement) => ({
    placement,
    text: texts.get(placement.id) ?? '',
    style: { font: fonts.get(placement.id) ?? DEFAULT_FONT },
  }))

  renderScene({
    ctx,
    surface: metrics,
    view,
    labels: renderLabels,
    options: { showAxes: p.showAxes, showAux: p.showAux, showLabels: p.showLabels, showScale: true },
  })
  const targets = buildHitTargets(view, placements)
  if (p.showHitViz) drawHitOverlay(ctx, targets)

  return {
    debug: {
      cssWidth: metrics.width,
      cssHeight: metrics.height,
      dpr: metrics.dpr,
      deviceWidth: metrics.deviceWidth,
      deviceHeight: metrics.deviceHeight,
      mode: viewport.mode,
      scale: viewport.scale,
      panX: viewport.pan.x,
      panY: viewport.pan.y,
      originX: viewport.origin.x,
      originY: viewport.origin.y,
      projectSceneCalls: 1,
      layoutLabelsCalls: 1,
      totalDrawCalls,
      vectorCount: view.vectors.length,
      labelCount: placements.length,
      crowdedCount: placements.filter((item) => item.crowded).length,
      targetCount: targets.length,
      measureFailed,
      error: '',
    },
    targets,
    placements,
    view,
    viewport,
    metrics,
  }
}

function initialScenario(): ScenarioId {
  const param = new URLSearchParams(window.location.search).get('scenario')
  return SCENARIOS.some((item) => item.id === param) ? (param as ScenarioId) : 'A'
}

export default function DevForce2DTestApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const targetsRef = useRef<readonly HitTarget[]>([])
  const drawCounterRef = useRef(0)

  const [scenarioId, setScenarioId] = useState<ScenarioId>(initialScenario)
  const [showAxes, setShowAxes] = useState(true)
  const [showAux, setShowAux] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showHitViz, setShowHitViz] = useState(false)
  const [vpMode, setVpMode] = useState<'fit' | 'fixed'>('fit')
  const [fixedScale, setFixedScale] = useState(42)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const [targetFilter, setTargetFilter] = useState<PartFilter>('all')
  const [redrawTick, setRedrawTick] = useState(0)
  const [debug, setDebug] = useState<DebugInfo>(EMPTY_DEBUG)
  const [hitDisplay, setHitDisplay] = useState<HitDisplay | null>(null)
  const [placements, setPlacements] = useState<readonly LabelPlacement[]>([])

  const scenario = getScenario(scenarioId)
  const params: DrawParams = {
    scenario, showAxes, showAux, showLabels, showHitViz, vpMode, fixedScale, panX, panY,
  }

  const commitSnapshot = (snapshot: DrawSnapshot) => {
    targetsRef.current = snapshot.targets
    setPlacements(snapshot.placements)
    setDebug(snapshot.debug)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const currentParams: DrawParams = {
      scenario: getScenario(scenarioId),
      showAxes, showAux, showLabels, showHitViz, vpMode, fixedScale, panX, panY,
    }
    drawCounterRef.current += 1
    commitSnapshot(drawOnce(canvas, currentParams, drawCounterRef.current))
  }, [scenarioId, showAxes, showAux, showLabels, showHitViz, vpMode, fixedScale, panX, panY, redrawTick])

  useEffect(() => {
    const onResize = () => setRedrawTick((n) => n + 1)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onResize()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    let lastWidth = canvasRef.current?.clientWidth ?? 0
    let lastHeight = canvasRef.current?.clientHeight ?? 0
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const w = canvasRef.current?.clientWidth ?? 0
          const h = canvasRef.current?.clientHeight ?? 0
          if (w !== lastWidth || h !== lastHeight) {
            lastWidth = w
            lastHeight = h
            onResize()
          }
        })
      : null
    if (observer && canvasRef.current?.parentElement) {
      observer.observe(canvasRef.current.parentElement)
    }
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      observer?.disconnect()
    }
  }, [])

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const point: ScreenPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    const all = targetsRef.current
    const targets = targetFilter === 'all' ? all : all.filter((item) => item.part === targetFilter)
    const result = hitTest({ targets, point })
    setHitDisplay(result
      ? {
          id: result.id,
          part: result.part,
          kind: KIND_LABEL[result.part],
          distance: result.distance,
          priority: result.priority,
        }
      : null)
  }

  const handleClearThenRedraw = () => {
    const canvas = canvasRef.current
    const metrics = debug.cssWidth > 0
      ? {
          width: debug.cssWidth, height: debug.cssHeight, dpr: debug.dpr,
          deviceWidth: debug.deviceWidth, deviceHeight: debug.deviceHeight,
        }
      : null
    if (canvas && metrics) {
      const ctx = canvas.getContext('2d')
      if (ctx) clearSurface(ctx, metrics)
    }
    setRedrawTick((n) => n + 1)
  }

  const handleRapidRedraw = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    let snapshot: DrawSnapshot | null = null
    for (let i = 0; i < 20; i++) {
      drawCounterRef.current += 1
      snapshot = drawOnce(canvas, params, drawCounterRef.current)
    }
    if (snapshot) commitSnapshot(snapshot)
  }

  const resetViewport = () => {
    setVpMode('fit')
    setFixedScale(42)
    setPanX(0)
    setPanY(0)
  }

  const crowded = placements.filter((item) => item.crowded)

  return (
    <div className="f2d-page">
      <header className="f2d-header">
        <div>
          <h1>force2d公共绘图层测试页</h1>
          <p className="f2d-banner">开发验收用途，非正式教学模型 · 未加入模型注册与教材导航</p>
        </div>
        <span className="f2d-badge">阶段2E 真机验收准备</span>
      </header>

      <nav className="f2d-scenarios" aria-label="测试场景选择">
        {SCENARIOS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === scenarioId ? 'f2d-btn f2d-btn-active' : 'f2d-btn'}
            onClick={() => { setScenarioId(item.id); setHitDisplay(null) }}
          >
            {item.title}
          </button>
        ))}
      </nav>
      <p className="f2d-hint">{scenario.hint}</p>

      <main className="f2d-main">
        <div className="f2d-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="f2d-canvas"
            onPointerDown={handlePointerDown}
            aria-label="force2d 测试画布"
          />
        </div>

        <aside className="f2d-debug">
          <h2>画布与视口调试信息</h2>
          <dl className="f2d-kv">
            <div><dt>Canvas CSS 宽</dt><dd>{debug.cssWidth} px</dd></div>
            <div><dt>Canvas CSS 高</dt><dd>{debug.cssHeight} px</dd></div>
            <div><dt>devicePixelRatio</dt><dd>{debug.dpr}</dd></div>
            <div><dt>设备像素宽</dt><dd>{debug.deviceWidth} px</dd></div>
            <div><dt>设备像素高</dt><dd>{debug.deviceHeight} px</dd></div>
            <div><dt>viewport.mode</dt><dd>{debug.mode}</dd></div>
            <div><dt>viewport.scale</dt><dd>{debug.scale.toFixed(4)} CSS px / 物理单位</dd></div>
            <div><dt>viewport.pan</dt><dd>({debug.panX}, {debug.panY}) CSS px</dd></div>
            <div><dt>物理原点屏幕坐标</dt><dd>({debug.originX.toFixed(1)}, {debug.originY.toFixed(1)}) CSS px</dd></div>
          </dl>
          <h2>绘制统计</h2>
          <dl className="f2d-kv">
            <div><dt>projectScene 次数 / 次绘制</dt><dd>{debug.projectSceneCalls}</dd></div>
            <div><dt>layoutLabels 次数 / 次绘制</dt><dd>{debug.layoutLabelsCalls}</dd></div>
            <div><dt>累计绘制次数</dt><dd>{debug.totalDrawCalls}</dd></div>
            <div><dt>可见矢量数</dt><dd>{debug.vectorCount}</dd></div>
            <div><dt>标签数 / crowded</dt><dd>{debug.labelCount} / {debug.crowdedCount}</dd></div>
            <div><dt>命中目标数</dt><dd>{debug.targetCount}</dd></div>
            <div><dt>测量失败跳过</dt><dd>{debug.measureFailed}</dd></div>
          </dl>
          {debug.error && <p className="f2d-error">{debug.error}</p>}
          <h2>命中结果</h2>
          {hitDisplay ? (
            <dl className="f2d-kv f2d-hit">
              <div><dt>id</dt><dd>{hitDisplay.id}</dd></div>
              <div><dt>part</dt><dd>{hitDisplay.part}</dd></div>
              <div><dt>kind（展示派生）</dt><dd>{hitDisplay.kind}</dd></div>
              <div><dt>distance</dt><dd>{hitDisplay.distance.toFixed(2)} CSS px</dd></div>
              <div><dt>priority</dt><dd>{hitDisplay.priority}</dd></div>
            </dl>
          ) : (
            <p className="f2d-muted">触控或点击画布查看命中结果（默认 hitRadius = 22 CSS px 半径）</p>
          )}
        </aside>
      </main>

      <section className="f2d-panel">
        <div className="f2d-group">
          <h2>绘制开关</h2>
          <div className="f2d-toggles">
            <label><input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} /> 坐标轴</label>
            <label><input type="checkbox" checked={showAux} onChange={(e) => setShowAux(e.target.checked)} /> 辅助线与角弧（showAux）</label>
            <label><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> 标签</label>
            <label><input type="checkbox" checked={showHitViz} onChange={(e) => setShowHitViz(e.target.checked)} /> 命中可视化</label>
          </div>
        </div>

        <div className="f2d-group">
          <h2>viewport 测试</h2>
          <div className="f2d-controls">
            <label>模式
              <select value={vpMode} onChange={(e) => setVpMode(e.target.value as 'fit' | 'fixed')}>
                <option value="fit">fit</option>
                <option value="fixed">fixed</option>
              </select>
            </label>
            <label>fixedScale
              <input type="number" min="0.2" max="120" step="1" value={fixedScale}
                onChange={(e) => setFixedScale(Number(e.target.value))} />
            </label>
            <label>pan X (CSS px)
              <input type="number" step="10" value={panX} onChange={(e) => setPanX(Number(e.target.value))} />
            </label>
            <label>pan Y (CSS px)
              <input type="number" step="10" value={panY} onChange={(e) => setPanY(Number(e.target.value))} />
            </label>
            <button type="button" className="f2d-btn" onClick={resetViewport}>恢复默认视口</button>
          </div>
        </div>

        <div className="f2d-group">
          <h2>命中目标筛选与重绘操作</h2>
          <div className="f2d-controls">
            <label>命中类别
              <select value={targetFilter} onChange={(e) => setTargetFilter(e.target.value as PartFilter)}>
                <option value="all">全部</option>
                <option value="endpoint">endpoint</option>
                <option value="handle">handle</option>
                <option value="segment">segment</option>
                <option value="label">label</option>
              </select>
            </label>
            <button type="button" className="f2d-btn" onClick={() => setRedrawTick((n) => n + 1)}>手动重绘</button>
            <button type="button" className="f2d-btn" onClick={handleRapidRedraw}>快速重绘 ×20</button>
            <button type="button" className="f2d-btn" onClick={handleClearThenRedraw}>清空后重绘</button>
          </div>
        </div>
      </section>

      <section className="f2d-panel f2d-placements">
        <h2>标签布局与命中矩形核对（{placements.length} 个，crowded {crowded.length} 个）</h2>
        <div className="f2d-table-wrap">
          <table>
            <thead>
              <tr><th>id</th><th>x</th><th>y</th><th>宽</th><th>高</th><th>候选</th><th>crowded</th></tr>
            </thead>
            <tbody>
              {placements.map((item) => (
                <tr key={item.id} className={item.crowded ? 'f2d-row-crowded' : undefined}>
                  <td>{item.id}</td>
                  <td>{item.x.toFixed(1)}</td>
                  <td>{item.y.toFixed(1)}</td>
                  <td>{item.width.toFixed(1)}</td>
                  <td>{item.height.toFixed(1)}</td>
                  <td>{item.candidateIndex}</td>
                  <td>{item.crowded ? 'true' : 'false'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="f2d-muted">
          说明：RenderLabel.placement 与 buildHitTargets 生成的 HitRect 直接复制同一份 LabelPlacement 四数值；
          HitResult 冻结字段为 id / part / distance / priority，上方 kind 为测试页按 part 派生的展示文案。
        </p>
      </section>
    </div>
  )
}
