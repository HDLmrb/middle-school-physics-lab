/**
 * 水平分运动与竖直分运动同步观察区绘制。
 * 两个观察区与主场景共用同一 physical state（同一仿真时钟 t）。
 */

import { drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import {
  compareComponentGeometry,
  compareStates,
  componentGeometry,
  PALETTE,
  type InteractionState,
} from '../controller'
import type { ProjectileState } from '../physics'

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

function ball(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, radius = 6.5): void {
  if (!Number.isFinite(x + y)) return
  ctx.save()
  ctx.fillStyle = color
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export function drawHorizontalComponent(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  st: ProjectileState,
): void {
  ctx.clearRect(0, 0, width, height)
  const g = componentGeometry(state, width, height)
  const x0 = g.xTrackLeft
  const x1 = g.xTrackRight
  const y = g.xTrackY
  const bx = x0 + st.x * g.pxPerMeterX

  // 轨道与刻度
  ctx.save()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x0, y)
  ctx.lineTo(x1, y)
  ctx.stroke()
  ctx.restore()
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const px = x0 + (x1 - x0) * frac
    ctx.save()
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(px, y - 5)
    ctx.lineTo(px, y + 5)
    ctx.stroke()
    ctx.restore()
    drawText(ctx, `${(g.xMax * frac).toFixed(0)}`, px, y + 18, PALETTE.muted, {
      font: `500 10px ${MONO}`, align: 'center',
    })
  }

  // 已运动路径
  ctx.save()
  ctx.strokeStyle = PALETTE.x
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, y)
  ctx.lineTo(Math.min(x1, Math.max(x0, bx)), y)
  ctx.stroke()
  ctx.restore()

  drawText(ctx, 'x = 0', x0, y - 18, PALETTE.muted, { font: `600 10.5px ${SANS}`, align: 'left' })
  ball(ctx, Math.min(x1, Math.max(x0, bx)), y, PALETTE.x)

  drawText(
    ctx,
    `x = ${st.x.toFixed(2)} m    vx = ${st.vx.toFixed(2)} m/s（恒定）`,
    12, 22, PALETTE.x, { font: `700 12px ${MONO}`, align: 'left' },
  )
  drawText(
    ctx,
    `ax = 0 m/s²    t = ${st.t.toFixed(2)} s`,
    12, 42, PALETTE.muted, { font: `600 11.5px ${MONO}`, align: 'left' },
  )
}

export function drawVerticalComponent(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  st: ProjectileState,
): void {
  ctx.clearRect(0, 0, width, height)
  const g = componentGeometry(state, width, height)
  const rx = g.yRefX
  const ground = g.yGroundY
  const by = ground - st.y * g.pxPerMeterY
  const hLine = ground - state.plan.params.h * g.pxPerMeterY

  // 地面与参考线
  ctx.save()
  ctx.strokeStyle = PALETTE.ground
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(Math.max(12, rx - 18), ground)
  ctx.lineTo(width - 12, ground)
  ctx.stroke()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(rx, g.yTopY)
  ctx.lineTo(rx, ground)
  ctx.stroke()
  ctx.restore()

  // 发射高度与最高点参考虚线（标注右对齐并避开顶部读数区）
  const refEnd = Math.min(width - 12, rx + 150)
  if (state.plan.params.h > 1e-9) {
    drawDashedLine(ctx, { x: rx - 10, y: hLine }, { x: refEnd, y: hLine }, '#94a3b8', 1.2)
    drawText(ctx, `h=${state.plan.params.h.toFixed(1)}`, width - 12, Math.max(96, hLine), PALETTE.muted, {
      font: `500 10px ${SANS}`, align: 'right',
    })
  }
  if (state.plan.apex && !state.compare) {
    const ay = ground - state.plan.apex.y * g.pxPerMeterY
    drawDashedLine(ctx, { x: rx - 10, y: ay }, { x: refEnd, y: ay }, '#fcd34d', 1.3)
    drawText(ctx, `顶点 ${state.plan.apex.y.toFixed(1)} m`, width - 12, Math.max(78, ay), PALETTE.apex, {
      font: `600 10px ${SANS}`, align: 'right',
    })
  }

  // 已运动高度段
  ctx.save()
  ctx.strokeStyle = PALETTE.y
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(rx, ground)
  ctx.lineTo(rx, Math.max(g.yTopY, Math.min(ground, by)))
  ctx.stroke()
  ctx.restore()

  drawText(ctx, '地面 y=0', rx + 8, ground + 18, PALETTE.muted, { font: `600 10.5px ${SANS}`, align: 'left' })
  ball(ctx, rx, Math.max(g.yTopY - 4, Math.min(ground, by)), PALETTE.y)

  const phase = st.finished
    ? st.phase === 'invalid' ? '无效' : '已落地'
    : Math.abs(st.vy) <= 1e-6 ? '最高点（vy=0）' : st.vy > 0 ? '上升阶段' : '下降阶段'
  drawText(
    ctx,
    `y = ${st.y.toFixed(2)} m（离地）    Δy = ${st.deltaY.toFixed(2)} m`,
    width - 12, 20, PALETTE.y, { font: `700 12px ${MONO}`, align: 'right' },
  )
  drawText(
    ctx,
    `vy = ${st.vy.toFixed(2)} m/s    ay = -${state.plan.params.g.toFixed(1)} m/s²`,
    width - 12, 39, PALETTE.muted, { font: `600 11.5px ${MONO}`, align: 'right' },
  )
  drawText(ctx, `${phase} · t = ${st.t.toFixed(2)} s`, width - 12, 58, PALETTE.ink, {
    font: `600 11px ${SANS}`, align: 'right',
  })
}

/**
 * 对比模式：三条平行水平轨道，同一原点、同一水平比例尺。
 * 每个小球位置来自对应角度运动计划在同一全局时刻的真实物理状态；
 * 到达自身落地时间后停在自己的最终水平位置。
 */
export function drawCompareHorizontalComponents(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  t: number,
): void {
  ctx.clearRect(0, 0, width, height)
  const g = compareComponentGeometry(state, width, height)
  const items = compareStates(state, t)

  drawText(ctx, '三角度 · 同刻同尺', 10, 14, PALETTE.muted, { font: `600 10px ${SANS}`, align: 'left' })
  drawText(
    ctx,
    `统一比例 0~${g.xMax.toFixed(0)} m`,
    width - 10, 14, PALETTE.muted, { font: `600 10px ${MONO}`, align: 'right' },
  )

  items.forEach((item, i) => {
    const rowY = g.xRowYs[i] ?? height - 20
    const st = item.state
    const bx = clamp(g.xTrackLeft + st.x * g.pxPerMeterX, g.xTrackLeft, g.xTrackRight)

    // 角度标签与运动/落地状态标记
    drawText(ctx, `${item.angleDeg}°`, 10, rowY, item.color, { font: `700 12px ${MONO}`, align: 'left' })
    drawText(
      ctx,
      item.landed ? '✓ 已落地' : '● 运动中',
      g.xTrackRight, rowY - 15,
      item.landed ? PALETTE.muted : item.color,
      { font: `600 9.5px ${SANS}`, align: 'right' },
    )

    // 公共轨道与刻度
    ctx.save()
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(g.xTrackLeft, rowY)
    ctx.lineTo(g.xTrackRight, rowY)
    ctx.stroke()
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 1
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      const px = g.xTrackLeft + (g.xTrackRight - g.xTrackLeft) * frac
      ctx.beginPath()
      ctx.moveTo(px, rowY - 4)
      ctx.lineTo(px, rowY + 4)
      ctx.stroke()
    }
    ctx.restore()

    // 已走过水平位移与当前小球
    ctx.save()
    ctx.strokeStyle = item.color
    ctx.lineWidth = 3.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(g.xTrackLeft, rowY)
    ctx.lineTo(bx, rowY)
    ctx.stroke()
    ctx.restore()
    ball(ctx, bx, rowY, item.color, 5.8)

    drawText(
      ctx,
      `x=${st.x.toFixed(1)}m vx=${st.vx.toFixed(1)}m/s`,
      g.xTrackLeft, rowY + 14,
      item.landed ? PALETTE.muted : PALETTE.ink,
      { font: `600 10px ${MONO}`, align: 'left' },
    )
  })
}

/**
 * 对比模式：三条平行竖直参考线，共用地面基准与统一高度比例尺。
 * 不把各自最高点缩放到相同屏幕高度；到达自身落地时间后停在地面。
 */
export function drawCompareVerticalComponents(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  t: number,
): void {
  ctx.clearRect(0, 0, width, height)
  const g = compareComponentGeometry(state, width, height)
  const items = compareStates(state, t)
  const ground = g.yGroundY
  const h = state.plan.params.h
  const hLine = ground - h * g.pxPerMeterY

  drawText(ctx, '三角度 · 同刻同尺', 10, 14, PALETTE.muted, { font: `600 10px ${SANS}`, align: 'left' })
  drawText(
    ctx,
    `统一比例 0~${g.yMax.toFixed(0)} m`,
    width - 10, 14, PALETTE.muted, { font: `600 10px ${MONO}`, align: 'right' },
  )

  // 共同地面基准与发射高度参考线
  const leftEdge = 44
  const rightEdge = width - 10
  ctx.save()
  ctx.strokeStyle = PALETTE.ground
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(leftEdge, ground)
  ctx.lineTo(rightEdge, ground)
  ctx.stroke()
  ctx.restore()
  if (h > 1e-9) {
    drawDashedLine(ctx, { x: leftEdge, y: hLine }, { x: rightEdge, y: hLine }, '#94a3b8', 1.1)
    drawText(ctx, `h=${h.toFixed(1)}`, 10, clamp(hLine, g.yTopY, ground - 8), PALETTE.muted, {
      font: `600 9.5px ${MONO}`, align: 'left',
    })
  }
  drawText(ctx, `${g.yMax.toFixed(0)}m`, 10, g.yTopY + 2, PALETTE.muted, { font: `600 9.5px ${MONO}`, align: 'left' })
  drawText(ctx, '0', 10, ground - 1, PALETTE.muted, { font: `600 9.5px ${MONO}`, align: 'left' })

  items.forEach((item, i) => {
    const cx = g.yColXs[i] ?? width - 30
    const st = item.state
    const by = clamp(ground - st.y * g.pxPerMeterY, g.yTopY - 4, ground)

    drawText(ctx, `${item.angleDeg}°`, cx, 33, item.color, { font: `700 12px ${MONO}`, align: 'center' })

    // 参考线与已运动高度段
    ctx.save()
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx, g.yTopY)
    ctx.lineTo(cx, ground)
    ctx.stroke()
    ctx.strokeStyle = item.color
    ctx.lineWidth = 3.6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, ground)
    ctx.lineTo(cx, by)
    ctx.stroke()
    ctx.restore()
    ball(ctx, cx, by, item.color, 5.8)

    const vyTag = item.landed
      ? '✓ 落地'
      : item.phaseLabel === '最高点'
        ? `● vy=${st.vy.toFixed(1)}`
        : `${st.vy > 0 ? '↑' : '↓'} vy=${st.vy.toFixed(1)}`
    drawText(ctx, `y=${st.y.toFixed(1)}`, cx, ground + 14, item.color, {
      font: `700 10px ${MONO}`, align: 'center',
    })
    drawText(ctx, vyTag, cx, ground + 27, item.landed ? PALETTE.muted : PALETTE.ink, {
      font: `600 9.5px ${MONO}`, align: 'center',
    })
  })
}
