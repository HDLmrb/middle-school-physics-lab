/**
 * 竖直运动观察区绘制（窄高版）：地面、高度标尺、初始位置、最高点标记、
 * 小球、速度箭头（随运动变向，最高点为零）与恒定向下的加速度箭头。
 * 绘图坐标仅依据画布宽高自适应缩放，不参与任何物理计算。
 */
import {
  formatTick,
  makeTicks,
  niceStep,
  viewMaxHeight,
  type VerticalPlan,
  type VerticalState,
} from '../physics'

const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'
const BLUE = '#2563eb'
const AMBER = '#d97706'
const GREEN = '#059669'
const TEXT = '#1e293b'
const MUTED = '#64748b'

function tag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  bg: string,
  baseline: CanvasTextBaseline,
) {
  ctx.font = `600 11px ${SANS}`
  const w = ctx.measureText(text).width + 10
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(x, baseline === 'bottom' ? y - 17 : y, w, 17, 4)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 5, baseline === 'bottom' ? y - 8.5 : y + 8.5)
}

export function drawVerticalStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: VerticalPlan,
  state: VerticalState,
) {
  ctx.clearRect(0, 0, width, height)
  const left = 48
  const right = width - 14
  const top = 26
  const groundY = height - 28
  const plotH = Math.max(groundY - top, 20)
  const maxH = viewMaxHeight(plan)
  const toY = (h: number) => groundY - (Math.max(0, Math.min(h, maxH)) / maxH) * plotH
  const axisX = left + (right - left) * 0.54

  // 高度标尺与水平网格
  const step = niceStep(maxH / 5)
  ctx.font = `11px ${MONO}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const val of makeTicks(0, maxH, step)) {
    const y = toY(val)
    ctx.strokeStyle = val === 0 ? '#94a3b8' : '#e8edf5'
    ctx.lineWidth = val === 0 ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(left, y)
    ctx.lineTo(right, y)
    ctx.stroke()
    ctx.fillStyle = MUTED
    ctx.fillText(formatTick(val, step), left - 7, y)
  }
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = MUTED
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('高度 h (m)', 4, 4)

  // 地面
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(left, groundY, right - left, 3)
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 1
  for (let x = left + 4; x < right; x += 12) {
    ctx.beginPath()
    ctx.moveTo(x, groundY + 3)
    ctx.lineTo(x - 6, groundY + 9)
    ctx.stroke()
  }
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = GREEN
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.fillText('地面 h = 0', right, groundY + 10)

  // 竖直运动轴线
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.moveTo(axisX, top)
  ctx.lineTo(axisX, groundY)
  ctx.stroke()
  ctx.setLineDash([])

  // 初始位置标记 h0
  if (plan.params.h0 > 1e-6) {
    const y0 = toY(plan.params.h0)
    ctx.strokeStyle = BLUE
    ctx.lineWidth = 1.2
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(left, y0)
    ctx.lineTo(right, y0)
    ctx.stroke()
    ctx.setLineDash([])
    tag(ctx, `初始位置 h₀=${plan.params.h0.toFixed(1)} m`, left + 4, y0 - 3, BLUE, '#eff6ff', 'bottom')
  }

  // 最高点标记（仅竖直上抛）
  if (plan.hApex !== null) {
    const yApex = toY(plan.hApex)
    ctx.strokeStyle = AMBER
    ctx.lineWidth = 1.2
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(left, yApex)
    ctx.lineTo(right, yApex)
    ctx.stroke()
    ctx.setLineDash([])
    tag(ctx, `最高点 ${plan.hApex.toFixed(2)} m`, left + 4, yApex - 3, AMBER, '#fffbeb', 'bottom')
  }

  // 小球
  const ballY = toY(state.h)
  const radius = 11
  ctx.fillStyle = state.phase === 'landed' ? '#94a3b8' : BLUE
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(axisX, ballY, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // 速度箭头：向上为正，v>0 向上、v<0 向下，v=0 不画箭头
  const vText = `v = ${state.v.toFixed(2)} m/s`
  ctx.font = `600 11px ${MONO}`
  if (Math.abs(state.v) > 0.005) {
    const maxV = Math.max(Math.abs(plan.params.v0), Math.abs(plan.vLand), 1)
    const arrowLen = Math.min(74, Math.max(20, (Math.abs(state.v) / maxV) * (plotH * 0.16)))
    const dir = state.v > 0 ? -1 : 1
    const ax = axisX + 30
    const y1 = ballY
    const y2 = Math.min(groundY - 2, Math.max(top + 2, ballY + dir * arrowLen))
    ctx.strokeStyle = BLUE
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(ax, y1)
    ctx.lineTo(ax, y2)
    ctx.stroke()
    ctx.fillStyle = BLUE
    ctx.beginPath()
    ctx.moveTo(ax, y2)
    ctx.lineTo(ax - 5, y2 - dir * 7)
    ctx.lineTo(ax + 5, y2 - dir * 7)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = BLUE
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(vText, ax + 9, (y1 + y2) / 2)
  } else {
    ctx.fillStyle = BLUE
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('v = 0（最高点）', axisX + 24, ballY)
  }

  // 加速度箭头：恒向下（a = -g）
  const axA = axisX - 30
  const aLen = Math.min(36, Math.max(14, groundY - ballY - 2))
  const ay2 = Math.min(groundY - 2, ballY + aLen)
  ctx.strokeStyle = GREEN
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(axA, ballY)
  ctx.lineTo(axA, ay2)
  ctx.stroke()
  ctx.fillStyle = GREEN
  ctx.beginPath()
  ctx.moveTo(axA, ay2)
  ctx.lineTo(axA - 5, ay2 - 7)
  ctx.lineTo(axA + 5, ay2 - 7)
  ctx.closePath()
  ctx.fill()
  ctx.font = `600 11px ${MONO}`
  ctx.fillStyle = GREEN
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(`a = −${plan.params.g.toFixed(1)}`, axA - 7, ballY + aLen / 2)

  // 当前状态文字
  ctx.font = `600 11px ${SANS}`
  ctx.fillStyle = state.phase === 'landed' ? '#b45309' : TEXT
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  const phaseText =
    state.phase === 'landed'
      ? `已落地 · 仿真结束 · t = ${plan.tLand.toFixed(2)} s`
      : `当前高度 ${state.h.toFixed(2)} m · t = ${state.t.toFixed(2)} s`
  ctx.fillText(phaseText, right, 4)
}
