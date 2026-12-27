/**
 * 双车运动轨道绘制（阶段 C 真实物理联动）。
 *
 * 视觉结构直接继承 uniform-acceleration/draw/stage.ts：
 *  标尺刻度、路面渐变、小车造型、车轮与速度箭头全部沿用原模型比例体系；
 *  标尺映射与刻度工具直接复用原模型 view.ts / physics.ts 的纯函数，不重复实现。
 *
 * 双车扩展：
 *  - A、B 两车共用同一物理位置坐标系，上下错层避免遮挡；
 *  - 车身、速度箭头、A/B 标签使用各自固定颜色（蓝 / 琥珀）；
 *  - 实时显示两车间距 d = |xA - xB|，位置重合时突出相遇 / 追上瞬间；
 *  - 事件参考线来自 solveCoincidences 的真实结果，不保留示例交点。
 */

import {
  chooseTickStep,
  formatTick,
  makeTicks,
} from '../../uniform-acceleration/physics'
import { createMapping, speedArrowLength, type ViewRange } from '../../uniform-acceleration/view'
import type { CoincidenceEvent, DualCarState } from '../physics'
import { CAR_COLORS } from '../prototypeData'

const CAR_BASE_W = 120
const CAR_BASE_H = 62
const WHEEL_R = 9

const C = {
  text: '#1e293b',
  muted: '#64748b',
  border: '#dbe3ee',
  tire: '#1e293b',
  hub: '#cbd5e1',
  roadTop: '#f8fafc',
  roadBottom: '#eef2f7',
}

const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

interface CarPalette {
  body: string
  dark: string
  window: string
}

const PALETTE_A: CarPalette = {
  body: CAR_COLORS.a,
  dark: CAR_COLORS.aDark,
  window: CAR_COLORS.aWindow,
}
const PALETTE_B: CarPalette = {
  body: CAR_COLORS.b,
  dark: CAR_COLORS.bDark,
  window: CAR_COLORS.bWindow,
}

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

/** 与单车模型完全相同的车身轮廓，仅以 palette 区分 A / B 两车 */
function drawCar(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  facing: 1 | -1,
  wheelAngle: number,
  carW: number,
  palette: CarPalette,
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

  ctx.fillStyle = palette.body
  ctx.strokeStyle = palette.dark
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

  ctx.fillStyle = palette.window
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

export interface StageDrawOptions {
  /** solveCoincidences 的真实有效事件（按时间升序） */
  events?: readonly CoincidenceEvent[]
  /** 两车是否在整个观察时段内持续重合 */
  alwaysCoincident?: boolean
  /** isCoincidentAt(params, t) 的当前判定 */
  coincidentNow?: boolean
}

export function drawDualStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: DualCarState,
  range: ViewRange,
  options: StageDrawOptions = {},
) {
  ctx.clearRect(0, 0, width, height)

  const map = createMapping(width, range)
  const roadTop = 10
  const roadBottom = height - 42
  const axisY = height - 30
  const groundA = roadTop + 76
  const groundB = roadTop + 152

  // —— 路面（与单车模型一致的浅色渐变圆角卡片）——
  const roadGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom)
  roadGrad.addColorStop(0, C.roadTop)
  roadGrad.addColorStop(1, C.roadBottom)
  ctx.fillStyle = roadGrad
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  roundRect(ctx, 0.5, roadTop + 0.5, width - 1, roadBottom - roadTop - 1, 12)
  ctx.fill()
  ctx.stroke()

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

  // —— 两条平行轨道线（共用同一位置标尺）——
  for (const gy of [groundA, groundB]) {
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 2
    ctx.setLineDash([18, 18])
    ctx.beginPath()
    ctx.moveTo(0, gy - 6)
    ctx.lineTo(width, gy - 6)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, gy + 2)
    ctx.lineTo(width, gy + 2)
    ctx.stroke()
  }

  // —— 零点标记 ——
  const originX = map.toScreen(0)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.moveTo(originX, roadTop + 20)
  ctx.lineTo(originX, roadBottom - 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(originX, roadBottom - 2)
  ctx.lineTo(originX, axisY)
  ctx.stroke()
  drawLabel(ctx, '起点 x=0', 10, roadTop + 7, C.muted, 'left', 'top')

  // —— 真实追及 / 相遇事件参考线（全部有效事件按时间顺序显示）——
  const events = options.events ?? []
  for (const ev of events) {
    if (!Number.isFinite(ev.x)) continue
    const ex = map.toScreen(ev.x)
    const isInitial = ev.kind === 'initial'
    const isTangent = ev.tangent
    ctx.strokeStyle = isInitial
      ? 'rgba(100, 116, 139, 0.55)'
      : isTangent
        ? 'rgba(37, 99, 235, 0.55)'
        : 'rgba(217, 119, 6, 0.55)'
    ctx.lineWidth = 2
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(ex, roadTop + 30)
    ctx.lineTo(ex, roadBottom)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = isInitial ? '#64748b' : isTangent ? CAR_COLORS.a : CAR_COLORS.b
    ctx.beginPath()
    ctx.arc(ex, roadTop + 20, 4, 0, Math.PI * 2)
    ctx.fill()
    const tag =
      ev.kind === 'continuous'
        ? '持续重合'
        : `${isInitial ? '初始重合' : isTangent ? '临界接触' : '追上 / 相遇'} t=${ev.t.toFixed(2)}s`
    drawLabel(ctx, tag, ex, roadTop + 2, isInitial ? C.muted : isTangent ? CAR_COLORS.aDark : CAR_COLORS.bDark, 'center', 'top')
  }

  const carAX = map.toScreen(frame.carA.x)
  const carBX = map.toScreen(frame.carB.x)
  const carH = (CAR_BASE_H / CAR_BASE_W) * map.carW

  // —— 两车间距标注（共用同一坐标系的横向测量线）——
  const gapY = (groundA + groundB) / 2 + 4
  const close = options.coincidentNow || options.alwaysCoincident || frame.gap < 0.05
  if (!close && Math.abs(carAX - carBX) > 4) {
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(carAX, gapY)
    ctx.lineTo(carBX, gapY)
    ctx.stroke()
    for (const gx of [carAX, carBX]) {
      ctx.beginPath()
      ctx.moveTo(gx, gapY - 5)
      ctx.lineTo(gx, gapY + 5)
      ctx.stroke()
    }
    drawLabel(ctx, `d = ${frame.gap.toFixed(2)} m`, (carAX + carBX) / 2, gapY - 6, C.text)
  } else if (close) {
    ctx.fillStyle = 'rgba(217, 119, 6, 0.16)'
    ctx.beginPath()
    ctx.arc(carAX, gapY, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = CAR_COLORS.bDark
    ctx.beginPath()
    ctx.arc(carAX, gapY, 5, 0, Math.PI * 2)
    ctx.fill()
    // 简短间距提示放在 B 车速度箭头反侧，避免与速度标签重叠；真实事件含义由顶部事件标签承担
    const labelRight = frame.carB.v >= 0
    drawLabel(
      ctx,
      'd = 0.00 m',
      carAX + (labelRight ? -44 : 44),
      gapY - 18,
      CAR_COLORS.bDark,
      labelRight ? 'right' : 'left',
    )
  }

  // —— A 车（上层）——
  const wheelA = (frame.carA.x * map.scale) / ((WHEEL_R * map.carW) / CAR_BASE_W)
  drawCar(ctx, carAX, groundA, frame.carA.v < 0 ? -1 : 1, wheelA, map.carW, PALETTE_A)
  const arrowYA = groundA - carH - 12
  const lenA = speedArrowLength(frame.carA.v, map.scale)
  const dirA = frame.carA.v < 0 ? -1 : 1
  const startA = carAX + dirA * 6
  const endA = Math.min(Math.max(startA + dirA * lenA, 12), width - 12)
  if (Math.abs(frame.carA.v) > 0.005) {
    drawArrow(ctx, startA, endA, arrowYA, CAR_COLORS.a, 3)
  }
  drawLabel(ctx, `A  v = ${frame.carA.v.toFixed(2)} m/s`, (startA + endA) / 2, arrowYA - 6, CAR_COLORS.aDark)

  // —— B 车（下层）——
  const wheelB = (frame.carB.x * map.scale) / ((WHEEL_R * map.carW) / CAR_BASE_W)
  drawCar(ctx, carBX, groundB, frame.carB.v < 0 ? -1 : 1, wheelB, map.carW, PALETTE_B)
  const arrowYB = groundB - carH - 12
  const lenB = speedArrowLength(frame.carB.v, map.scale)
  const dirB = frame.carB.v < 0 ? -1 : 1
  const startB = carBX + dirB * 6
  const endB = Math.min(Math.max(startB + dirB * lenB, 12), width - 12)
  if (Math.abs(frame.carB.v) > 0.005) {
    drawArrow(ctx, startB, endB, arrowYB, CAR_COLORS.b, 3)
  }
  drawLabel(ctx, `B  v = ${frame.carB.v.toFixed(2)} m/s`, (startB + endB) / 2, arrowYB - 6, CAR_COLORS.bDark)
}
