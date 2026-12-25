// Canvas 绘制层：每一帧根据物理仿真时间直接绘制小车、速度箭头与 v–t 图像

import {
  T_MAX,
  createMapping,
  displacement,
  makeTicks,
  trackRange,
  turningTime,
  velocity,
} from './physics'

export interface SimState {
  t: number
  v0: number
  a: number
}

const CAR_W = 120
const CAR_H = 62
const WHEEL_R = 9

const C = {
  text: '#1e293b',
  muted: '#64748b',
  grid: '#e8edf5',
  border: '#dbe3ee',
  zero: '#94a3b8',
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

function drawCar(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  facing: 1 | -1,
  wheelAngle: number,
) {
  ctx.save()
  // 以小车中心为轴水平翻转，使车头朝向运动方向
  ctx.translate(centerX, groundY - CAR_H)
  ctx.translate(CAR_W / 2, 0)
  ctx.scale(facing, 1)
  ctx.translate(-CAR_W / 2, 0)

  // 地面投影
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)'
  ctx.beginPath()
  ctx.ellipse(60, 57, 48, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  // 车身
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

  // 车窗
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

  // 车灯
  ctx.fillStyle = '#fbbf24'
  roundRect(ctx, 101, 38, 6, 5, 2)
  ctx.fill()

  // 车轮（按行驶距离滚动，不打滑）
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

/** 绘制运动轨道：刻度轴 + 路面 + 小车 + 速度箭头 */
export function drawStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sim: SimState,
) {
  ctx.clearRect(0, 0, width, height)

  const range = trackRange(sim.v0, sim.a)
  const map = createMapping(width, CAR_W, range)
  const roadTop = 12
  const roadBottom = height - 44
  const groundY = roadBottom - 26
  const axisY = height - 34

  const s = displacement(sim.v0, sim.a, sim.t)
  const v = velocity(sim.v0, sim.a, sim.t)
  const carX = map.toScreen(s)

  // 刻度轴
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(8, axisY)
  ctx.lineTo(width - 8, axisY)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.font = `11px ${MONO}`
  ctx.fillStyle = C.muted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const tick of makeTicks(range.min, range.max, 8)) {
    const x = map.toScreen(tick)
    if (x < 24 || x > width - 24) continue
    ctx.strokeStyle = '#94a3b8'
    ctx.beginPath()
    ctx.moveTo(x, axisY)
    ctx.lineTo(x, axisY + 8)
    ctx.stroke()
    ctx.fillText(`${tick.toFixed(0)} m`, x, axisY + 12)
  }

  // 起点标记（竖线部分）
  const originX = map.toScreen(0)
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(originX, roadBottom - 2)
  ctx.lineTo(originX, axisY)
  ctx.stroke()

  // 路面
  const roadGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom)
  roadGrad.addColorStop(0, C.roadTop)
  roadGrad.addColorStop(1, C.roadBottom)
  ctx.fillStyle = roadGrad
  ctx.strokeStyle = C.border
  ctx.lineWidth = 1
  roundRect(ctx, 0.5, roadTop + 0.5, width - 1, roadBottom - roadTop - 1, 12)
  ctx.fill()
  ctx.stroke()

  // 路面中线虚线与路沿线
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

  // 起点文字（需画在路面之后，避免被路面覆盖）
  ctx.fillStyle = C.muted
  ctx.font = `11px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText('起点 x=0', Math.min(Math.max(originX, 34), width - 34), roadTop + 8)
  // 起点参考线（贯穿路面）
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.moveTo(originX, roadTop + 24)
  ctx.lineTo(originX, roadBottom - 2)
  ctx.stroke()
  ctx.setLineDash([])

  // 小车：位置由当前位移映射得到
  const wheelAngle = (s * map.scale) / WHEEL_R
  drawCar(ctx, carX, groundY, v < 0 ? -1 : 1, wheelAngle)

  // 速度箭头：长度与方向随瞬时速度实时变化
  const absV = Math.abs(v)
  const vRef = Math.max(Math.abs(sim.v0), Math.abs(velocity(sim.v0, sim.a, T_MAX)), 10)
  const maxLen = 110
  const len = Math.min(absV / vRef, 1) * maxLen
  const dir = v < 0 ? -1 : 1
  const arrowY = groundY - CAR_H - 14
  const startX = carX + dir * 6
  const endX = Math.min(Math.max(startX + dir * len, 12), width - 12)

  if (absV > 0.005) {
    ctx.strokeStyle = C.blue
    ctx.fillStyle = C.blue
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(startX, arrowY)
    ctx.lineTo(endX, arrowY)
    ctx.stroke()
    // 箭头头部
    const head = Math.min(10, Math.abs(endX - startX))
    ctx.beginPath()
    ctx.moveTo(endX + dir * 2, arrowY)
    ctx.lineTo(endX - dir * head, arrowY - 6)
    ctx.lineTo(endX - dir * head, arrowY + 6)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.fillStyle = C.blue
    ctx.beginPath()
    ctx.arc(carX, arrowY, 4, 0, Math.PI * 2)
    ctx.fill()
  }

  // 速度标注
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = C.text
  ctx.textBaseline = 'bottom'
  const label = `v = ${v.toFixed(2)} m/s`
  const labelW = ctx.measureText(label).width
  const midX = (startX + endX) / 2
  const labelX = Math.min(Math.max(midX, labelW / 2 + 8), width - labelW / 2 - 8)
  ctx.fillText(label, labelX, arrowY - 8)
}

/** 绘制速度—时间图像 */
export function drawChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sim: SimState,
) {
  ctx.clearRect(0, 0, width, height)

  const pad = { left: 62, right: 22, top: 22, bottom: 38 }
  const plotW = Math.max(width - pad.left - pad.right, 1)
  const plotH = Math.max(height - pad.top - pad.bottom, 1)

  const vEnd = velocity(sim.v0, sim.a, T_MAX)
  const turn = turningTime(sim.v0, sim.a)
  const vValues = [sim.v0, vEnd, 0]
  if (turn !== null) vValues.push(0)
  const vMin = Math.min(...vValues)
  const vMax = Math.max(...vValues)
  const vPad = Math.max((vMax - vMin) * 0.15, 2)
  const axisMin = vMin - vPad
  const axisMax = vMax + vPad

  const toX = (time: number) => pad.left + (time / T_MAX) * plotW
  const toY = (vel: number) => pad.top + ((axisMax - vel) / (axisMax - axisMin)) * plotH

  // 网格与刻度
  ctx.font = `11px ${MONO}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  for (const val of makeTicks(axisMin, axisMax, 6)) {
    const y = toY(val)
    ctx.strokeStyle = val === 0 ? C.zero : C.grid
    ctx.lineWidth = val === 0 ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(pad.left, y)
    ctx.lineTo(width - pad.right, y)
    ctx.stroke()
    ctx.fillStyle = C.muted
    ctx.fillText(val.toFixed(0), pad.left - 10, y)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const val of makeTicks(0, T_MAX, 5)) {
    const x = toX(val)
    ctx.strokeStyle = C.grid
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, pad.top)
    ctx.lineTo(x, height - pad.bottom)
    ctx.stroke()
    ctx.fillStyle = C.muted
    ctx.fillText(val.toFixed(0), x, height - pad.bottom + 8)
  }

  // 轴标题
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = '#475569'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText('v (m/s)', pad.left - 46, pad.top - 4)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('t (s)', width - pad.right, height - 6)

  const zeroY = toY(0)
  const curX = toX(sim.t)
  const curY = toY(velocity(sim.v0, sim.a, sim.t))
  const startY = toY(sim.v0)
  const endY = toY(vEnd)
  const sNow = displacement(sim.v0, sim.a, sim.t)

  // 位移面积（0 → t）
  ctx.fillStyle = sNow >= 0 ? C.blue : C.amber
  ctx.globalAlpha = 0.18
  ctx.beginPath()
  ctx.moveTo(toX(0), zeroY)
  ctx.lineTo(toX(0), startY)
  ctx.lineTo(curX, curY)
  ctx.lineTo(curX, zeroY)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = 1

  // 速度图线
  ctx.strokeStyle = C.blue
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(toX(0), startY)
  ctx.lineTo(toX(T_MAX), endY)
  ctx.stroke()

  // 当前时刻参考线与当前点
  ctx.strokeStyle = '#64748b'
  ctx.lineWidth = 1.2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(curX, pad.top)
  ctx.lineTo(curX, height - pad.bottom)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = 'rgba(37, 99, 235, 0.15)'
  ctx.beginPath()
  ctx.arc(curX, curY, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = C.blue
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(curX, curY, 6.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // 当前点标签
  const label = `t=${sim.t.toFixed(1)}s · v=${velocity(sim.v0, sim.a, sim.t).toFixed(1)}`
  ctx.font = `11px ${MONO}`
  const labelW = ctx.measureText(label).width + 16
  const boxX = Math.min(Math.max(curX + 10, pad.left), width - pad.right - labelW)
  const boxY = Math.min(Math.max(curY - 32, 4), height - pad.bottom - 26)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)'
  roundRect(ctx, boxX, boxY, labelW, 24, 6)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, boxX + 8, boxY + 12)
}
