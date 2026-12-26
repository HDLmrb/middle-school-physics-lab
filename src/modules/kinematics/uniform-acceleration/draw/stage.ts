/**
 * 轨道绘制：标尺 + 路面 + 小车 + 位移箭头 + 速度箭头
 *
 * 所有元素都通过 view.ts 的同一套映射（scale / originX）换算到屏幕，
 * 小车视觉尺寸 = CAR_LENGTH_M × scale（并夹取上下限），因此标尺缩放时小车同步缩放。
 */

import {
  chooseTickStep,
  formatTick,
  makeTicks,
  type MotionState,
} from '../physics'
import { CAR_LENGTH_M, createMapping, speedArrowLength, type ViewRange } from '../view'

const CAR_BASE_W = 120
const CAR_BASE_H = 62
const WHEEL_R = 9

const C = {
  text: '#1e293b',
  muted: '#64748b',
  grid: '#e8edf5',
  border: '#dbe3ee',
  blue: '#2563eb',
  blueDark: '#1d4ed8',
  amber: '#d97706',
  window: '#bfdbfe',
  tire: '#1e293b',
  hub: '#cbd5e1',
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

/** 以 centerX 为中心、groundY 为地面线绘制小车；carW 决定整体缩放 */
function drawCar(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  facing: 1 | -1,
  wheelAngle: number,
  carW: number,
) {
  const k = carW / CAR_BASE_W
  ctx.save()
  ctx.translate(centerX, groundY)
  ctx.scale(facing * k, k)
  ctx.translate(-CAR_BASE_W / 2, -CAR_BASE_H)

  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)'
  ctx.beginPath()
  ctx.ellipse(60, 57, 48, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = C.blue
  ctx.strokeStyle = C.blueDark
  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(12, 44)
  ctx.lineTo(18, 27)
  ctx.quadraticCurveTo(20, 22, 27, 22)
  ctx.lineTo(74, 22)
  ctx.quadraticCurveTo(82, 22, 88, 29)
  ctx.lineTo(101, 38)
  ctx.quadraticCurveTo(106, 40, 106, 44)
  ctx.lineTo(106, 48)
  ctx.lineTo(12, 48)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = C.window
  ctx.beginPath()
  ctx.moveTo(28, 26)
  ctx.lineTo(48, 26)
  ctx.lineTo(48, 39)
  ctx.lineTo(22, 39)
  ctx.lineTo(25, 29)
  ctx.quadraticCurveTo(26, 26, 28, 26)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(54, 26)
  ctx.lineTo(72, 26)
  ctx.quadraticCurveTo(78, 26, 82, 31)
  ctx.lineTo(91, 39)
  ctx.lineTo(54, 39)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#fbbf24'
  roundRect(ctx, 101, 38, 6, 5, 2)
  ctx.fill()

  for (const wx of [32, 86]) {
    ctx.save()
    ctx.translate(wx, 48)
    ctx.rotate(wheelAngle)
    ctx.fillStyle = C.tire
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, WHEEL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = C.hub
    ctx.beginPath()
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, -8)
    ctx.lineTo(0, -4)
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  y: number,
  color: string,
  width = 3,
) {
  const dir = endX >= startX ? 1 : -1
  const len = Math.abs(endX - startX)
  if (len < 1) return
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(startX, y)
  ctx.lineTo(endX - dir * Math.min(8, len * 0.5), y)
  ctx.stroke()
  const head = Math.min(10, len)
  ctx.beginPath()
  ctx.moveTo(endX, y)
  ctx.lineTo(endX - dir * head, y - 6)
  ctx.lineTo(endX - dir * head, y + 6)
  ctx.closePath()
  ctx.fill()
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'center',
  baseline: CanvasTextBaseline = 'bottom',
) {
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  const w = ctx.measureText(text).width
  const half = align === 'center' ? w / 2 : 0
  const clampedX = Math.min(Math.max(x, half + 6), ctx.canvas.clientWidth - half - 6)
  ctx.fillText(text, clampedX, y)
}

/**
 * @param range 当前显示范围（由调用方平滑维护，运动中保持稳定）
 */
export function drawStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: MotionState,
  range: ViewRange,
) {
  ctx.clearRect(0, 0, width, height)

  const map = createMapping(width, range)
  const roadTop = 12
  const roadBottom = height - 44
  const groundY = roadBottom - 26
  const axisY = height - 34
  const carX = map.toScreen(state.s)
  const carH = (CAR_BASE_H / CAR_BASE_W) * map.carW

  // —— 标尺 ——
  const step = chooseTickStep(range.max - range.min, width - 32)
  ctx.font = `11px ${MONO}`
  ctx.fillStyle = C.muted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(8, axisY)
  ctx.lineTo(width - 8, axisY)
  ctx.stroke()
  ctx.setLineDash([])

  for (const tick of makeTicks(range.min, range.max, step)) {
    const x = map.toScreen(tick)
    if (x < 26 || x > width - 26) continue
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, axisY)
    ctx.lineTo(x, axisY + 8)
    ctx.stroke()
    ctx.fillStyle = C.muted
    ctx.fillText(`${formatTick(tick, step)} m`, x, axisY + 12)
  }

  // —— 路面 ——
  const roadGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom)
  roadGrad.addColorStop(0, C.roadTop)
  roadGrad.addColorStop(1, C.roadBottom)
  ctx.fillStyle = roadGrad
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  roundRect(ctx, 0.5, roadTop + 0.5, width - 1, roadBottom - roadTop - 1, 12)
  ctx.fill()
  ctx.stroke()

  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.setLineDash([18, 18])
  ctx.beginPath()
  ctx.moveTo(0, groundY - 6)
  ctx.lineTo(width, groundY - 6)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, groundY + 2)
  ctx.lineTo(width, groundY + 2)
  ctx.stroke()

  // —— 零点标记（与小车初始位置一致）——
  const originX = map.toScreen(0)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.moveTo(originX, roadTop + 24)
  ctx.lineTo(originX, roadBottom - 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(originX, roadBottom - 2)
  ctx.lineTo(originX, axisY)
  ctx.stroke()
  drawLabel(ctx, '起点 x=0', originX, roadTop + 8, C.muted, 'center', 'top')

  // —— 位移箭头：长度即真实位移（同一 scale）——
  const dispLen = Math.abs(carX - originX)
  if (dispLen > 3) {
    const y = groundY + 12
    drawArrow(ctx, originX, carX, y, C.amber, 2.5)
    drawLabel(
      ctx,
      `s = ${state.s.toFixed(2)} m`,
      (originX + carX) / 2,
      y - 6,
      C.amber,
      'center',
      'bottom',
    )
  }

  // —— 小车 ——
  const wheelAngle = (state.s * map.scale) / ((WHEEL_R * map.carW) / CAR_BASE_W)
  drawCar(ctx, carX, groundY, state.v < 0 ? -1 : 1, wheelAngle, map.carW)

  // —— 速度箭头：长度按统一比例（该速度下 0.5 s 通过的距离）——
  const arrowY = groundY - carH - 14
  const len = speedArrowLength(state.v, map.scale)
  const dir = state.v < 0 ? -1 : 1
  const startX = carX + dir * 6
  const endX = Math.min(Math.max(startX + dir * len, 12), width - 12)
  if (Math.abs(state.v) > 0.005) {
    drawArrow(ctx, startX, endX, arrowY, C.blue, 3)
  } else {
    ctx.fillStyle = C.blue
    ctx.beginPath()
    ctx.arc(carX, arrowY, 4, 0, Math.PI * 2)
    ctx.fill()
  }
  drawLabel(ctx, `v = ${state.v.toFixed(2)} m/s`, (startX + endX) / 2, arrowY - 8, C.text)

  return { map, carX, originX, halfWidthM: CAR_LENGTH_M / 2 }
}
