/**
 * 运动轨道绘制：阶段进度条 + 标尺 + 路面 + 小车 + 位移/速度箭头
 *
 * 全部位置通过 view.ts 的同一套映射（scale / originX）换算，
 * 物体位置只读取 physics.ts 按 sim.t 解析计算得到的 state.s。
 */

import {
  chooseTickStep,
  formatTick,
  makeTicks,
  type MotionPlan,
  type MotionState,
} from '../physics'
import {
  createMapping,
  speedArrowLength,
  VIEW_MARGIN_PX,
  type ViewRange,
} from '../view'

const CAR_BASE_W = 120
const CAR_BASE_H = 62

const C = {
  text: '#1e293b',
  muted: '#64748b',
  grid: '#e8edf5',
  border: '#dbe3ee',
  blue: '#2563eb',
  blueDark: '#1d4ed8',
  amber: '#d97706',
  green: '#059669',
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

export function drawCar(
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
    ctx.beginPath()
    ctx.arc(0, 0, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = C.hub
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = C.muted
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-3.5, 0)
    ctx.lineTo(3.5, 0)
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  color: string,
) {
  const dir = Math.sign(x2 - x1)
  if (dir === 0 || Math.abs(x2 - x1) < 4) return
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x1, y)
  ctx.lineTo(x2, y)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x2, y)
  ctx.lineTo(x2 - dir * 8, y - 4)
  ctx.lineTo(x2 - dir * 8, y + 4)
  ctx.closePath()
  ctx.fill()
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: MotionPlan,
  state: MotionState,
  range: ViewRange,
) {
  ctx.clearRect(0, 0, width, height)
  const mapping = createMapping(width, range)
  const { scale, originX, carW, toScreen } = mapping

  const barY = 6
  const barH = 22
  const rulerY = 44
  const groundY = Math.max(rulerY + 66, height - 30)
  const carCenterX = toScreen(state.s)
  const carGroundY = groundY
  const carTopY = carGroundY - (CAR_BASE_H / CAR_BASE_W) * carW

  // 阶段分段条：轻量区分阶段边界，高亮当前阶段
  const barX = VIEW_MARGIN_PX
  const barW = Math.max(width - VIEW_MARGIN_PX * 2, 40)
  plan.stages.forEach((st, i) => {
    const x1 = barX + (st.t0 / plan.duration) * barW
    const x2 = barX + (st.t1 / plan.duration) * barW
    const active = i === state.stageIndex
    ctx.fillStyle = active ? 'rgba(37, 99, 235, 0.16)' : '#f1f5f9'
    roundRect(ctx, x1 + 1, barY, Math.max(x2 - x1 - 2, 2), barH, 5)
    ctx.fill()
    if (active) {
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    const label = `${i + 1} · ${st.a > 0 ? '+' : ''}${st.a.toFixed(1)}`
    ctx.font = `600 ${barW / plan.stages.length < 74 ? 10 : 11}px ${SANS}`
    ctx.fillStyle = active ? C.blueDark : C.muted
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, (x1 + x2) / 2, barY + barH / 2, Math.max(x2 - x1 - 6, 10))
  })

  // 标尺：与轨道、箭头共用 scale / originX
  const step = chooseTickStep(range.max - range.min, width - VIEW_MARGIN_PX * 2)
  ctx.font = `11px ${MONO}`
  ctx.textAlign = 'center'
  for (const val of makeTicks(range.min, range.max, step)) {
    const x = originX + val * scale
    if (x < VIEW_MARGIN_PX - 6 || x > width - VIEW_MARGIN_PX + 6) continue
    const zero = Math.abs(val) < step * 1e-6
    ctx.strokeStyle = zero ? C.blue : C.border
    ctx.lineWidth = zero ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(x, rulerY - (zero ? 10 : 6))
    ctx.lineTo(x, rulerY + (zero ? 10 : 6))
    ctx.stroke()
    ctx.fillStyle = zero ? C.blue : C.muted
    ctx.fillText(formatTick(val, step), x, rulerY + 18)
  }
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(VIEW_MARGIN_PX, rulerY)
  ctx.lineTo(width - VIEW_MARGIN_PX, rulerY)
  ctx.stroke()

  // 路面
  const roadGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 18)
  roadGrad.addColorStop(0, C.roadTop)
  roadGrad.addColorStop(1, C.roadBottom)
  ctx.fillStyle = roadGrad
  ctx.fillRect(VIEW_MARGIN_PX, groundY, width - VIEW_MARGIN_PX * 2, 18)
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(VIEW_MARGIN_PX, groundY)
  ctx.lineTo(width - VIEW_MARGIN_PX, groundY)
  ctx.stroke()

  // 位移箭头（从 s₀ 指向当前位置 s）
  const startX = toScreen(plan.params.s0)
  const arrowY = Math.max(rulerY + 34, carTopY - 22)
  drawArrow(ctx, startX, arrowY, carCenterX, C.amber)
  if (Math.abs(carCenterX - startX) > 28) {
    ctx.font = `600 10px ${MONO}`
    ctx.fillStyle = C.amber
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(`s = ${state.s.toFixed(2)} m`, (startX + carCenterX) / 2, arrowY - 4)
  }

  // 速度箭头（方向与速度符号一致）
  const facing: 1 | -1 = state.v < 0 ? -1 : state.v > 0 ? 1 : state.a < 0 ? -1 : 1
  const len = speedArrowLength(state.v, scale)
  if (len > 2) {
    const vy = carTopY - 5
    drawArrow(ctx, carCenterX, vy, carCenterX + facing * len, C.green)
    ctx.font = `600 10px ${MONO}`
    ctx.fillStyle = C.green
    ctx.textAlign = facing > 0 ? 'left' : 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(
      `v = ${state.v.toFixed(2)} m/s`,
      carCenterX + facing * (len + 4),
      vy - 3,
    )
  }

  // 小车：视觉宽度固定，位置由解析 state.s 决定
  const wheelAngle = state.s / Math.max(carW / 2, 1)
  drawCar(ctx, carCenterX, carGroundY, facing, wheelAngle, carW)
}
