/**
 * 抛体运动主场景 Canvas 绘制。
 * 所有轨迹、小球、矢量、最高点与落地点均来自阶段 A 物理核心与 controller 几何。
 */

import { drawArrow, drawDashedLine, drawText, MONO, SANS } from '../../../../core/kinematics2d/canvas'
import type { Mapping2D, ScreenPoint } from '../../../../core/kinematics2d/types'
import {
  equalTimeMarks,
  gravityScale,
  PALETTE,
  stageGeometry,
  velocityScale,
  type DisplayOptions,
  type InteractionState,
} from '../controller'
import { stateAt, type ProjectilePlan, type ProjectileSeries, type ProjectileState } from '../physics'

const VEC_EPS = 1e-9

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string = PALETTE.ink,
  size = 11.5,
): void {
  const est = text.length * size * 0.62
  const px = clamp(x, 6 + est / 2, Math.max(6 + est / 2, w - 6 - est / 2))
  drawText(ctx, text, px, clamp(y, 10, h - 10), color, {
    font: `600 ${size}px ${SANS}`,
    align: 'center',
    baseline: 'middle',
  })
}

function niceStep(scale: number): number {
  const target = 68 / Math.max(scale, 1e-6)
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(target, 1e-6))))
  const norm = target / pow
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return mult * pow
}

function drawGrid(ctx: CanvasRenderingContext2D, m: Mapping2D, w: number, h: number): void {
  const step = niceStep(m.scale)
  ctx.save()
  ctx.strokeStyle = PALETTE.grid
  ctx.lineWidth = 1
  const startX = Math.ceil(m.bounds.xMin / step) * step
  for (let x = startX; x <= m.bounds.xMax + 1e-9; x += step) {
    const sx = m.toScreen({ x, y: 0 }).x
    if (sx < m.insets.left - 2 || sx > w - m.insets.right + 2) continue
    ctx.beginPath()
    ctx.moveTo(sx, m.insets.top)
    ctx.lineTo(sx, h - m.insets.bottom)
    ctx.stroke()
    if (Math.abs(x) > 1e-9) {
      drawText(ctx, `${Number(x.toFixed(2))}`, sx, h - m.insets.bottom + 13, PALETTE.muted, {
        font: `500 10px ${MONO}`,
        align: 'center',
      })
    }
  }
  const startY = Math.ceil(m.bounds.yMin / step) * step
  for (let y = startY; y <= m.bounds.yMax + 1e-9; y += step) {
    const sy = m.toScreen({ x: 0, y }).y
    if (sy < m.insets.top - 2 || sy > h - m.insets.bottom + 2) continue
    ctx.beginPath()
    ctx.moveTo(m.insets.left, sy)
    ctx.lineTo(w - m.insets.right, sy)
    ctx.stroke()
    if (Math.abs(y) > 1e-9) {
      drawText(ctx, `${Number(y.toFixed(2))}`, m.insets.left - 6, sy, PALETTE.muted, {
        font: `500 10px ${MONO}`,
        align: 'right',
      })
    }
  }
  ctx.restore()
}

function drawAxesAndGround(ctx: CanvasRenderingContext2D, m: Mapping2D, w: number): void {
  const o = m.toScreen({ x: 0, y: 0 })
  const groundL = m.toScreen({ x: m.bounds.xMin, y: 0 })
  const groundR = m.toScreen({ x: m.bounds.xMax, y: 0 })
  const yTop = m.toScreen({ x: 0, y: m.bounds.yMax })

  // 地面与斜线纹理
  ctx.save()
  ctx.strokeStyle = PALETTE.ground
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(clamp(groundL.x, m.insets.left, w - m.insets.right), o.y)
  ctx.lineTo(clamp(groundR.x, m.insets.left, w - m.insets.right), o.y)
  ctx.stroke()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  for (let x = m.insets.left; x < w - m.insets.right; x += 12) {
    ctx.beginPath()
    ctx.moveTo(x, o.y + 2)
    ctx.lineTo(x - 7, o.y + 9)
    ctx.stroke()
  }
  ctx.restore()

  // 坐标轴正方向箭头
  drawArrow(ctx, o, { x: w - m.insets.right + 6, y: o.y }, '#64748b', { lineWidth: 1.6, head: 8 })
  drawArrow(ctx, o, { x: o.x, y: Math.max(m.insets.top - 6, yTop.y) }, '#64748b', { lineWidth: 1.6, head: 8 })
  drawText(ctx, 'x / m', w - m.insets.right + 2, o.y + 20, PALETTE.muted, {
    font: `600 11px ${SANS}`, align: 'right',
  })
  drawText(ctx, 'y / m', o.x + 8, m.insets.top + 2, PALETTE.muted, {
    font: `600 11px ${SANS}`, align: 'left',
  })
  drawText(ctx, 'O', o.x - 7, o.y + 14, PALETTE.muted, { font: `600 10px ${MONO}`, align: 'right' })
}

function traceSeries(
  ctx: CanvasRenderingContext2D,
  series: ProjectileSeries,
  m: Mapping2D,
  maxT: number,
  color: string,
  dashed: boolean,
  lineWidth: number,
): void {
  if (series.t.length < 2) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (dashed) ctx.setLineDash([6, 6])
  ctx.beginPath()
  let started = false
  for (let i = 0; i < series.t.length; i++) {
    if (series.t[i] > maxT + 1e-9) break
    const p = m.toScreen({ x: series.x[i], y: series.y[i] })
    if (!Number.isFinite(p.x + p.y)) continue
    if (!started) {
      ctx.moveTo(p.x, p.y)
      started = true
    } else {
      ctx.lineTo(p.x, p.y)
    }
  }
  if (started && maxT > series.t[series.t.length - 1] + 1e-9) {
    const st = stateAt(series.plan, maxT)
    const p = m.toScreen(st.position)
    if (Number.isFinite(p.x + p.y)) ctx.lineTo(p.x, p.y)
  }
  ctx.stroke()
  ctx.restore()
}

function drawLaunch(ctx: CanvasRenderingContext2D, m: Mapping2D, state: InteractionState, w: number, h: number, pxPerSpeed: number): void {
  const p = m.toScreen(state.plan.launch)
  const ground = m.toScreen({ x: 0, y: 0 })
  if (state.plan.params.h > 1e-9) {
    drawDashedLine(ctx, ground, p, '#94a3b8', 1.4)
    label(ctx, `h = ${state.plan.params.h.toFixed(1)} m`, ground.x - 28, (ground.y + p.y) / 2, w, h, PALETTE.muted, 11)
  }
  ctx.save()
  ctx.fillStyle = PALETTE.resultant
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // 初速度方向与发射角标识（对比模式有三条发射方向，不画单一 45° 标识）
  if (!state.compare) {
    const v0Len = Math.hypot(state.plan.v0x, state.plan.v0y) * pxPerSpeed
    if (v0Len > 4) {
      const arrowLen = Math.min(v0Len, 64)
      const dirX = (state.plan.v0x / Math.hypot(state.plan.v0x, state.plan.v0y)) * arrowLen
      const dirY = -(state.plan.v0y / Math.hypot(state.plan.v0x, state.plan.v0y)) * arrowLen
      drawArrow(ctx, p, { x: p.x + dirX, y: p.y + dirY }, PALETTE.resultant, { lineWidth: 2, head: 9, dashed: true })
      if (state.mode === 'oblique' && state.plan.params.angleDeg > 0) {
        const radius = 26
        ctx.save()
        ctx.strokeStyle = PALETTE.resultant
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.arc(p.x, p.y, radius, -state.plan.thetaRad, 0)
        ctx.stroke()
        ctx.restore()
        label(
          ctx,
          `θ = ${state.plan.params.angleDeg}°`,
          p.x + radius + 18,
          p.y - Math.sin(state.plan.thetaRad / 2) * radius - 6,
          w, h, PALETTE.resultant, 11,
        )
      }
    }
  }
  label(ctx, '发射点', p.x - 22, p.y - 16, w, h, PALETTE.ink, 11)
}

function drawProjections(ctx: CanvasRenderingContext2D, m: Mapping2D, st: ProjectileState, w: number, h: number): void {
  const ball = m.toScreen(st.position)
  const ground = m.toScreen({ x: st.x, y: 0 })
  const yAxis = m.toScreen({ x: 0, y: st.y })
  drawDashedLine(ctx, ball, ground, PALETTE.x, 1.2)
  drawDashedLine(ctx, ball, yAxis, PALETTE.y, 1.2)
  if (st.x > 1e-6) label(ctx, `x=${st.x.toFixed(1)}`, ground.x, ground.y + 26, w, h, PALETTE.x, 10.5)
  if (st.y > 1e-6) {
    label(ctx, `y=${st.y.toFixed(1)}`, yAxis.x - 26, yAxis.y, w, h, PALETTE.y, 10.5)
  }
}

function drawVectors(
  ctx: CanvasRenderingContext2D,
  m: Mapping2D,
  st: ProjectileState,
  state: InteractionState,
  w: number,
  h: number,
  pxPerSpeed: number,
  pxPerG: number,
  opts: DisplayOptions,
): void {
  const ball = m.toScreen(st.position)
  const vxTo: ScreenPoint = { x: ball.x + st.vx * pxPerSpeed, y: ball.y }
  const vyTo: ScreenPoint = { x: ball.x, y: ball.y - st.vy * pxPerSpeed }
  const vTo: ScreenPoint = { x: ball.x + st.vx * pxPerSpeed, y: ball.y - st.vy * pxPerSpeed }

  const hasVx = Math.abs(st.vx) > VEC_EPS
  const hasVy = Math.abs(st.vy) > VEC_EPS

  if (opts.components) {
    if (hasVx && hasVy) {
      drawDashedLine(ctx, vxTo, vTo, '#cbd5e1', 1.1)
      drawDashedLine(ctx, vyTo, vTo, '#cbd5e1', 1.1)
    }
    if (hasVx) drawArrow(ctx, ball, vxTo, PALETTE.x, { lineWidth: 2.6, head: 10 })
    else label(ctx, 'vx = 0', ball.x + 28, ball.y - 14, w, h, PALETTE.x, 10.5)

    if (hasVy) drawArrow(ctx, ball, vyTo, PALETTE.y, { lineWidth: 2.6, head: 10 })
    else label(ctx, 'vy = 0', ball.x + 28, ball.y + 16, w, h, PALETTE.y, 10.5)
  }

  if (opts.vectors && st.speed > VEC_EPS) {
    // 单一分量时合矢量与该分量重合：仅画一次合矢量避免叠画，文字说明两者相等
    if (!(opts.components && (!hasVx || !hasVy))) {
      drawArrow(ctx, ball, vTo, PALETTE.resultant, { lineWidth: 3.2, head: 12 })
    }
    label(
      ctx,
      !hasVy ? `v = vx = ${st.vx.toFixed(1)}` : !hasVx ? `v = vy = ${Math.abs(st.vy).toFixed(1)}` : `v = ${st.speed.toFixed(1)}`,
      vTo.x + 24,
      vTo.y + (!hasVy ? 18 : -18),
      w, h, PALETTE.resultant, 11,
    )
  }
  if (opts.components && hasVx && hasVy) {
    label(ctx, `vx=${st.vx.toFixed(1)}`, vxTo.x + 22, vxTo.y + 18, w, h, PALETTE.x, 10.5)
    const vyShift = Math.abs(st.vy) * pxPerSpeed < 22 ? 18 : 10
    label(ctx, `vy=${Math.abs(st.vy).toFixed(1)}`, vyTo.x - 26, vyTo.y + (st.vy > 0 ? -vyShift : vyShift), w, h, PALETTE.y, 10.5)
  }

  if (opts.gravity) {
    const gTo: ScreenPoint = { x: ball.x, y: ball.y + state.plan.params.g * pxPerG }
    drawArrow(ctx, { x: ball.x, y: ball.y + 8 }, gTo, PALETTE.gravity, { lineWidth: 2.4, head: 9 })
    label(ctx, `g = ${state.plan.params.g.toFixed(1)} m/s²`, gTo.x + 44, gTo.y + 4, w, h, PALETTE.gravity, 10.5)
  }
}

function drawMarkers(ctx: CanvasRenderingContext2D, m: Mapping2D, state: InteractionState, w: number, h: number): void {
  const plan = state.plan
  if (plan.apex && plan.apex.t <= plan.duration + 1e-9 && !state.compare) {
    const a = m.toScreen({ x: plan.apex.x, y: plan.apex.y })
    ctx.save()
    ctx.strokeStyle = PALETTE.apex
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(a.x - 6, a.y)
    ctx.lineTo(a.x + 6, a.y)
    ctx.moveTo(a.x, a.y - 6)
    ctx.lineTo(a.x, a.y + 6)
    ctx.stroke()
    ctx.restore()
    label(
      ctx,
      `最高点 vy=0 · vx=${plan.apex.vx.toFixed(1)}`,
      a.x, a.y - 34, w, h, PALETTE.apex, 11,
    )
  }
  if (state.compare) {
    for (const item of state.compareTrajectories) {
      if (item.plan.range === null || item.plan.range <= 1e-9) continue
      const p = m.toScreen(item.plan.land)
      if (!Number.isFinite(p.x + p.y)) continue
      ctx.save()
      ctx.fillStyle = item.color
      ctx.beginPath()
      ctx.moveTo(p.x, p.y - 5)
      ctx.lineTo(p.x + 4.5, p.y - 12)
      ctx.lineTo(p.x - 4.5, p.y - 12)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    return
  }
  const land = m.toScreen(plan.land)
  if (plan.range !== null && plan.range > 1e-9) {
    ctx.save()
    ctx.fillStyle = PALETTE.trail
    ctx.beginPath()
    ctx.moveTo(land.x, land.y - 7)
    ctx.lineTo(land.x + 6, land.y - 16)
    ctx.lineTo(land.x - 6, land.y - 16)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    label(ctx, `落地点 L = ${plan.range.toFixed(1)} m`, land.x - 20, land.y - 28, w, h, PALETTE.trail, 11)
  }
}

function drawBall(ctx: CanvasRenderingContext2D, p: ScreenPoint, color = '#1d4ed8'): void {
  if (!Number.isFinite(p.x + p.y)) return
  ctx.save()
  ctx.fillStyle = color
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2.5
  ctx.shadowColor = 'rgba(15, 23, 42, 0.25)'
  ctx.shadowBlur = 6
  ctx.beginPath()
  ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export function drawProjectileStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: InteractionState,
  t: number,
  opts: DisplayOptions,
): void {
  ctx.clearRect(0, 0, width, height)
  const m = stageGeometry(state, width, height)
  const pxPerSpeed = velocityScale(state, width, height)
  const pxPerG = gravityScale(state, width, height)
  const st = stateAt(state.plan, t)
  const plan: ProjectilePlan = state.plan

  drawGrid(ctx, m, width, height)
  drawAxesAndGround(ctx, m, width)

  // 理论轨迹（浅色虚线）与已走过轨迹（实线）
  if (state.compare) {
    const globalT = Number.isFinite(t) ? Math.max(0, t) : 0
    const balls: ScreenPoint[] = []
    for (const item of state.compareTrajectories) {
      const localT = Math.min(globalT, item.plan.duration)
      traceSeries(ctx, item.series, m, item.plan.duration, item.color, true, 1.6)
      traceSeries(ctx, item.series, m, localT, item.color, false, 3)
      const ball = m.toScreen(stateAt(item.plan, localT).position)
      balls.push(ball)
      drawBall(ctx, ball, item.color)
    }
    // 角度标签仅在小球彼此分离时显示，避免起点/重合时文字遮挡
    balls.forEach((p, i) => {
      const item = state.compareTrajectories[i]
      if (!Number.isFinite(p.x + p.y)) return
      const separated = balls.every((q, j) => j === i || Math.hypot(p.x - q.x, p.y - q.y) > 22)
      if (separated) label(ctx, `${item.angleDeg}°`, p.x + 16, p.y - 16, width, height, item.color, 10.5)
    })
  } else {
    traceSeries(ctx, state.series, m, plan.duration, PALETTE.future, true, 1.8)
    traceSeries(ctx, state.series, m, st.t, PALETTE.trail, false, 3.2)
    if (opts.equalMarks) {
      for (const mark of equalTimeMarks(plan)) {
        const p = m.toScreen(mark.position)
        if (!Number.isFinite(p.x + p.y)) continue
        ctx.save()
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = PALETTE.trail
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  drawLaunch(ctx, m, state, width, height, pxPerSpeed)
  drawMarkers(ctx, m, state, width, height)
  if (!state.compare) {
    if (opts.projections) drawProjections(ctx, m, st, width, height)
    drawVectors(ctx, m, st, state, width, height, pxPerSpeed, pxPerG, opts)
    drawBall(ctx, m.toScreen(st.position))
  } else {
    drawText(
      ctx,
      `对比视图 · 共享时间轴 t = ${t.toFixed(2)} s（各轨迹到达自身落地时间后停止）`,
      width / 2, height - 12, PALETTE.muted,
      { font: `600 11px ${SANS}`, align: 'center' },
    )
  }
}
