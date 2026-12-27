/**
 * x-t 与 y-t 同轴紧凑图：共享时间轴与当前时刻游标，斜率即 vx、vy。
 * 不增加恒定零的 a-t 图；不可达时不绘制虚假的完整渡河时间范围。
 */

import { drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import { chartGeometry, PALETTE, type ChartGeometry } from '../controller'
import type { RiverPlan, RiverState } from '../physics'

export function drawTimeChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: RiverPlan,
  state: RiverState,
): ChartGeometry {
  ctx.clearRect(0, 0, width, height)
  const g = chartGeometry(plan, state, width, height)
  const { axis } = g
  const plotW = axis.right - axis.left

  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(axis.left, axis.top)
  ctx.lineTo(axis.left, axis.bottom)
  ctx.lineTo(axis.right, axis.bottom)
  ctx.stroke()
  ctx.restore()

  if (g.unreachable || !g.xLine || !g.yLine) {
    drawText(ctx, '当前条件无法在有限时间到达对岸，无完整渡河时间曲线', width / 2, height / 2, PALETTE.muted, {
      font: `600 12px ${SANS}`, align: 'center',
    })
    drawText(ctx, 't (s)', axis.right - 4, axis.bottom + 14, PALETTE.muted, {
      font: `500 10px ${SANS}`, align: 'right',
    })
    return g
  }

  // 纵轴零线与刻度
  drawDashedLine(ctx, { x: axis.left, y: g.zeroY }, { x: axis.right, y: g.zeroY }, '#cbd5e1', 1)
  drawText(ctx, `${g.minValue.toFixed(0)}`, axis.left - 6, axis.bottom - 6, PALETTE.muted, {
    font: `500 10px ${MONO}`, align: 'right',
  })
  drawText(ctx, `${g.maxValue.toFixed(0)}`, axis.left - 6, axis.top + 6, PALETTE.muted, {
    font: `500 10px ${MONO}`, align: 'right',
  })
  drawText(ctx, 's (m)', 8, axis.top - 12, PALETTE.muted, { font: `500 10px ${SANS}` })
  for (const frac of [0, 0.5, 1]) {
    const x = axis.left + frac * plotW
    drawText(ctx, `${(g.duration * frac).toFixed(1)}`, x, axis.bottom + 14, PALETTE.muted, {
      font: `500 10px ${MONO}`, align: 'center',
    })
  }

  const line = (pts: Array<{ x: number; y: number }>, color: string) => {
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = 2.8
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    ctx.lineTo(pts[1].x, pts[1].y)
    ctx.stroke()
    ctx.restore()
  }
  line(g.xLine, PALETTE.xSeries)
  line(g.yLine, PALETTE.ySeries)

  if (g.cursorX !== null && g.cursorXPoint && g.cursorYPoint) {
    drawDashedLine(ctx, { x: g.cursorX, y: axis.top }, { x: g.cursorX, y: axis.bottom }, '#64748b', 1.4)
    for (const [p, color] of [[g.cursorXPoint, PALETTE.xSeries], [g.cursorYPoint, PALETTE.ySeries]] as const) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
  }
  return g
}
