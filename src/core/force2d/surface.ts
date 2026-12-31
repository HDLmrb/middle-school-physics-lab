/**
 * force2d Canvas 适配层（阶段 2B）。
 *
 * 本模块是 force2d 中唯一允许接触 HTMLCanvasElement 与 window.devicePixelRatio 的文件。
 * 设备像素清屏遵循阶段 2A.2 F5：单位矩阵清屏 → 显式恢复传入 metrics.dpr 的绝对变换，
 * 不使用 save/restore 恢复历史 transform，不缓存历史 DPR，不改变画布实际尺寸。
 */

import type { SurfaceFrame, SurfaceMetrics } from './types'

export function prepareSurface(canvas: HTMLCanvasElement | null): SurfaceFrame | null {
  if (!canvas) return null

  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const dpr = window.devicePixelRatio

  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null
  if (!Number.isFinite(dpr) || dpr <= 0) return null

  const deviceWidth = Math.round(width * dpr)
  const deviceHeight = Math.round(height * dpr)
  if (
    !Number.isFinite(deviceWidth) || deviceWidth <= 0 ||
    !Number.isFinite(deviceHeight) || deviceHeight <= 0
  ) {
    return null
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  if (canvas.width !== deviceWidth) canvas.width = deviceWidth
  if (canvas.height !== deviceHeight) canvas.height = deviceHeight
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const metrics: SurfaceMetrics = { width, height, dpr, deviceWidth, deviceHeight }
  return { ctx, metrics }
}

export function clearSurface(ctx: CanvasRenderingContext2D, metrics: SurfaceMetrics): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, metrics.deviceWidth, metrics.deviceHeight)
  ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0)
}
