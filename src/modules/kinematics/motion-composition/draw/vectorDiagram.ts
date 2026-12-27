/**
 * 独立速度矢量合成图：三矢量共起点、同一比例尺、平行四边形辅助线。
 * 零矢量不画箭头，并以统一一行文字标注「= 0」。
 */

import { drawArrow, drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import type { ScreenPoint } from '../../../../core/kinematics2d/types'
import { PALETTE, vectorGeometry, type VectorGeometry } from '../controller'
import type { RiverPlan } from '../physics'

type Placement = 'boat' | 'current' | 'resultant'

function labelVector(
  ctx: CanvasRenderingContext2D,
  origin: ScreenPoint,
  end: ScreenPoint,
  magnitude: number,
  text: string,
  color: string,
  placement: Placement,
): string | null {
  if (magnitude <= 1e-9) return `${text} = 0`
  const dx = end.x - origin.x
  const dy = end.y - origin.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  let x = end.x
  let y = end.y
  let align: CanvasTextAlign = 'left'
  if (placement === 'boat') {
    // 船速标签置于箭头中段左侧，避开与其同高的合速度端点标签
    x = origin.x + dx * 0.52 - 10
    y = origin.y + dy * 0.52
    align = 'right'
  } else if (placement === 'current') {
    // 水流标签置于箭头中段下方，避开 +x 参考轴标签
    x = origin.x + dx * 0.55
    y = origin.y + dy * 0.55 + 16
    align = 'center'
  } else {
    x = end.x + ux * 8 + 6
    y = end.y + uy * 8 - 4
    align = 'left'
  }
  drawText(ctx, `${text} ${magnitude.toFixed(1)} m/s`, x, y, color, {
    font: `600 11px ${MONO}`, align,
  })
  return null
}

export function drawVectorDiagram(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: RiverPlan,
  showAux: boolean,
): VectorGeometry {
  ctx.clearRect(0, 0, width, height)
  const g = vectorGeometry(plan, width, height, showAux)

  // 参考坐标轴（速度分量方向）
  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(20, g.origin.y)
  ctx.lineTo(width - 18, g.origin.y)
  ctx.moveTo(g.origin.x, 30)
  ctx.lineTo(g.origin.x, height - 26)
  ctx.stroke()
  ctx.restore()
  drawText(ctx, '+x 下游', width - 14, height - 30, PALETTE.muted, { font: `500 10px ${SANS}`, align: 'right' })
  drawText(ctx, '+y 对岸', g.origin.x + 6, 30, PALETTE.muted, { font: `500 10px ${SANS}` })

  // 平行四边形辅助线（先画，避免遮挡矢量）
  ctx.save()
  ctx.globalAlpha = 0.8
  for (const a of g.aux) drawDashedLine(ctx, a.from, a.to, '#94a3b8', 1.6)
  ctx.restore()

  // 三矢量：同一 pxPerMs，零矢量自动跳过
  if (g.boat.magnitude > 1e-9) drawArrow(ctx, g.boat.from, g.boat.to, g.boat.color, { lineWidth: 3, head: 11 })
  if (g.current.magnitude > 1e-9) drawArrow(ctx, g.current.from, g.current.to, g.current.color, { lineWidth: 3, head: 11 })
  if (g.resultant.magnitude > 1e-9) drawArrow(ctx, g.resultant.from, g.resultant.to, g.resultant.color, { lineWidth: 3.4, head: 12 })

  ctx.beginPath()
  ctx.arc(g.origin.x, g.origin.y, 3.5, 0, Math.PI * 2)
  ctx.fillStyle = PALETTE.ink
  ctx.fill()

  const zeros = [
    labelVector(ctx, g.origin, g.boat.to, g.boat.magnitude, 'v船', g.boat.color, 'boat'),
    labelVector(ctx, g.origin, g.current.to, g.current.magnitude, 'u水', g.current.color, 'current'),
    labelVector(ctx, g.origin, g.resultant.to, g.resultant.magnitude, 'v合', g.resultant.color, 'resultant'),
  ].filter((z): z is string => z !== null)
  if (zeros.length > 0) {
    drawText(ctx, zeros.join(' · '), g.origin.x + 10, g.origin.y + 28, PALETTE.muted, {
      font: `600 11px ${MONO}`,
    })
  }

  drawText(ctx, `比例尺 ${g.pxPerMs.toFixed(1)} px/(m/s)`, 14, height - 12, PALETTE.muted, {
    font: `500 10px ${MONO}`,
  })
  return g
}
