/**
 * 最小 Canvas 2D 绘图层：DPR 适配、清理、箭头、虚线与文字。
 * 不抽取通用刻度系统或图表引擎；坐标映射继续由 mapping.ts 负责。
 */

import type { ScreenPoint } from './types'

export interface CanvasFrame {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
}

export const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
export const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

export function prepareCanvas(canvas: HTMLCanvasElement | null): CanvasFrame | null {
  if (!canvas) return null
  const dpr = window.devicePixelRatio || 1
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  if (cssW <= 0 || cssH <= 0) return null
  const targetW = Math.round(cssW * dpr)
  const targetH = Math.round(cssH * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { ctx, width: cssW, height: cssH }
}

export function clearCanvas(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height)
}

export interface ArrowOptions {
  lineWidth?: number
  head?: number
  dashed?: boolean
}

/** 带箭头的矢量线段；零长度线段不绘制，杜绝虚假箭头 */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  color: string,
  options: ArrowOptions = {},
): void {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  if (!Number.isFinite(len) || len < 1e-6) return
  const lineWidth = options.lineWidth ?? 3
  const head = Math.min(options.head ?? 11, Math.max(5, len * 0.45))
  const ux = dx / len
  const uy = dy / len
  const tipX = to.x
  const tipY = to.y
  const baseX = tipX - ux * head
  const baseY = tipY - uy * head

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  if (options.dashed) ctx.setLineDash([6, 5])
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(baseX, baseY)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(baseX - uy * head * 0.45, baseY + ux * head * 0.45)
  ctx.lineTo(baseX + uy * head * 0.45, baseY - ux * head * 0.45)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  from: ScreenPoint,
  to: ScreenPoint,
  color: string,
  lineWidth = 1.5,
): void {
  if (!Number.isFinite(from.x + from.y + to.x + to.y)) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.setLineDash([6, 5])
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(to.x, to.y)
  ctx.stroke()
  ctx.restore()
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  options: { font?: string; align?: CanvasTextAlign; baseline?: CanvasTextBaseline } = {},
): void {
  if (!Number.isFinite(x + y)) return
  ctx.save()
  ctx.font = options.font ?? `600 12px ${SANS}`
  ctx.fillStyle = color
  ctx.textAlign = options.align ?? 'left'
  ctx.textBaseline = options.baseline ?? 'middle'
  ctx.fillText(text, x, y)
  ctx.restore()
}
