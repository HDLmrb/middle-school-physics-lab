/**
 * s-t / v-t / a-t 三张联动图像的绘制
 *
 * 三张图共用同一个采样序列（series）与同一个仿真状态（state），
 * 所有数值来自 physics.ts 的统一解析计算，图像内部不重复实现物理公式。
 * 阶段边界以细竖线标出，a-t 图在边界处按阶跃跳变。
 */

import {
  chooseTickStep,
  formatTick,
  makeTicks,
  type MotionSeries,
  type MotionState,
} from '../physics'

export type ChartKind = 's' | 'v' | 'a'

interface ChartMeta {
  title: string
  axisLabel: string
  unit: string
  color: string
}

const META: Record<ChartKind, ChartMeta> = {
  s: { title: 's–t 位置—时间', axisLabel: 's (m)', unit: 'm', color: '#d97706' },
  v: { title: 'v–t 速度—时间', axisLabel: 'v (m/s)', unit: 'm/s', color: '#2563eb' },
  a: { title: 'a–t 加速度—时间', axisLabel: 'a (m/s²)', unit: 'm/s²', color: '#059669' },
}

const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

function pickSeries(series: MotionSeries, kind: ChartKind): number[] {
  return kind === 's' ? series.s : kind === 'v' ? series.v : series.a
}

function axisBounds(min: number, max: number): { lo: number; hi: number } {
  const lo = Math.min(0, min)
  const hi = Math.max(0, max)
  const span = Math.max(hi - lo, 1)
  const pad = span * 0.16
  return { lo: lo - pad, hi: hi + pad }
}

export function drawMotionChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  series: MotionSeries,
  state: MotionState,
  kind: ChartKind,
) {
  ctx.clearRect(0, 0, width, height)
  const meta = META[kind]
  const values = pickSeries(series, kind)
  const duration = series.duration

  const pad = { left: 44, right: 12, top: 32, bottom: 28 }
  const plotW = Math.max(width - pad.left - pad.right, 10)
  const plotH = Math.max(height - pad.top - pad.bottom, 10)

  const bounds =
    kind === 's'
      ? axisBounds(series.sMin, series.sMax)
      : kind === 'v'
        ? axisBounds(series.vMin, series.vMax)
        : axisBounds(series.aMin, series.aMax)
  const { lo, hi } = bounds

  const toX = (t: number) => pad.left + (t / duration) * plotW
  const toY = (val: number) => pad.top + ((hi - val) / (hi - lo)) * plotH

  // 标题与纵轴物理量
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = '#1e293b'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(meta.title, 4, 4)
  ctx.font = `10px ${MONO}`
  ctx.fillStyle = '#64748b'
  ctx.textAlign = 'right'
  ctx.fillText(meta.axisLabel, width - pad.right, 6)

  // 纵轴网格与刻度（含正负与零轴）
  const yStep = chooseTickStep(hi - lo, plotH, 46)
  ctx.font = `10px ${MONO}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const val of makeTicks(lo, hi, yStep)) {
    const y = toY(val)
    const zero = Math.abs(val) < yStep * 1e-6
    ctx.strokeStyle = zero ? '#94a3b8' : '#e8edf5'
    ctx.lineWidth = zero ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(pad.left, y)
    ctx.lineTo(width - pad.right, y)
    ctx.stroke()
    ctx.fillStyle = zero ? '#334155' : '#64748b'
    ctx.fillText(formatTick(val, yStep), pad.left - 6, y)
  }

  // 横轴刻度
  const xStep = chooseTickStep(duration, plotW, 70)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const val of makeTicks(0, duration, xStep)) {
    const x = toX(val)
    ctx.strokeStyle = '#e8edf5'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, pad.top)
    ctx.lineTo(x, pad.top + plotH)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    ctx.fillText(formatTick(val, xStep), x, pad.top + plotH + 6)
  }

  // 阶段边界细竖线（轻量标记）
  ctx.save()
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  series.boundaries.forEach((tb) => {
    const x = toX(tb)
    ctx.beginPath()
    ctx.moveTo(x, pad.top)
    ctx.lineTo(x, pad.top + plotH)
    ctx.stroke()
  })
  ctx.restore()

  // 曲线：按阶段解析采样点连线，a-t 图在边界由重复时刻的两点形成竖直阶跃
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i < series.t.length; i++) {
    const x = toX(series.t[i])
    const y = toY(values[i])
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // 当前时刻指示线与圆点（与动画读取同一个 state）
  const curX = toX(state.t)
  const curVal = kind === 's' ? state.s : kind === 'v' ? state.v : state.a
  const curY = toY(curVal)
  ctx.save()
  ctx.setLineDash([4, 3])
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.65)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(curX, pad.top)
  ctx.lineTo(curX, pad.top + plotH)
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = meta.color
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.arc(curX, curY, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // 当前读数标签（靠近曲线点，避免首刻度贴边）
  const label = `${curVal.toFixed(2)} ${meta.unit}`
  ctx.font = `600 10px ${MONO}`
  const labelW = ctx.measureText(label).width
  const labelX = Math.min(
    Math.max(curX + 7, pad.left + 2),
    Math.max(pad.left + 2, width - pad.right - labelW - 4),
  )
  const labelY = Math.min(Math.max(curY - 14, pad.top + 2), pad.top + plotH - 16)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.fillRect(labelX - 3, labelY - 2, labelW + 6, 14)
  ctx.fillStyle = meta.color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(label, labelX, labelY)
}
