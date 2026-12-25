// 匀变速直线运动的物理模型与坐标映射（纯函数，无渲染依赖）

export const T_MAX = 20
export const V0_MIN = -20
export const V0_MAX = 30
export const A_MIN = -8
export const A_MAX = 8

export const DEFAULT_V0 = 6
export const DEFAULT_A = 1.2
export const DEFAULT_SPEED = 1

/** 瞬时速度 v(t) = v0 + a·t */
export function velocity(v0: number, a: number, t: number): number {
  return v0 + a * t
}

/** 位移 s(t) = v0·t + ½·a·t² */
export function displacement(v0: number, a: number, t: number): number {
  return v0 * t + 0.5 * a * t * t
}

/** 速度为零的时刻（速度反向点），不存在则返回 null */
export function turningTime(v0: number, a: number): number | null {
  if (a === 0) return null
  const t = -v0 / a
  return t > 0 && t < T_MAX ? t : null
}

/** 全程（0 ~ T_MAX）位移的取值范围，用于确定轨道显示区间 */
export function trackRange(v0: number, a: number): { min: number; max: number } {
  const candidates = [0, displacement(v0, a, T_MAX)]
  const turn = turningTime(v0, a)
  if (turn !== null) candidates.push(displacement(v0, a, turn))
  const rawMin = Math.min(...candidates)
  const rawMax = Math.max(...candidates)
  const span = Math.max(rawMax - rawMin, 10)
  const pad = span * 0.1
  return { min: rawMin - pad, max: rawMax + pad }
}

/** 物理坐标 → 屏幕像素：screenX = originX + displacement × scale */
export function createMapping(
  viewWidth: number,
  carWidth: number,
  range: { min: number; max: number },
  margin = 16,
) {
  const usable = Math.max(viewWidth - carWidth - margin * 2, 1)
  const scale = usable / (range.max - range.min)
  const originX = margin + carWidth / 2 + (0 - range.min) * scale
  const minX = margin + carWidth / 2
  const maxX = Math.max(viewWidth - margin - carWidth / 2, minX)
  return {
    scale,
    originX,
    toScreen: (d: number) => Math.min(maxX, Math.max(minX, originX + d * scale)),
  }
}

function niceStep(range: number, targetTicks: number): number {
  const raw = range / targetTicks
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * pow
}

export function makeTicks(min: number, max: number, targetTicks: number): number[] {
  const step = niceStep(max - min, targetTicks)
  const start = Math.ceil(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toFixed(6)))
  }
  return ticks
}
