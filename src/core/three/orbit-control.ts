/**
 * 三维视角控制器（鼠标 + iPad 触控）。
 *
 * 设计要点：
 * - 鼠标拖动与单指拖动旋转；双指捏合与滚轮缩放；提供恢复初始视角。
 * - 触控使用 TouchEvent 单独处理，规避 iOS Safari 多指 PointerEvent 易被 cancel 的行为。
 * - 容器与画布设置 touch-action: none，阻止旋转/缩放手势与页面滚动冲突。
 * - 球坐标计算为纯函数，可在 Node 环境直接测试。
 */

import { DEFAULT_INITIAL_VIEW, DEFAULT_ORBIT_LIMITS } from './types'
import type { OrbitLimits, OrbitState, Vec3Tuple } from './types'

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/** 将任意视角状态约束到合法区间 */
export function clampOrbit(
  state: OrbitState,
  limits: OrbitLimits = DEFAULT_ORBIT_LIMITS,
): OrbitState {
  return {
    azimuth: Number.isFinite(state.azimuth) ? state.azimuth : DEFAULT_INITIAL_VIEW.azimuth,
    polar: clamp(state.polar, limits.minPolar, limits.maxPolar),
    distance: clamp(state.distance, limits.minDistance, limits.maxDistance),
    target: [state.target[0], state.target[1], state.target[2]],
  }
}

/** 球坐标视角转相机世界坐标 */
export function orbitToPosition(state: OrbitState): Vec3Tuple {
  const sinPolar = Math.sin(state.polar)
  return [
    state.target[0] + state.distance * sinPolar * Math.sin(state.azimuth),
    state.target[1] + state.distance * Math.cos(state.polar),
    state.target[2] + state.distance * sinPolar * Math.cos(state.azimuth),
  ]
}

/** 双指间距 */
export function touchSpread(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 按捏合比例或滚轮位移计算新观察距离 */
export function zoomDistance(
  distance: number,
  factor: number,
  limits: OrbitLimits = DEFAULT_ORBIT_LIMITS,
): number {
  if (!Number.isFinite(factor) || factor <= 0) return clamp(distance, limits.minDistance, limits.maxDistance)
  return clamp(distance / factor, limits.minDistance, limits.maxDistance)
}

export class OrbitCameraController {
  private readonly element: HTMLElement
  private readonly canvas: HTMLCanvasElement
  private readonly limits: OrbitLimits
  private readonly initialView: OrbitState
  private state: OrbitState
  private onApply: (state: OrbitState) => void

  private mouseDown = false
  private lastMouse: { x: number; y: number } = { x: 0, y: 0 }
  private touches = new Map<number, { x: number; y: number }>()
  private lastSpread = 0
  private disposed = false

  constructor(options: {
    element: HTMLElement
    canvas: HTMLCanvasElement
    initialView?: OrbitState
    limits?: OrbitLimits
    onApply: (state: OrbitState) => void
  }) {
    this.element = options.element
    this.canvas = options.canvas
    this.limits = options.limits ?? DEFAULT_ORBIT_LIMITS
    this.initialView = clampOrbit(options.initialView ?? DEFAULT_INITIAL_VIEW, this.limits)
    this.state = { ...this.initialView, target: [...this.initialView.target] }
    this.onApply = options.onApply

    this.canvas.style.touchAction = 'none'
    this.canvas.style.display = 'block'
    this.element.style.touchAction = 'none'

    this.element.addEventListener('mousedown', this.handleMouseDown)
    window.addEventListener('mousemove', this.handleMouseMove)
    window.addEventListener('mouseup', this.handleMouseUp)
    this.element.addEventListener('wheel', this.handleWheel, { passive: false })
    this.element.addEventListener('contextmenu', this.handleContextMenu)
    this.element.addEventListener('touchstart', this.handleTouchStart, { passive: false })
    this.element.addEventListener('touchmove', this.handleTouchMove, { passive: false })
    this.element.addEventListener('touchend', this.handleTouchEnd, { passive: false })
    this.element.addEventListener('touchcancel', this.handleTouchEnd, { passive: false })
    this.element.addEventListener('gesturestart', this.handleGesture)

    this.apply()
  }

  get current(): OrbitState {
    return { ...this.state, target: [...this.state.target] }
  }

  setOnApply(fn: (state: OrbitState) => void): void {
    this.onApply = fn
  }

  /** 恢复初始视角 */
  reset(): void {
    this.state = { ...this.initialView, target: [...this.initialView.target] }
    this.apply()
  }

  /** 供外部（例如测试或程序化视角切换）直接设置视角 */
  setState(next: OrbitState): void {
    this.state = clampOrbit(next, this.limits)
    this.apply()
  }

  /** 按指定比例缩放，factor > 1 表示拉近 */
  zoomBy(factor: number): void {
    this.state = {
      ...this.state,
      distance: zoomDistance(this.state.distance, factor, this.limits),
    }
    this.apply()
  }

  private apply(): void {
    if (!this.disposed) this.onApply(this.current)
  }

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault()
  }

  private readonly handleGesture = (event: Event): void => {
    event.preventDefault()
  }

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0) return
    this.mouseDown = true
    this.lastMouse = { x: event.clientX, y: event.clientY }
  }

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.mouseDown || this.disposed) return
    const dx = event.clientX - this.lastMouse.x
    const dy = event.clientY - this.lastMouse.y
    this.lastMouse = { x: event.clientX, y: event.clientY }
    this.rotateBy(dx, dy)
  }

  private readonly handleMouseUp = (): void => {
    this.mouseDown = false
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault()
    const factor = Math.exp(-event.deltaY * this.limits.zoomSpeed)
    this.zoomBy(factor)
  }

  private readonly handleTouchStart = (event: TouchEvent): void => {
    event.preventDefault()
    this.touches.clear()
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches[i]
      this.touches.set(t.identifier, { x: t.clientX, y: t.clientY })
    }
    // 使用全部活动触点，避免 iOS 上 changedTouches 仅含新增触点
    for (let i = 0; i < event.touches.length; i++) {
      const t = event.touches[i]
      this.touches.set(t.identifier, { x: t.clientX, y: t.clientY })
    }
    this.lastSpread = this.currentSpread()
  }

  private readonly handleTouchMove = (event: TouchEvent): void => {
    event.preventDefault()
    const next = new Map<number, { x: number; y: number }>()
    for (let i = 0; i < event.touches.length; i++) {
      const t = event.touches[i]
      next.set(t.identifier, { x: t.clientX, y: t.clientY })
    }
    const spread = this.currentSpreadFrom(next)
    if (next.size >= 2) {
      if (this.lastSpread > 0 && spread > 0) {
        this.zoomBy(spread / this.lastSpread)
      }
    } else if (next.size === 1 && this.touches.size === 1) {
      const prev = this.touches.values().next().value
      const curr = next.values().next().value
      if (prev && curr) this.rotateBy(curr.x - prev.x, curr.y - prev.y)
    }
    this.touches = next
    this.lastSpread = spread
  }

  private readonly handleTouchEnd = (event: TouchEvent): void => {
    event.preventDefault()
    const next = new Map<number, { x: number; y: number }>()
    for (let i = 0; i < event.touches.length; i++) {
      const t = event.touches[i]
      next.set(t.identifier, { x: t.clientX, y: t.clientY })
    }
    this.touches = next
    this.lastSpread = this.currentSpreadFrom(next)
  }

  private currentSpread(): number {
    return this.currentSpreadFrom(this.touches)
  }

  private currentSpreadFrom(map: Map<number, { x: number; y: number }>): number {
    const iter = map.values()
    const a = iter.next().value
    const b = iter.next().value
    return a && b ? touchSpread(a, b) : 0
  }

  private rotateBy(dx: number, dy: number): void {
    this.state = clampOrbit(
      {
        ...this.state,
        azimuth: this.state.azimuth - dx * this.limits.rotateSpeed,
        polar: this.state.polar - dy * this.limits.rotateSpeed,
      },
      this.limits,
    )
    this.apply()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.element.removeEventListener('mousedown', this.handleMouseDown)
    window.removeEventListener('mousemove', this.handleMouseMove)
    window.removeEventListener('mouseup', this.handleMouseUp)
    this.element.removeEventListener('wheel', this.handleWheel)
    this.element.removeEventListener('contextmenu', this.handleContextMenu)
    this.element.removeEventListener('touchstart', this.handleTouchStart)
    this.element.removeEventListener('touchmove', this.handleTouchMove)
    this.element.removeEventListener('touchend', this.handleTouchEnd)
    this.element.removeEventListener('touchcancel', this.handleTouchEnd)
    this.element.removeEventListener('gesturestart', this.handleGesture)
    this.touches.clear()
  }
}
