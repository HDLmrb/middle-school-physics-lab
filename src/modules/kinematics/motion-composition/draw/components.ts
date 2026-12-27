/**
 * x/y 分运动同步观察区：与主河道共用同一 state.t、同一时钟。
 * x 方向支持 vx < 0 的反向运动。
 */

import { drawArrow, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import { componentGeometry, PALETTE, type ComponentGeometry } from '../controller'
import type { RiverPlan, RiverState } from '../physics'

function marker(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, color: string) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
}

export function drawComponents(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: RiverPlan,
  state: RiverState,
): ComponentGeometry {
  ctx.clearRect(0, 0, width, height)
  const g = componentGeometry(plan, state, width, height)

  // 上半：x 分运动轨道（沿河岸方向）
  drawText(ctx, 'x 分运动（沿河岸，下游为正）', 10, 14, PALETTE.xSeries, { font: `600 11px ${SANS}` })
  drawText(
    ctx,
    `x = ${g.xValue.toFixed(1)} m · vx = ${g.vx.toFixed(1)} m/s`,
    10,
    36,
    PALETTE.xSeries,
    { font: `600 11px ${MONO}` },
  )
  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(g.xTrack.from.x, g.xTrack.from.y)
  ctx.lineTo(g.xTrack.to.x, g.xTrack.to.y)
  ctx.stroke()
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(g.xTrack.zero.x, g.xTrack.zero.y - 10)
  ctx.lineTo(g.xTrack.zero.x, g.xTrack.zero.y + 10)
  ctx.stroke()
  ctx.restore()
  drawText(ctx, '0', g.xTrack.zero.x, g.xTrack.zero.y + 18, PALETTE.muted, { font: `500 10px ${MONO}`, align: 'center' })
  if (Math.abs(g.xValue) > 1e-6) {
    drawArrow(ctx, g.xTrack.zero, g.xTrack.end, PALETTE.xSeries, { lineWidth: 3.2, head: 9 })
  }
  marker(ctx, g.xTrack.end, PALETTE.xSeries)

  // 下半：y 分运动轨道（右侧竖轨），左侧为读数，互不遮挡
  const titleY = Math.min(g.yTrack.to.y - 4, height * 0.52)
  drawText(ctx, 'y 分运动（垂直河岸）', 10, titleY, PALETTE.ySeries, { font: `600 11px ${SANS}` })
  drawText(ctx, `y = ${g.yValue.toFixed(1)} m`, 10, titleY + 22, PALETTE.ySeries, { font: `600 11px ${MONO}` })
  drawText(ctx, `vy = ${g.vy.toFixed(1)} m/s`, 10, titleY + 42, PALETTE.ySeries, { font: `600 11px ${MONO}` })
  drawText(ctx, `t = ${g.t.toFixed(2)} s`, 10, height - 10, PALETTE.muted, {
    font: `600 10px ${MONO}`,
  })

  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(g.yTrack.from.x, g.yTrack.from.y)
  ctx.lineTo(g.yTrack.to.x, g.yTrack.to.y)
  ctx.stroke()
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(g.yTrack.zero.x - 10, g.yTrack.zero.y)
  ctx.lineTo(g.yTrack.zero.x + 10, g.yTrack.zero.y)
  ctx.stroke()
  ctx.restore()
  if (Math.abs(g.yValue) > 1e-6) {
    drawArrow(ctx, g.yTrack.zero, g.yTrack.end, PALETTE.ySeries, { lineWidth: 3.2, head: 9 })
  }
  marker(ctx, g.yTrack.end, PALETTE.ySeries)
  drawText(ctx, `D=${plan.params.width.toFixed(0)} m`, g.yTrack.to.x - 8, g.yTrack.from.y + 12, PALETTE.muted, {
    font: `500 10px ${MONO}`, align: 'right',
  })
  return g
}
