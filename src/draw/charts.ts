/**
 * s-t / v-t / a-t 三张图像的绘制
 *
 * 三张图使用同一个采样序列（series）与同一个仿真状态（state），
 * 物理量全部来自 physics.ts 的统一计算，图像内部不重复实现任何公式。
 */

import {
  formatTick,
  makeTicks,
  niceStep,
  type MotionSeries,
  type MotionState,
} from '../physics'

export type ChartKind = 's' | 'v' | 'a'

interface ChartMeta {
  title: string
  axisLabel: string
  unit: string
  color: string
  decimals: number
}

const META: Record<ChartKind, ChartMeta> = {
  s: { title: 's–t 位移—时间', axisLabel: 's (m)', unit: 'm', color: '#d97706', decimals: 2 },
  v: { title: 'v–t 速度—时间', axisLabel: 'v (m/s)', unit: 'm/s', color: '#2563eb', decimals: 2 },
  a: { title: 'a–t 加速度—时间', axisLabel: 'a (m/s²)', unit: 'm/s²', color: '#059669', decimals: 2 },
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

function pickSeries(series: MotionSeries, kind: ChartKind): number[] {
  return kind === 's' ? series.s : kind === 'v' ? series.v : series.a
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
  const duration = series.params.duration

  const pad = { left: 46, right: 14, top: 36, bottom: 32 }
  const plotW = Math.max(width - pad.left - pad.right, 10)
  const plotH = Math.max(height - pad.top - pad.bottom, 10)

  // 纵轴范围：包含零轴，正确显示正负值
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

  // 标题
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = '#1e293b'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(meta.title, 4, 4)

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

  // 轴标题
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = '#475569'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText(meta.axisLabel, 4, pad.top - 4)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  ctx.fillText('t (s)', width - 4, height - 2)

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

  // v-t 有向面积 = 位移（保留原有教学呈现）
  if (kind === 'v') {
    const zeroY = toY(0)
    const curX = toX(state.t)
    ctx.fillStyle = state.s >= 0 ? '#2563eb' : '#d97706'
    ctx.globalAlpha = 0.16
    ctx.beginPath()
    ctx.moveTo(toX(0), zeroY)
    for (let i = 0; i < series.t.length; i++) {
      if (series.t[i] > state.t) break
      ctx.lineTo(toX(series.t[i]), toY(values[i]))
    }
    ctx.lineTo(curX, toY(state.v))
    ctx.lineTo(curX, zeroY)
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
  }

  // 当前时刻指示线与追踪点（三图共用同一 state.t）
  const curX = toX(state.t)
  const curValue = kind === 's' ? state.s : kind === 'v' ? state.v : state.a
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

  // 数值标签
  const label = `${kind} = ${curValue.toFixed(meta.decimals)} ${meta.unit}`
  ctx.font = `11px ${MONO}`
  const labelW = ctx.measureText(label).width + 14
  const boxX = Math.min(Math.max(curX - labelW / 2, pad.left), width - pad.right - labelW)
  const boxY = curY > pad.top + 34 ? curY - 32 : curY + 12
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)'
  roundRect(ctx, boxX, boxY, labelW, 22, 6)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, boxX + 7, boxY + 11)
}
