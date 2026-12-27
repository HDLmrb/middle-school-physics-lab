/**
 * 汽车刹车情景道路与汽车绘制
 *
 * 复用 view.ts 的同一套位置映射与 physics.ts 的刻度工具；
 * 汽车位置、速度、阶段与距离标记全部读取 braking.ts 的解析状态与计划。
 */

import { chooseTickStep, formatTick, makeTicks, type MotionState } from '../physics'
import { kmhToMs, msToKmh, type BrakePlan } from '../braking'
import { createMapping, VIEW_MARGIN_PX, type ViewRange } from '../view'
import { drawCar } from './stage'

const C = {
  text: '#1e293b',
  muted: '#64748b',
  border: '#dbe3ee',
  blue: '#2563eb',
  blueDark: '#1d4ed8',
  amber: '#d97706',
  green: '#059669',
  roadTop: '#f8fafc',
  roadBottom: '#eef2f7',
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

function drawSpan(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
) {
  if (Math.abs(x2 - x1) < 4) return
  const dir = Math.sign(x2 - x1)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(x1, y)
  ctx.lineTo(x2, y)
  ctx.stroke()
  const size = 5
  for (const [tip, sign] of [[x1, -dir], [x2, dir]] as const) {
    ctx.beginPath()
    ctx.moveTo(tip, y)
    ctx.lineTo(tip + sign * size * 1.6, y - size * 0.7)
    ctx.lineTo(tip + sign * size * 1.6, y + size * 0.7)
    ctx.closePath()
    ctx.fill()
  }
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  bottomY: number,
  color: string,
  label: string,
  labelY: number,
  align: CanvasTextAlign,
) {
  ctx.save()
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x, topY)
  ctx.lineTo(x, bottomY)
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, bottomY, 3, 0, Math.PI * 2)
  ctx.fill()

  ctx.font = `600 10px ${SANS}`
  ctx.textAlign = align
  ctx.textBaseline = 'bottom'
  ctx.fillText(label, x, labelY)
}

export function drawBrakeStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: BrakePlan,
  state: MotionState,
  range: ViewRange,
) {
  ctx.clearRect(0, 0, width, height)
  const mapping = createMapping(width, range)
  const { scale, originX, carW: mappedCarW, toScreen } = mapping
  const carW = Math.min(mappedCarW, 64)

  const barY = 2
  const barH = 18
  const rulerY = 36
  const distY = rulerY + 30
  const groundY = Math.max(rulerY + 68, height - 36)
  const labelY = groundY + 24
  const roadW = Math.max(width - VIEW_MARGIN_PX * 2, 40)

  // 阶段状态条：仅显示有效阶段，高亮当前阶段
  const phases = [
    { label: '反应 a=0', t0: 0, t1: plan.tr, active: state.stageIndex === 0 },
    { label: `制动 a=−${plan.b.toFixed(1)}`, t0: plan.tr, t1: plan.tStop, active: state.stageIndex === 1 },
    { label: '停止 a=0', t0: plan.tStop, t1: plan.duration, active: state.stageIndex === 2 },
  ].filter((p) => p.t1 - p.t0 > 1e-9)

  const barX = VIEW_MARGIN_PX
  const barW = roadW
  phases.forEach((p) => {
    const x1 = barX + (p.t0 / plan.duration) * barW
    const x2 = barX + (p.t1 / plan.duration) * barW
    ctx.fillStyle = p.active ? 'rgba(37, 99, 235, 0.16)' : '#f1f5f9'
    roundRect(ctx, x1 + 1, barY, Math.max(x2 - x1 - 2, 2), barH, 5)
    ctx.fill()
    if (p.active) {
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    const segW = x2 - x1
    ctx.font = `600 ${segW / Math.max(p.label.length, 1) < 6 ? 9 : 10}px ${SANS}`
    ctx.fillStyle = p.active ? C.blueDark : C.muted
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(p.label, (x1 + x2) / 2, barY + barH / 2, Math.max(segW - 6, 10))
  })

  // 右上角当前状态：运动阶段、当前速度（m/s 与 km/h）与总停车距离
  ctx.font = `600 10px ${SANS}`
  ctx.fillStyle = C.text
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  const phaseLabel = ['反应阶段', '制动阶段', '停止阶段'][state.stageIndex] ?? '停止阶段'
  ctx.fillText(
    `${phaseLabel} · v ${state.v.toFixed(2)} m/s (${msToKmh(state.v).toFixed(1)} km/h) · 总停车距离 ${plan.sStop.toFixed(2)} m`,
    width - VIEW_MARGIN_PX,
    rulerY - 6,
  )

  // 标尺：与道路、标记、汽车共用 mapping
  const step = chooseTickStep(range.max - range.min, roadW)
  ctx.font = `10px ${MONO}`
  ctx.textAlign = 'center'
  for (const val of makeTicks(range.min, range.max, step)) {
    const x = originX + val * scale
    if (x < VIEW_MARGIN_PX - 6 || x > width - VIEW_MARGIN_PX + 6) continue
    const zero = Math.abs(val) < step * 1e-6
    ctx.strokeStyle = zero ? C.blue : C.border
    ctx.lineWidth = zero ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(x, rulerY - (zero ? 7 : 4))
    ctx.lineTo(x, rulerY + (zero ? 7 : 4))
    ctx.stroke()
    ctx.fillStyle = zero ? C.blue : C.muted
    ctx.textBaseline = 'top'
    ctx.fillText(formatTick(val, step), x, rulerY + 5)
  }
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(VIEW_MARGIN_PX, rulerY)
  ctx.lineTo(width - VIEW_MARGIN_PX, rulerY)
  ctx.stroke()

  const x0 = toScreen(0)
  const xr = toScreen(plan.sr)
  const xs = toScreen(plan.sStop)
  const markTop = rulerY + 2
  const markBottom = groundY

  // 反应距离与制动距离标注
  if (plan.hasReaction && plan.sr > 0.05) {
    drawSpan(ctx, x0, xr, distY, C.amber)
    ctx.font = `600 10px ${MONO}`
    ctx.fillStyle = C.amber
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(`反应 ${plan.sr.toFixed(1)} m`, (x0 + xr) / 2, distY - 3)
  }
  if (plan.hasBraking && plan.sb > 0.05) {
    drawSpan(ctx, xr, xs, distY, C.blue)
    ctx.font = `600 10px ${MONO}`
    ctx.fillStyle = C.blue
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(`制动 ${plan.sb.toFixed(1)} m`, (xr + xs) / 2, distY - 3)
  }

  // 路面与简洁车道虚线
  const roadGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 16)
  roadGrad.addColorStop(0, C.roadTop)
  roadGrad.addColorStop(1, C.roadBottom)
  ctx.fillStyle = roadGrad
  ctx.fillRect(VIEW_MARGIN_PX, groundY, roadW, 16)
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(VIEW_MARGIN_PX, groundY)
  ctx.lineTo(width - VIEW_MARGIN_PX, groundY)
  ctx.stroke()
  ctx.save()
  ctx.setLineDash([12, 10])
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(VIEW_MARGIN_PX, groundY + 8)
  ctx.lineTo(width - VIEW_MARGIN_PX, groundY + 8)
  ctx.stroke()
  ctx.restore()

  // 起点、反应结束位置与最终停车位置标记
  const closeMarks = Math.abs(xs - xr) < 96
  if (plan.hasReaction && plan.sr > 0.05) {
    drawMarker(ctx, xr, markTop, markBottom, C.amber, `反应结束 ${plan.sr.toFixed(1)} m`, labelY, 'right')
  }
  if (plan.sStop > 0.05) {
    drawMarker(ctx, xs, markTop, markBottom, C.green, `停车 ${plan.sStop.toFixed(1)} m`, labelY,
      closeMarks ? 'left' : 'center')
  }
  ctx.font = `600 10px ${SANS}`
  ctx.fillStyle = C.muted
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText('起点', VIEW_MARGIN_PX, labelY)

  // 汽车：位置来自解析状态，车轮转动仅作视觉提示，不参与物理计算
  const carCenterX = toScreen(state.s)
  const wheelAngle = state.s / Math.max(carW / 2, 1)
  drawCar(ctx, carCenterX, groundY, 1, wheelAngle, carW)
}

/** 供读数区展示：初速度 km/h 与内部 m/s 对照 */
export function brakeSpeedSummary(plan: BrakePlan): string {
  return `${plan.params.v0Kmh} km/h = ${kmhToMs(plan.params.v0Kmh).toFixed(2)} m/s`
}
