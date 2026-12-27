/**
 * 四幅运动图像（x-t、y-t、vx-t、vy-t）Canvas 绘制。
 * 数据全部来自阶段 A 的 sampleSeries 与 stateAt；y-t 纵轴固定为离地高度 y。
 */

import { drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import { PALETTE, type InteractionState } from '../controller'
import { stateAt, type ProjectileSeries } from '../physics'

export type ChartKey = 'x-t' | 'y-t' | 'vx-t' | 'vy-t'

export const CHART_TABS: readonly { key: ChartKey; label: string }[] = Object.freeze([
  { key: 'x-t', label: 'x-t 图像' },
  { key: 'y-t', label: 'y-t 图像' },
  { key: 'vx-t', label: 'vx-t 图像' },
  { key: 'vy-t', label: 'vy-t 图像' },
])

const CHART_META: Record<ChartKey, {
  title: string
  yLabel: string
  color: string
  note: string
  pick: (s: ProjectileSeries, i: number) => number
  current: (v: { x: number; y: number; vx: number; vy: number }) => number
}> = {
  'x-t': {
    title: 'x-t 图像 · 水平匀速直线运动',
    yLabel: 'x / m',
    color: PALETTE.x,
    note: '斜率 = vx，保持不变',
    pick: (s, i) => s.x[i],
    current: (v) => v.x,
  },
  'y-t': {
    title: 'y-t 图像 · 离地竖直位置',
    yLabel: 'y（离地高度）/ m',
    color: PALETTE.y,
    note: '纵轴 y 为相对地面的高度，不是相对发射点的 Δy',
    pick: (s, i) => s.y[i],
    current: (v) => v.y,
  },
  'vx-t': {
    title: 'vx-t 图像 · 水平分速度',
    yLabel: 'vx / (m/s)',
    color: PALETTE.x,
    note: '水平方向加速度 ax = 0，故 vx 恒定',
    pick: (s, i) => s.vx[i],
    current: (v) => v.vx,
  },
  'vy-t': {
    title: 'vy-t 图像 · 竖直分速度',
    yLabel: 'vy / (m/s)',
    color: PALETTE.y,
    note: '斜率 = -g；与横轴交点对应最高点（vy = 0）',
    pick: (s, i) => s.vy[i],
    current: (v) => v.vy,
  },
}

function niceStepFor(span: number): number {
  const target = span / 4
  if (target <= 0 || !Number.isFinite(target)) return 1
  const pow = Math.pow(10, Math.floor(Math.log10(target)))
  const norm = target / pow
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return mult * pow
}

export function drawTimeChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  t: number,
  key: ChartKey,
): void {
  const meta = CHART_META[key]
  const pad = { left: 78, right: 26, top: 30, bottom: 42 }
  const plotW = Math.max(10, width - pad.left - pad.right)
  const plotH = Math.max(10, height - pad.top - pad.bottom)
  const duration = state.plan.duration
  const series = state.series

  ctx.clearRect(0, 0, width, height)
  drawText(ctx, meta.title, 12, 12, PALETTE.ink, { font: `700 12.5px ${SANS}`, align: 'left' })

  if (duration <= 1e-9 || series.t.length < 2) {
    drawText(ctx, '当前参数为零时长退化情况，无运动图像', width / 2, height / 2, PALETTE.muted, {
      font: `600 12px ${SANS}`, align: 'center',
    })
    return
  }

  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < series.t.length; i++) {
    const v = meta.pick(series, i)
    if (!Number.isFinite(v)) continue
    minY = Math.min(minY, v)
    maxY = Math.max(maxY, v)
  }
  minY = Math.min(0, minY)
  maxY = Math.max(0, maxY)
  const span = Math.max(1e-6, maxY - minY)
  minY -= span * 0.1
  maxY += span * 0.1
  const toX = (time: number) => pad.left + (Math.min(duration, Math.max(0, time)) / duration) * plotW
  const toY = (v: number) => pad.top + plotH - ((v - minY) / (maxY - minY)) * plotH

  // 网格与刻度
  const yStep = niceStepFor(maxY - minY)
  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 1
  for (let v = Math.ceil(minY / yStep) * yStep; v <= maxY + 1e-9; v += yStep) {
    const py = toY(v)
    ctx.beginPath()
    ctx.moveTo(pad.left, py)
    ctx.lineTo(pad.left + plotW, py)
    ctx.stroke()
    drawText(ctx, `${Number(v.toFixed(2))}`, pad.left - 8, py, PALETTE.muted, {
      font: `500 10px ${MONO}`, align: 'right',
    })
  }
  const tStep = niceStepFor(duration)
  for (let tv = 0; tv <= duration + 1e-9; tv += tStep) {
    const px = toX(tv)
    ctx.beginPath()
    ctx.moveTo(px, pad.top)
    ctx.lineTo(px, pad.top + plotH)
    ctx.stroke()
    drawText(ctx, `${Number(tv.toFixed(2))}`, px, pad.top + plotH + 14, PALETTE.muted, {
      font: `500 10px ${MONO}`, align: 'center',
    })
  }
  ctx.restore()

  // 坐标轴
  ctx.save()
  ctx.strokeStyle = PALETTE.ground
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(pad.left, pad.top)
  ctx.lineTo(pad.left, pad.top + plotH)
  ctx.lineTo(pad.left + plotW, pad.top + plotH)
  ctx.stroke()
  ctx.restore()
  drawText(ctx, meta.yLabel, pad.left - 6, pad.top - 6, PALETTE.ink, {
    font: `600 10.5px ${SANS}`, align: 'right',
  })
  drawText(ctx, 't / s', pad.left + plotW, pad.top + plotH + 30, PALETTE.ink, {
    font: `600 10.5px ${SANS}`, align: 'right',
  })

  // 函数曲线
  ctx.save()
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 2.8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i < series.t.length; i++) {
    const px = toX(series.t[i])
    const py = toY(meta.pick(series, i))
    if (!Number.isFinite(px + py)) continue
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.stroke()
  ctx.restore()

  // 同步时间游标与当前值
  const st = stateAt(state.plan, t)
  const cx = toX(st.t)
  const cy = toY(meta.current(st))
  drawDashedLine(ctx, { x: cx, y: pad.top }, { x: cx, y: pad.top + plotH }, PALETTE.resultant, 1.5)
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(cx, cy, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
  drawText(
    ctx,
    `t=${st.t.toFixed(2)} s  →  ${meta.current(st).toFixed(2)}`,
    Math.min(pad.left + plotW - 6, Math.max(pad.left + 86, cx + 8)),
    Math.max(pad.top + 12, cy - 14),
    meta.color,
    { font: `700 11px ${MONO}`, align: cx > pad.left + plotW - 140 ? 'right' : 'left' },
  )
  drawText(ctx, meta.note, width - pad.right, 14, PALETTE.muted, {
    font: `500 10px ${SANS}`, align: 'right',
  })
}
