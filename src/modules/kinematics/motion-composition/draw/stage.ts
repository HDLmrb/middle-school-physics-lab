/**
 * 小船渡河俯视主画面绘制。
 * 船体朝向由 headingUnit 决定，实际航迹由合速度决定；严格使用阶段 A 的等比例映射。
 */

import { drawArrow, drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import type { ScreenPoint } from '../../../../core/kinematics2d/types'
import { PALETTE, stageGeometry, type StageGeometry } from '../controller'
import type { RiverPlan, RiverState } from '../physics'

export interface StageOptions {
  showVectors: boolean
  showTrail: boolean
  /** 与独立矢量图共用的唯一速度比例尺，由调用方按矢量图尺寸算定 */
  pxPerMs: number
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  center: ScreenPoint,
  dir: ScreenPoint,
  headingAngleDeg: number,
) {
  const len = Math.hypot(dir.x, dir.y) || 1
  const hx = dir.x / len
  const hy = dir.y / len
  const px = -hy
  const py = hx
  const L = 24
  const W = 11
  const pt = (along: number, across: number): ScreenPoint => ({
    x: center.x + hx * along + px * across,
    y: center.y + hy * along + py * across,
  })
  const bow = pt(L * 0.62, 0)
  const midL = pt(L * 0.12, W * 0.5)
  const sternL = pt(-L * 0.42, W * 0.42)
  const sternR = pt(-L * 0.42, -W * 0.42)
  const midR = pt(L * 0.12, -W * 0.5)

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(bow.x, bow.y)
  ctx.lineTo(midL.x, midL.y)
  ctx.lineTo(sternL.x, sternL.y)
  ctx.lineTo(sternR.x, sternR.y)
  ctx.lineTo(midR.x, midR.y)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 2.2
  ctx.strokeStyle = PALETTE.boat
  ctx.stroke()

  // 船头指向线：与合速度方向明显区分
  ctx.beginPath()
  ctx.moveTo(center.x - hx * 4, center.y - hy * 4)
  ctx.lineTo(bow.x, bow.y)
  ctx.strokeStyle = '#1d4ed8'
  ctx.lineWidth = 2.6
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(center.x - hx * 4, center.y - hy * 4, 2.5, 0, Math.PI * 2)
  ctx.fillStyle = '#1d4ed8'
  ctx.fill()
  ctx.restore()

  drawText(ctx, `船头 ${headingAngleDeg.toFixed(0)}°`, center.x + 16, center.y - 18, '#1d4ed8', {
    font: `600 11px ${SANS}`,
  })
}

function drawDimension(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  color: string,
) {
  drawArrow(ctx, from, to, color, { lineWidth: 1.4, head: 7 })
  drawArrow(ctx, to, from, color, { lineWidth: 1.4, head: 7 })
}

export function drawRiverStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: RiverPlan,
  state: RiverState,
  options: StageOptions,
): StageGeometry {
  ctx.clearRect(0, 0, width, height)
  const g = stageGeometry(plan, state, width, height, true)
  const { mapping } = g
  const { xMin } = plan.bounds
  const D = plan.params.width

  // 河道与两岸
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, width, height)
  const waterTop = mapping.toScreen({ x: xMin, y: D }).y
  const waterBottom = mapping.toScreen({ x: xMin, y: 0 }).y
  ctx.fillStyle = PALETTE.water
  ctx.fillRect(0, waterTop, width, Math.max(0, waterBottom - waterTop))

  ctx.save()
  ctx.strokeStyle = PALETTE.bank
  ctx.lineWidth = 3
  for (const y of [waterTop, waterBottom]) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }
  ctx.restore()
  drawText(ctx, '起点河岸', 14, waterBottom + 14, PALETTE.muted, { font: `500 11px ${SANS}` })
  drawText(ctx, '对岸', 14, waterTop - 14, PALETTE.muted, { font: `500 11px ${SANS}` })

  // 水流流线（绿色淡色，u = 0 时自动无流线）
  ctx.save()
  ctx.globalAlpha = 0.5
  for (const s of g.streamlines) drawArrow(ctx, s.from, s.to, PALETTE.current, { lineWidth: 1.5, head: 6 })
  ctx.restore()
  if (plan.vCurrent.x <= 1e-9 && plan.valid) {
    drawText(ctx, '静水（u = 0）', width - 14, (waterTop + waterBottom) / 2, PALETTE.current, {
      font: `600 12px ${SANS}`, align: 'right',
    })
  }

  // 正对岸参考线
  drawDashedLine(ctx, g.start, g.opposite, '#94a3b8', 1.5)
  ctx.beginPath()
  ctx.arc(g.opposite.x, g.opposite.y, 5, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#64748b'
  ctx.stroke()
  drawText(ctx, '正对岸参考点', g.opposite.x - 9, g.opposite.y + 18, PALETTE.muted, {
    font: `500 11px ${SANS}`, align: 'right',
  })

  // 起点
  ctx.beginPath()
  ctx.arc(g.start.x, g.start.y, 5, 0, Math.PI * 2)
  ctx.fillStyle = PALETTE.ink
  ctx.fill()
  drawText(ctx, '起点', g.start.x - 10, g.start.y + 16, PALETTE.ink, {
    font: `600 11px ${SANS}`, align: 'right',
  })

  // 实际航迹与对岸终点（仅可达时）
  if (g.trailEnd && options.showTrail) {
    if (g.predictedEnd) {
      drawDashedLine(ctx, g.start, g.predictedEnd, '#fb923c', 1.6)
      ctx.beginPath()
      ctx.arc(g.predictedEnd.x, g.predictedEnd.y, 5.5, 0, Math.PI * 2)
      ctx.fillStyle = state.finished ? PALETTE.resultant : '#ffffff'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = PALETTE.resultant
      ctx.stroke()
      const label = g.offsetSign === 'upstream'
        ? '上游到岸'
        : g.offsetSign === 'downstream'
          ? '实际到岸'
          : '正对岸到岸'
      drawText(ctx, label, g.predictedEnd.x + 9, g.predictedEnd.y + 14, PALETTE.resultant, {
        font: `600 11px ${SANS}`,
      })
    }
    drawArrow(ctx, g.start, g.trailEnd, PALETTE.resultant, { lineWidth: 3, head: 10 })
  }

  // 河宽与下游偏移标注
  drawDimension(ctx, g.widthMark.from, g.widthMark.to, '#475569')
  drawText(ctx, `D = ${D.toFixed(0)} m`, g.widthMark.labelPos.x, g.widthMark.labelPos.y, '#334155', {
    font: `600 12px ${MONO}`, align: 'right',
  })
  if (g.offsetMark) {
    drawDimension(ctx, g.offsetMark.from, g.offsetMark.to, PALETTE.resultant)
    const dx = plan.downstreamOffset ?? 0
    const label = g.offsetSign === 'upstream'
      ? `上游偏移 ${Math.abs(dx).toFixed(1)} m`
      : `Δx = ${dx.toFixed(1)} m`
    drawText(ctx, label, g.offsetMark.labelPos.x, g.offsetMark.labelPos.y, PALETTE.resultant, {
      font: `600 12px ${MONO}`, align: 'center',
    })
  }

  // 主画面简化矢量：与独立矢量图共用同一速度比例尺 pxPerMs
  if (options.showVectors) {
    const k = options.pxPerMs
    const from = g.currentPos
    const vecEnd = (vx: number, vy: number): ScreenPoint => ({
      x: from.x + vx * k,
      y: from.y - vy * k,
    })
    if (Math.hypot(plan.vBoat.x, plan.vBoat.y) > 1e-9) {
      drawArrow(ctx, from, vecEnd(plan.vBoat.x, plan.vBoat.y), PALETTE.boat, { lineWidth: 2.4, head: 9 })
    }
    if (Math.hypot(plan.vCurrent.x, plan.vCurrent.y) > 1e-9) {
      drawArrow(ctx, from, vecEnd(plan.vCurrent.x, plan.vCurrent.y), PALETTE.current, { lineWidth: 2.4, head: 9 })
    }
    if (plan.resultantSpeed > 1e-9) {
      drawArrow(ctx, from, vecEnd(plan.vResultant.x, plan.vResultant.y), PALETTE.resultant, { lineWidth: 2.8, head: 10 })
    }
  }

  drawBoat(ctx, g.currentPos, g.headingDir, plan.params.headingAngleDeg)
  return g
}
