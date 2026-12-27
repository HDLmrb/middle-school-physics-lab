/**
 * 双车 x-t / v-t / a-t 三张联动图像（阶段 D 正式联动）
 *
 * 视觉结构继承 uniform-acceleration/draw/charts.ts 与阶段 A 已验收的双车视觉方案：
 *  同一套 pad / 网格 / 零轴 / 刻度 / 曲线 / 当前时刻虚线与追踪点风格；
 *  刻度工具直接复用原模型 physics.ts 的纯函数。
 *
 * 数据来源：
 *  - 曲线、纵轴范围、事件与反向时刻来自 chartModel.ts 的 buildChartData；
 *  - 当前时刻追踪线与追踪点来自 stateAt(params, sim.t) 的精确状态；
 *  - 事件坐标、速度相等、加速度相同均不做人为偏移，A/B 固定配色（蓝 / 琥珀）。
 */

import {
  formatTick,
  makeTicks,
  niceStep,
} from '../../uniform-acceleration/physics'
import { CAR_COLORS } from '../prototypeData'
import { stateAt, type DualCarState } from '../physics'
import {
  CHART_PAD,
  chartCurrentValues,
  chartRangeFor,
  chartSeriesValues,
  chartTimeToX,
  chartValueToY,
  type DualChartData,
  type DualChartKind,
  type ChartYRange,
} from './chartModel'
import {
  LabelPlacer,
  VELOCITY_EQUAL_TAG,
  compactAlwaysCoincidentTag,
  compactCoincidenceVelocityTag,
  compactEventTag,
  compactSameAccelTag,
  cornerAnchors,
  eventAnchors,
  isNarrowCanvas,
  turningAnchors,
  type LabelAnchor,
  type LabelPlacement,
} from './chartLabels'

const META: Record<DualChartKind, { title: string; axisLabel: string }> = {
  x: { title: 'x–t 位置—时间', axisLabel: 'x (m)' },
  v: { title: 'v–t 速度—时间', axisLabel: 'v (m/s)' },
  a: { title: 'a–t 加速度—时间', axisLabel: 'a (m/s²)' },
}

const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

interface PillStyle {
  bg?: string
  border?: string
  fg?: string
  font?: string
  h?: number
  pad?: number
}

function paintPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: LabelRectLike,
  opts: PillStyle,
) {
  const pad = opts.pad ?? 5
  ctx.font = opts.font ?? `600 10px ${MONO}`
  ctx.fillStyle = opts.bg ?? 'rgba(15, 23, 42, 0.86)'
  ctx.strokeStyle = opts.border ?? 'transparent'
  ctx.lineWidth = 1
  roundRect(ctx, box.x, box.y, box.w, box.h, 5)
  ctx.fill()
  if (opts.border !== 'transparent') ctx.stroke()
  ctx.fillStyle = opts.fg ?? '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, box.x + pad, box.y + box.h / 2)
}

type LabelRectLike = { x: number; y: number; w: number; h: number }

function placePill(
  ctx: CanvasRenderingContext2D,
  text: string,
  placer: LabelPlacer,
  anchors: readonly LabelAnchor[],
  opts: PillStyle = {},
): LabelPlacement {
  const pad = opts.pad ?? 5
  const h = opts.h ?? 18
  ctx.font = opts.font ?? `600 10px ${MONO}`
  const w = Math.min(
    ctx.measureText(text).width + pad * 2,
    placer.width - CHART_PAD.left - CHART_PAD.right,
  )
  const placement = placer.place(w, h, anchors)
  paintPill(ctx, text, placement, opts)
  return placement
}

export function drawDualChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: DualChartData,
  state: DualCarState,
  kind: DualChartKind,
) {
  ctx.clearRect(0, 0, width, height)
  if (width < 120 || height < 100 || data.duration <= 0) return

  const meta = META[kind]
  const range: ChartYRange = chartRangeFor(data, kind)
  const toX = (t: number) => chartTimeToX(t, data.duration, width)
  const toY = (v: number) => chartValueToY(v, range, height)
  const plotRight = width - CHART_PAD.right
  const plotBottom = height - CHART_PAD.bottom
  const narrow = isNarrowCanvas(width)
  const placer = new LabelPlacer(width, height)
  // 先登记标题 / 图例带与横轴刻度带，辅助标签不得覆盖
  placer.reserve({ x: 0, y: 0, w: width, h: CHART_PAD.top - 2 })
  placer.reserve({ x: 0, y: plotBottom + 2, w: width, h: height - plotBottom })

  // 预先计算当前时刻追踪点与标签占位，防止事件标签遮挡当前读数
  const curX = toX(state.t)
  const current = chartCurrentValues(state, kind)
  const yA = toY(current.a)
  const yB = toY(current.b)
  const overlap = Math.abs(yA - yB) < 18
  const trackOnRight = curX + 8 + 76 < plotRight
  const trackBoxW = 76
  const trackX = trackOnRight ? curX + 8 : Math.max(CHART_PAD.left, curX - 8 - trackBoxW)
  const clampY = (y: number) =>
    Math.min(Math.max(y, CHART_PAD.top + 2), plotBottom - 18)
  const trackBoxes = [
    { text: `A ${current.a.toFixed(2)}`, y: clampY(yA + (overlap ? -13 : 0) - 9), fg: '#ffffff' },
    { text: `B ${current.b.toFixed(2)}`, y: clampY(yB + (overlap ? 13 : 0) - 9), fg: '#ffffff' },
  ].map((item) => ({ ...item, x: trackX, w: trackBoxW, h: 18 }))
  for (const box of trackBoxes) placer.reserve(box)
  placer.reserve({
    x: curX - 10,
    y: Math.min(yA, yB) - 10,
    w: 20,
    h: Math.abs(yA - yB) + 20,
  })

  // 标题与 A/B 图例（颜色与场景、参数区保持一致）
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = '#1e293b'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(meta.title, 4, 4)

  ctx.font = `600 10px ${SANS}`
  const legend = [
    { label: 'A 车', color: CAR_COLORS.a },
    { label: 'B 车', color: CAR_COLORS.b },
  ]
  let lx = width - 8
  for (const item of [...legend].reverse()) {
    const w = ctx.measureText(item.label).width
    ctx.fillStyle = item.color
    ctx.fillText(item.label, lx - w, 6)
    lx -= w + 12
    ctx.beginPath()
    ctx.arc(lx + 3, 11, 4, 0, Math.PI * 2)
    ctx.fill()
    lx -= 12
  }

  // 网格与纵轴刻度
  const yStep = niceStep((range.max - range.min) / 4)
  ctx.font = `11px ${MONO}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const val of makeTicks(range.min, range.max, yStep)) {
    const y = toY(val)
    ctx.strokeStyle = val === 0 ? '#94a3b8' : '#e8edf5'
    ctx.lineWidth = val === 0 ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(CHART_PAD.left, y)
    ctx.lineTo(plotRight, y)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    ctx.fillText(formatTick(val, yStep), CHART_PAD.left - 6, y)
  }

  // 横轴刻度（0 ~ T）
  const xStep = niceStep(data.duration / 4)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const val of makeTicks(0, data.duration, xStep)) {
    const x = toX(val)
    ctx.strokeStyle = '#e8edf5'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, CHART_PAD.top)
    ctx.lineTo(x, plotBottom)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    ctx.fillText(formatTick(val, xStep), x, plotBottom + 6)
  }

  // 轴标题
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = '#475569'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText(meta.axisLabel, 4, CHART_PAD.top - 4)
  ctx.textAlign = 'right'
  ctx.fillText('t (s)', width - 4, height - 2)

  // 两条真实曲线；曲线重合时 B 车使用虚线保证可辨识，数值与纵坐标绝不人为偏移
  const values = chartSeriesValues(data, kind)
  const overlapDashed =
    (kind === 'a' && data.sameAccel) || (kind === 'x' && data.curvesOverlapX)
  const drawCurve = (seriesValues: readonly number[], color: string, dashed: boolean) => {
    ctx.save()
    if (dashed) ctx.setLineDash([7, 5])
    ctx.strokeStyle = color
    ctx.lineWidth = 2.6
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = 0; i < data.series.t.length; i++) {
      const x = toX(data.series.t[i])
      const y = toY(seriesValues[i])
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.restore()
  }
  drawCurve(values.a, CAR_COLORS.a, false)
  drawCurve(values.b, CAR_COLORS.b, overlapDashed)

  // 关键事件标记（只调整文字位置，不改变任何事件坐标）
  if (kind === 'x') {
    drawXEvents(ctx, data, width, toX, toY, plotBottom, placer, narrow)
  } else if (kind === 'v') {
    drawVEvents(ctx, data, width, toX, toY, plotBottom, placer, narrow)
  } else if (data.sameAccel) {
    placePill(ctx, compactSameAccelTag(narrow), placer, cornerAnchors(width, plotBottom), {
      bg: 'rgba(255, 251, 235, 0.96)',
      border: '#fde68a',
      fg: CAR_COLORS.bDark,
    })
  }

  // 当前时刻统一追踪线与 A/B 精确追踪点
  ctx.strokeStyle = '#64748b'
  ctx.lineWidth = 1.2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(curX, CHART_PAD.top)
  ctx.lineTo(curX, plotBottom)
  ctx.stroke()
  ctx.setLineDash([])

  // 两车追踪点靠得很近时上下错位，仅错位标签与点环，不改变真实坐标
  const points = [
    { y: yA, color: CAR_COLORS.a, r: overlap ? 7.5 : 5 },
    { y: yB, color: CAR_COLORS.b, r: overlap ? 4 : 5 },
  ]
  for (const p of points) {
    ctx.fillStyle = `${p.color}26`
    ctx.beginPath()
    ctx.arc(curX, p.y, p.r + 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = p.color
    ctx.lineWidth = 2.8
    ctx.beginPath()
    ctx.arc(curX, p.y, p.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  for (let i = 0; i < trackBoxes.length; i++) {
    const box = trackBoxes[i]
    paintPill(ctx, box.text, box, {
      bg: 'rgba(15, 23, 42, 0.86)',
      border: i === 0 ? '#bfdbfe' : '#fde68a',
      fg: box.fg,
    })
  }
}

function drawXEvents(
  ctx: CanvasRenderingContext2D,
  data: DualChartData,
  width: number,
  toX: (t: number) => number,
  toY: (v: number) => number,
  plotBottom: number,
  placer: LabelPlacer,
  narrow: boolean,
) {
  if (data.result.alwaysCoincident) {
    placePill(ctx, compactAlwaysCoincidentTag(narrow), placer, cornerAnchors(width, plotBottom), {
      bg: 'rgba(255, 251, 235, 0.96)',
      border: '#fde68a',
      fg: CAR_COLORS.bDark,
    })
    return
  }

  for (let i = 0; i < data.coincidenceMarkers.length; i++) {
    const ev = data.coincidenceMarkers[i]
    const ex = toX(ev.t)
    const ey = toY(ev.x)
    if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue

    ctx.save()
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.45)'
    ctx.lineWidth = 1.2
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(ex, ey)
    ctx.lineTo(ex, plotBottom)
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = ev.tangent ? CAR_COLORS.a : CAR_COLORS.b
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(ex, ey, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    placePill(
      ctx,
      compactEventTag(ev.label, ev.t, narrow),
      placer,
      eventAnchors(ex, ey, plotBottom, i),
      {
        bg: 'rgba(255, 251, 235, 0.96)',
        border: ev.tangent ? '#bfdbfe' : '#fde68a',
        fg: ev.tangent ? CAR_COLORS.aDark : CAR_COLORS.bDark,
      },
    )
  }
}

function drawVEvents(
  ctx: CanvasRenderingContext2D,
  data: DualChartData,
  width: number,
  toX: (t: number) => number,
  toY: (v: number) => number,
  plotBottom: number,
  placer: LabelPlacer,
  narrow: boolean,
) {
  const zeroY = toY(0)

  // 先登记「速度相等 ≠ 位置相遇」教学边界提示，避免与事件标签互相遮挡
  if (data.velocityAlwaysEqual || data.velocityEqualTime !== null) {
    if (data.velocityEqualTime !== null) {
      const eqT = data.velocityEqualTime
      const eqX = toX(eqT)
      const eqState = stateAt(data.params, eqT)
      const eqY = toY(eqState.carA.v)
      ctx.save()
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.5)'
      ctx.lineWidth = 1.1
      ctx.setLineDash([2, 3])
      ctx.beginPath()
      ctx.moveTo(eqX, CHART_PAD.top)
      ctx.lineTo(eqX, plotBottom)
      ctx.stroke()
      ctx.restore()
      ctx.fillStyle = '#64748b'
      ctx.beginPath()
      ctx.arc(eqX, eqY, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
    placePill(ctx, VELOCITY_EQUAL_TAG, placer, cornerAnchors(width, plotBottom), {
      bg: 'rgba(248, 250, 252, 0.96)',
      border: '#cbd5e1',
      fg: '#475569',
    })
  }

  // 速度过零并反向：严格内部时刻，端点为零不标为反向
  for (const tp of data.turningPoints) {
    const tx = toX(tp.t)
    const color = tp.car === 'A' ? CAR_COLORS.a : CAR_COLORS.b
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = color
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.arc(tx, zeroY, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    placePill(
      ctx,
      `${tp.car} 反向 ${tp.t.toFixed(2)}s`,
      placer,
      turningAnchors(tx, zeroY, tp.car, plotBottom),
      {
        bg: 'rgba(248, 250, 252, 0.96)',
        border: tp.car === 'A' ? '#bfdbfe' : '#fde68a',
        fg: color,
      },
    )
  }

  // 位置重合时刻在 v-t 图中标记两车各自速度，明确不把位置重合误画成速度相等
  const maxTags = 3
  for (let i = 0; i < data.coincidenceMarkers.length; i++) {
    const ev = data.coincidenceMarkers[i]
    const ex = toX(ev.t)
    const st = stateAt(data.params, ev.t)
    ctx.save()
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)'
    ctx.lineWidth = 1
    ctx.setLineDash([2, 4])
    ctx.beginPath()
    ctx.moveTo(ex, CHART_PAD.top)
    ctx.lineTo(ex, plotBottom)
    ctx.stroke()
    ctx.restore()

    for (const [v, color] of [
      [st.carA.v, CAR_COLORS.a],
      [st.carB.v, CAR_COLORS.b],
    ] as const) {
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(ex, toY(v), 3.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    if (i < maxTags) {
      const anchors: LabelAnchor[] = [
        { x: ex - 6, y: plotBottom - 22 - i * 20, align: 'right' },
        { x: ex + 10, y: plotBottom - 22 - i * 20, align: 'left' },
        { x: ex - 6, y: CHART_PAD.top + 4 + i * 20, align: 'right' },
        { x: ex + 10, y: CHART_PAD.top + 4 + i * 20, align: 'left' },
        ...cornerAnchors(width, plotBottom, i),
      ]
      placePill(
        ctx,
        compactCoincidenceVelocityTag(ev.index, ev.t, narrow, st.carA.v, st.carB.v),
        placer,
        anchors,
        {
          bg: 'rgba(255, 251, 235, 0.96)',
          border: '#fde68a',
          fg: CAR_COLORS.bDark,
        },
      )
    }
  }
}
