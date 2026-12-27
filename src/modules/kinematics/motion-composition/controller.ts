/**
 * 小船渡河视觉交互控制器（纯 TS，无 React / Canvas 依赖）。
 *
 * 职责：预设与参数的状态转移、矢量共同比例尺几何、等比例主画面几何、
 * x/y 分运动轨道几何与 x-t / y-t 同轴图几何。
 * 所有几何数据仅供绘制层消费，物理计算一律来自 physics.ts。
 */

import { createPlaneMapping } from '../../../core/kinematics2d/mapping'
import type { Mapping2D, ScreenPoint, Vec2 } from '../../../core/kinematics2d/types'
import { cleanZero } from '../../../core/kinematics2d/vector'
import {
  buildPlan,
  DEFAULT_PARAMS,
  resolveDirectOppositeHeadingDeg,
  resolveDirectOppositeReason,
  type PresetId,
  type RiverParams,
  type RiverPlan,
  type RiverState,
} from './physics'
import { applyPreset, PRESETS } from './scenes'

export const PALETTE = {
  boat: '#2563eb',       // 蓝：船相对水的速度
  current: '#059669',    // 绿：水相对河岸的速度
  resultant: '#ea580c',  // 橙：船相对河岸的合速度
  xSeries: '#0f766e',    // 青：x(t)
  ySeries: '#7c3aed',    // 紫：y(t)
  ink: '#1e293b',
  muted: '#64748b',
  grid: '#dbe3ee',
  water: '#dbeafe',
  bank: '#cbd5e1',
} as const

/** 教学用有限滑块范围；物理核心的定义域保持不变 */
export const UI_LIMITS = {
  width: { min: 20, max: 120, step: 5 },
  boatSpeed: { min: 1, max: 10, step: 0.5 },
  currentSpeed: { min: 0, max: 10, step: 0.5 },
  headingAngleDeg: { min: -90, max: 90, step: 1 },
} as const

export interface InteractionState {
  preset: PresetId
  params: RiverParams
  plan: RiverPlan
  /** 预设目标物理不可达时的原因；非 null 时禁止播放与绘制到岸轨迹 */
  targetBlocked: string | null
  notice: string | null
}

export interface ScreenVector {
  from: ScreenPoint
  to: ScreenPoint
  magnitude: number
  color: string
  label: string
}

export interface VectorGeometry {
  origin: ScreenPoint
  /** 三矢量共用的唯一速度比例尺（px / (m/s)） */
  pxPerMs: number
  boat: ScreenVector
  current: ScreenVector
  resultant: ScreenVector
  aux: Array<{ from: ScreenPoint; to: ScreenPoint }>
}

export interface StageGeometry {
  mapping: Mapping2D
  start: ScreenPoint
  opposite: ScreenPoint
  currentPos: ScreenPoint
  /** 到当前时刻为止的实际航迹终点；不可达时为 null */
  trailEnd: ScreenPoint | null
  /** 可达时对岸终点标记 (Δx, D)；不可达时为 null */
  predictedEnd: ScreenPoint | null
  /** 船头单位方向（屏幕坐标，x 右、y 下） */
  headingDir: ScreenPoint
  /** 实际运动单位方向（屏幕坐标）；零矢量时为 null */
  trackDir: ScreenPoint | null
  widthMark: { from: ScreenPoint; to: ScreenPoint; labelPos: ScreenPoint }
  offsetMark: { from: ScreenPoint; to: ScreenPoint; labelPos: ScreenPoint } | null
  streamlines: Array<{ from: ScreenPoint; to: ScreenPoint }>
  offsetSign: 'upstream' | 'downstream' | 'none'
}

export interface ComponentGeometry {
  xTrack: { from: ScreenPoint; to: ScreenPoint; zero: ScreenPoint; end: ScreenPoint }
  yTrack: { from: ScreenPoint; to: ScreenPoint; zero: ScreenPoint; end: ScreenPoint }
  xMin: number
  xMax: number
  t: number
  xValue: number
  yValue: number
  vx: number
  vy: number
}

export interface ChartGeometry {
  unreachable: boolean
  duration: number
  axis: { left: number; right: number; top: number; bottom: number }
  zeroY: number
  xLine: ScreenPoint[] | null
  yLine: ScreenPoint[] | null
  cursorX: number | null
  cursorXPoint: ScreenPoint | null
  cursorYPoint: ScreenPoint | null
  minValue: number
  maxValue: number
}

export function createInitialState(): InteractionState {
  const params = { ...DEFAULT_PARAMS }
  return {
    preset: 'shortest-time',
    params,
    plan: buildPlan(params),
    targetBlocked: null,
    notice: '船头垂直河岸（θ = 0°），渡河时间最短；点击播放观察实际航迹与下游偏移',
  }
}

/** 时钟时长：目标不可达或物理不可达时冻结在 0，绝不产生虚假时间轴 */
export function clockDurationOf(state: InteractionState): number {
  return state.targetBlocked !== null ? 0 : (state.plan.duration ?? 0)
}

export function isHeadingLocked(state: InteractionState): boolean {
  return state.preset !== 'free'
}

/** 切换预设：正对岸不可达时保留参数与角度，不生成虚假航向 */
export function selectPreset(state: InteractionState, id: PresetId): InteractionState {
  const result = applyPreset(id, state.params)
  if (result.params === null) {
    return {
      ...state,
      preset: id,
      targetBlocked: result.reason,
      notice: result.reason,
    }
  }
  const plan = buildPlan(result.params)
  const presetName = PRESETS.find((p) => p.id === id)?.name ?? id
  return {
    preset: id,
    params: result.params,
    plan,
    targetBlocked: null,
    notice: `${presetName}：实验已回到初始时刻，点击播放开始`,
  }
}

/**
 * 修改参数：
 * - changeAngle=true 表示用户手动调角度，显式进入自由调节，不被预设静默覆盖；
 * - 其余参数在当前预设下更新，正对岸预设重新求 θ*，不可达时显示原因而不改参数。
 */
export function updateParams(
  state: InteractionState,
  patch: Partial<RiverParams>,
  changeAngle = false,
): InteractionState {
  const preset: PresetId = changeAngle ? 'free' : state.preset
  let next: RiverParams = { ...state.params, ...patch }

  if (preset === 'shortest-time') {
    next = { ...next, headingAngleDeg: 0 }
  } else if (preset === 'direct-opposite') {
    const angle = resolveDirectOppositeHeadingDeg(next.boatSpeed, next.currentSpeed)
    if (angle === null) {
      const reason = resolveDirectOppositeReason(next.boatSpeed, next.currentSpeed)
      // 保留用户新输入的 D/v/u，仅不生成虚假航向；plan 反映真实瞬时速度供矢量展示
      const frozenAngle = state.params.headingAngleDeg
      const honest: RiverParams = { ...next, headingAngleDeg: frozenAngle }
      return {
        preset,
        params: honest,
        plan: buildPlan(honest),
        targetBlocked: reason,
        notice: reason,
      }
    }
    next = { ...next, headingAngleDeg: angle }
  }

  return {
    preset,
    params: next,
    plan: buildPlan(next),
    targetBlocked: null,
    notice: changeAngle
      ? '已进入自由调节，实验回到初始时刻'
      : '参数已更新，实验回到初始时刻，点击播放开始',
  }
}

/** 单参数变化后的统一归零入口（由 UI 同时重置时钟） */
export function sameParams(a: RiverParams, b: RiverParams): boolean {
  return a.width === b.width && a.boatSpeed === b.boatSpeed
    && a.currentSpeed === b.currentSpeed && a.headingAngleDeg === b.headingAngleDeg
}

const screenOfVelocity = (v: Vec2, origin: ScreenPoint, pxPerMs: number): ScreenPoint => ({
  x: origin.x + v.x * pxPerMs,
  y: origin.y - v.y * pxPerMs,
})

/** 三矢量共用的唯一速度比例尺（px / (m/s)），主画面与独立矢量图共享同一值 */
export function vectorScale(plan: RiverPlan, width: number, height: number): number {
  const pad = { left: 24, right: 24, top: 44, bottom: 40 }
  const plotW = Math.max(width - pad.left - pad.right, 60)
  const plotH = Math.max(height - pad.top - pad.bottom, 60)
  const originX = pad.left + plotW * 0.42
  const originY = pad.top + plotH * 0.72
  const vs = [plan.vBoat, plan.vCurrent, plan.vResultant]
  const maxRight = Math.max(0, ...vs.map((v) => v.x))
  const maxLeft = Math.max(0, ...vs.map((v) => -v.x))
  const maxUp = Math.max(0, ...vs.map((v) => v.y))
  const maxDown = Math.max(0, ...vs.map((v) => -v.y))
  const availRight = Math.max(20, pad.left + plotW - originX - 16)
  const availLeft = Math.max(20, originX - pad.left - 16)
  const availUp = Math.max(20, originY - pad.top - 16)
  const availDown = Math.max(20, pad.top + plotH - originY - 16)
  const raw = Math.min(
    availRight / (maxRight || 1),
    availLeft / (maxLeft || 1),
    availUp / (maxUp || 1),
    availDown / (maxDown || 1),
  ) * 0.92
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 14) : 1
}

/** 三矢量共起点与统一比例尺的平行四边形几何 */
export function vectorGeometry(
  plan: RiverPlan,
  width: number,
  height: number,
  showAux = true,
): VectorGeometry {
  const pad = { left: 24, right: 24, top: 44, bottom: 40 }
  const plotW = Math.max(width - pad.left - pad.right, 60)
  const plotH = Math.max(height - pad.top - pad.bottom, 60)
  const origin: ScreenPoint = { x: pad.left + plotW * 0.42, y: pad.top + plotH * 0.72 }
  const pxPerMs = vectorScale(plan, width, height)

  const boatEnd = screenOfVelocity(plan.vBoat, origin, pxPerMs)
  const currentEnd = screenOfVelocity(plan.vCurrent, origin, pxPerMs)
  const resultantEnd = screenOfVelocity(plan.vResultant, origin, pxPerMs)

  const mk = (to: ScreenPoint, magnitude: number, color: string, label: string): ScreenVector => ({
    from: origin,
    to,
    magnitude,
    color,
    label,
  })

  const aux: Array<{ from: ScreenPoint; to: ScreenPoint }> = []
  if (showAux) {
    if (plan.resultantSpeed > 1e-9 && Math.hypot(plan.vCurrent.x, plan.vCurrent.y) > 1e-9) {
      aux.push({ from: boatEnd, to: resultantEnd })
    }
    if (plan.resultantSpeed > 1e-9 && Math.hypot(plan.vBoat.x, plan.vBoat.y) > 1e-9) {
      aux.push({ from: currentEnd, to: resultantEnd })
    }
  }

  return {
    origin,
    pxPerMs,
    boat: mk(boatEnd, Math.hypot(plan.vBoat.x, plan.vBoat.y), PALETTE.boat, 'v船'),
    current: mk(currentEnd, Math.hypot(plan.vCurrent.x, plan.vCurrent.y), PALETTE.current, 'u水'),
    resultant: mk(resultantEnd, plan.resultantSpeed, PALETTE.resultant, 'v合'),
    aux,
  }
}

/** 主河道等比例俯视几何；严格复用阶段 A 的 createPlaneMapping */
export function stageGeometry(
  plan: RiverPlan,
  state: RiverState,
  width: number,
  height: number,
  showStreamlines = true,
): StageGeometry {
  const insets = { left: 64, right: 28, top: 32, bottom: 48 }
  const mapping = createPlaneMapping({ width, height }, plan.bounds, insets)
  const D = plan.params.width
  const start = mapping.toScreen({ x: 0, y: 0 })
  const opposite = mapping.toScreen({ x: 0, y: D })
  const currentPos = mapping.toScreen(state.position)
  const reachable = plan.valid && plan.reachable && plan.duration !== null
  const trailEnd = reachable ? currentPos : null
  const predictedEnd = reachable ? mapping.toScreen({ x: plan.downstreamOffset ?? 0, y: D }) : null
  const headingDir = { x: plan.headingUnit.x, y: -plan.headingUnit.y }
  const trackDir = plan.resultantDirectionUnit
    ? { x: plan.resultantDirectionUnit.x, y: -plan.resultantDirectionUnit.y }
    : null

  const markX = plan.bounds.xMin + 0.045 * D
  const widthMark = {
    from: mapping.toScreen({ x: markX, y: 0 }),
    to: mapping.toScreen({ x: markX, y: D }),
    labelPos: mapping.toScreen({ x: markX - 0.02 * D, y: D * 0.5 }),
  }
  const dx = plan.downstreamOffset ?? 0
  const offsetMark = reachable && Math.abs(dx) > 0.05
    ? {
        from: opposite,
        to: mapping.toScreen({ x: dx, y: D }),
        labelPos: mapping.toScreen({ x: dx * 0.5, y: D + 0.06 * D }),
      }
    : null

  const streamlines: Array<{ from: ScreenPoint; to: ScreenPoint }> = []
  if (showStreamlines && plan.vCurrent.x > 1e-9 && plan.valid) {
    const spanX = plan.bounds.xMax - plan.bounds.xMin
    const spacing = spanX / 5
    const phase = ((state.t * plan.vCurrent.x * 0.45) % spacing + spacing) % spacing
    for (let row = 0; row < 3; row++) {
      const y = D * (0.22 + row * 0.28)
      for (let col = -1; col <= 5; col++) {
        const x0 = plan.bounds.xMin + col * spacing + phase
        const x1 = x0 + spacing * 0.42
        if (x1 < plan.bounds.xMin || x0 > plan.bounds.xMax) continue
        streamlines.push({
          from: mapping.toScreen({ x: Math.max(x0, plan.bounds.xMin), y }),
          to: mapping.toScreen({ x: Math.min(x1, plan.bounds.xMax), y }),
        })
      }
    }
  }

  const offsetSign: 'upstream' | 'downstream' | 'none' =
    !reachable || Math.abs(dx) <= 0.05 ? 'none' : dx < 0 ? 'upstream' : 'downstream'

  return {
    mapping,
    start,
    opposite,
    currentPos,
    trailEnd,
    predictedEnd,
    headingDir,
    trackDir,
    widthMark,
    offsetMark,
    streamlines,
    offsetSign,
  }
}

/** x、y 两个分运动的同步轨道几何（共用同一 state.t） */
export function componentGeometry(
  plan: RiverPlan,
  state: RiverState,
  width: number,
  height: number,
): ComponentGeometry {
  const pad = { left: 44, right: 20, top: 24, bottom: 24 }
  const plotW = Math.max(width - pad.left - pad.right, 40)
  const xMin = plan.bounds.xMin
  const xMax = plan.bounds.xMax
  const D = plan.params.width
  const xAt = (x: number) => pad.left + ((x - xMin) / (xMax - xMin || 1)) * plotW
  // 垂直分运动轨道固定在右侧，与左侧文字彻底分离
  const railX = Math.max(pad.left + plotW * 0.6, width - 42)
  const yTop = Math.min(pad.top + 96, height * 0.52)
  const yBottom = Math.max(yTop + 40, height - 16)
  const yAt = (y: number) => yBottom - (y / (D || 1)) * (yBottom - yTop)
  const railY = pad.top + 44

  return {
    xTrack: {
      from: { x: pad.left, y: railY },
      to: { x: pad.left + plotW, y: railY },
      zero: { x: xAt(0), y: railY },
      end: { x: xAt(state.displacementX), y: railY },
    },
    yTrack: {
      from: { x: railX, y: yBottom },
      to: { x: railX, y: yTop },
      zero: { x: railX, y: yAt(0) },
      end: { x: railX, y: yAt(state.displacementY) },
    },
    xMin,
    xMax,
    t: state.t,
    xValue: state.displacementX,
    yValue: state.displacementY,
    vx: state.vResultant.x,
    vy: state.vResultant.y,
  }
}

/** x-t 与 y-t 同轴时间图；不可达时返回 null 曲线，不绘制虚假完整渡河范围 */
export function chartGeometry(
  plan: RiverPlan,
  state: RiverState,
  width: number,
  height: number,
): ChartGeometry {
  const pad = { left: 48, right: 18, top: 30, bottom: 34 }
  const axis = {
    left: pad.left,
    right: Math.max(pad.left + 40, width - pad.right),
    top: pad.top,
    bottom: Math.max(pad.top + 40, height - pad.bottom),
  }
  const plotW = axis.right - axis.left
  const plotH = axis.bottom - axis.top
  const duration = plan.duration ?? 0
  const unreachable = !plan.valid || !plan.reachable || duration <= 0
  if (unreachable) {
    return {
      unreachable: true,
      duration: 0,
      axis,
      zeroY: 0,
      xLine: null,
      yLine: null,
      cursorX: null,
      cursorXPoint: null,
      cursorYPoint: null,
      minValue: 0,
      maxValue: 1,
    }
  }

  const D = plan.params.width
  const dx = plan.downstreamOffset ?? 0
  const rawMin = Math.min(0, dx)
  const rawMax = Math.max(0, dx, D)
  const padV = Math.max(2, (rawMax - rawMin) * 0.12)
  const minValue = cleanZero(rawMin - padV)
  const maxValue = rawMax + padV
  const tAt = (t: number) => axis.left + (t / duration) * plotW
  const sAt = (s: number) => axis.top + ((maxValue - s) / (maxValue - minValue || 1)) * plotH
  const zeroY = sAt(0)
  const xLine = [
    { x: tAt(0), y: sAt(0) },
    { x: tAt(duration), y: sAt(dx) },
  ]
  const yLine = [
    { x: tAt(0), y: sAt(0) },
    { x: tAt(duration), y: sAt(D) },
  ]
  return {
    unreachable: false,
    duration,
    axis,
    zeroY,
    xLine,
    yLine,
    cursorX: tAt(state.t),
    cursorXPoint: { x: tAt(state.t), y: sAt(state.displacementX) },
    cursorYPoint: { x: tAt(state.t), y: sAt(state.displacementY) },
    minValue,
    maxValue,
  }
}
