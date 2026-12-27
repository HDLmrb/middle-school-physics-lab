/**
 * 竖直运动 s-t / v-t / a-t 三张图像的绘制。
 * 三图共用同一个采样序列与同一个仿真状态，不重复实现任何物理公式。
 * s 为相对初始位置的位移（s = h - h0），与高度 h 明确区分。
 */
import {
  formatTick,
  makeTicks,
  niceStep,
  type VerticalSeries,
  type VerticalState,
} from '../physics'

export type VerticalChartKind = 's' | 'v' | 'a'

interface ChartMeta {
  title: string
  axisLabel: string
  unit: string
  color: string
}

const META: Record<VerticalChartKind, ChartMeta> = {
  s: { title: 's–t 位移—时间', axisLabel: 's (m)', unit: 'm', color: '#d97706' },
  v: { title: 'v–t 速度—时间', axisLabel: 'v (m/s)', unit: 'm/s', color: '#2563eb' },
  a: { title: 'a–t 加速度—时间', axisLabel: 'a (m/s²)', unit: 'm/s²', color: '#059669' },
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

function pickValues(series: VerticalSeries, kind: VerticalChartKind): number[] {
  return kind === 's' ? series.s : kind === 'v' ? series.v : series.a
}

export function drawVerticalChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  series: VerticalSeries,
  state: VerticalState,
  kind: VerticalChartKind,
) {
  ctx.clearRect(0, 0, width, height)
  const meta = META[kind]
  const values = pickValues(series, kind)
  const duration = Math.max(series.plan.duration, 0.01)
  const pad = { left: 44, right: 12, top: 36, bottom: 32 }
  const plotW = Math.max(width - pad.left - pad.right, 10)
  const plotH = Math.max(height - pad.top - pad.bottom, 10)

  let vMin = Math.min(0, ...values)
  let vMax = Math.max(0, ...values)
  if (vMax - vMin < 1e-6) {
    vMax += 1
    vMin -= 1
  }
  const vPad = (vMax - vMin) * 0.18
  const axisMin = vMin - vPad
  const axisMax = vMax + vPad

  const toX = (t: number) => pad.left + (t / duration) * plotW
  const toY = (val: number) => pad.top + ((axisMax - val) / (axisMax - axisMin)) * plotH

  // 标题与轴名称
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = '#1e293b'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(meta.title, 4, 4)
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = '#475569'
  ctx.textBaseline = 'bottom'
  ctx.fillText(meta.axisLabel, 4, pad.top - 4)
  ctx.textAlign = 'right'
  ctx.fillText('t (s)', width - 4, height - 2)

  // 网格与纵轴刻度
  const yStep = niceStep((axisMax - axisMin) / 4)
  ctx.font = `11px ${MONO}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const val of makeTicks(axisMin, axisMax, yStep)) {
    const y = toY(val)
    ctx.strokeStyle = val === 0 ? '#94a3b8' : '#e8edf5'
    ctx.lineWidth = val === 0 ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(pad.left, y)
    ctx.lineTo(width - pad.right, y)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    ctx.fillText(formatTick(val, yStep), pad.left - 6, y)
  }

  // 横轴刻度
  const xStep = niceStep(duration / 4)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const val of makeTicks(0, duration, xStep)) {
    const x = toX(val)
    ctx.strokeStyle = '#e8edf5'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, pad.top)
    ctx.lineTo(x, height - pad.bottom)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    ctx.fillText(formatTick(val, xStep), x, height - pad.bottom + 6)
  }

  // 落地时刻竖虚线（区分落地前运动过程与仿真结束状态）
  if (series.plan.duration > 1e-9) {
    const landX = toX(series.plan.duration)
    ctx.strokeStyle = '#b45309'
    ctx.lineWidth = 1.4
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(landX, pad.top)
    ctx.lineTo(landX, height - pad.bottom)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = `600 10px ${SANS}`
    const landLabel = `落地 ${series.plan.duration.toFixed(2)}s · 结束`
    const landW = ctx.measureText(landLabel).width + 10
    const lx = Math.min(Math.max(landX - landW, pad.left), width - pad.right - landW)
    ctx.fillStyle = '#fef3c7'
    roundRect(ctx, lx, pad.top + 2, landW, 17, 4)
    ctx.fill()
    ctx.fillStyle = '#b45309'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(landLabel, lx + 5, pad.top + 10.5)
  }

  // 曲线（全部来自同一采样序列）
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 2.6
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < series.t.length; i++) {
    const x = toX(series.t[i])
    const y = toY(values[i])
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // 上抛最高点标记（v = 0，加速度仍为 -g）
  if (kind === 'v' && series.plan.tApex !== null) {
    const ax = toX(series.plan.tApex)
    const ay = toY(0)
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#d97706'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(ax, ay, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.font = `600 10px ${SANS}`
    const label = '最高点 v=0'
    const lw = ctx.measureText(label).width + 8
    const bx = Math.min(Math.max(ax - lw / 2, pad.left), width - pad.right - lw)
    const by = Math.max(pad.top + 24, ay - 24)
    ctx.fillStyle = 'rgba(255, 247, 237, 0.95)'
    roundRect(ctx, bx, by, lw, 16, 4)
    ctx.fill()
    ctx.fillStyle = '#b45309'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, bx + 4, by + 8)
  }

  // 当前时刻指示线与追踪点
  const curValue = kind === 's' ? state.s : kind === 'v' ? state.v : state.a
  const curX = toX(state.t)
  const curY = toY(curValue)
  ctx.strokeStyle = '#64748b'
  ctx.lineWidth = 1.2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(curX, pad.top)
  ctx.lineTo(curX, height - pad.bottom)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = `${meta.color}26`
  ctx.beginPath()
  ctx.arc(curX, curY, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(curX, curY, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // 当前数值标签（靠近画布底部安全区，避免与落地标签/曲线重叠）
  const label = `${kind} = ${curValue.toFixed(2)} ${meta.unit}`
  ctx.font = `11px ${MONO}`
  const labelW = ctx.measureText(label).width + 14
  const boxX = Math.min(Math.max(curX - labelW / 2, pad.left), width - pad.right - labelW)
  const boxY =
    curY > height - pad.bottom - 34
      ? Math.max(pad.top + 2, curY - 28)
      : height - pad.bottom - 26
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)'
  roundRect(ctx, boxX, boxY, labelW, 20, 5)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, boxX + 7, boxY + 10)
}
