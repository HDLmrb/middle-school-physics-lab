/**
 * 教材式三维物理表达基础组件。
 *
 * 提供坐标轴、方向箭头、运动轨迹、空间点、参考网格面与文字标注；
 * 所有几何体、材质与纹理均登记到 ResourceTracker，便于统一释放。
 */

import * as THREE from 'three'
import type { ArrowOptions, AxesOptions, LabelOptions, TrajectoryOptions, Vec3Tuple } from './types'
import { ResourceTracker } from './resource-tracker'

const UP = new THREE.Vector3(0, 1, 0)

export interface LabelHandle {
  sprite: THREE.Sprite
  setText: (text: string) => void
  setVisible: (visible: boolean) => void
}

export interface ArrowHandle {
  group: THREE.Group
  setOrigin: (origin: Vec3Tuple) => void
  setDirection: (dir: Vec3Tuple, length: number) => void
  setVisible: (visible: boolean) => void
  label: LabelHandle | null
}

export interface TrajectoryHandle {
  line: THREE.Line
  setPoints: (points: readonly THREE.Vector3[]) => void
  setVisible: (visible: boolean) => void
  pointCount: () => number
}

export interface PointHandle {
  mesh: THREE.Mesh
  setPosition: (pos: Vec3Tuple) => void
  setVisible: (visible: boolean) => void
}

/** 文字标注：使用单一 CanvasTexture，更新文本时原地重绘，避免重复创建纹理 */
export function createLabel3D(
  tracker: ResourceTracker,
  text: string,
  options: LabelOptions = {},
): LabelHandle {
  const fontSize = options.fontSize ?? 44
  const color = options.color ?? '#1e293b'
  const background = options.background ?? 'rgba(255,255,255,0.88)'
  const scale = options.scale ?? 0.0055

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const texture = tracker.track(new THREE.CanvasTexture(canvas))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter

  const material = tracker.track(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
  )
  const sprite = new THREE.Sprite(material)
  sprite.renderOrder = 20

  function draw(value: string): void {
    if (!ctx) return
    const font = `600 ${fontSize}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.font = font
    const width = Math.ceil(ctx.measureText(value).width) + 28
    const height = fontSize + 20
    canvas.width = Math.max(32, width)
    canvas.height = Math.max(32, height)
    ctx.font = font
    ctx.textBaseline = 'middle'
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = 'rgba(148,163,184,0.55)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2)
    ctx.fillStyle = color
    ctx.fillText(value, 14, canvas.height / 2)
    texture.needsUpdate = true
    sprite.scale.set(canvas.width * scale, canvas.height * scale, 1)
  }

  draw(text)

  return {
    sprite,
    setText: draw,
    setVisible: (visible: boolean) => {
      sprite.visible = visible
    },
  }
}

/** 方向箭头：杆 + 锥 + 末端可选题注，方向始终由物理向量决定 */
export function createArrow3D(
  tracker: ResourceTracker,
  options: ArrowOptions,
): ArrowHandle {
  const shaftRadius = options.shaftRadius ?? 0.055
  const headRadius = options.headRadius ?? 0.14
  const headLength = options.headLength ?? 0.34
  const shaftGeo = tracker.track(new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 12))
  const headGeo = tracker.track(new THREE.ConeGeometry(headRadius, headLength, 16))
  const material = tracker.track(
    new THREE.MeshStandardMaterial({
      color: options.color,
      roughness: 0.45,
      metalness: 0.05,
      emissive: options.color,
      emissiveIntensity: 0.08,
    }),
  )
  const shaft = new THREE.Mesh(shaftGeo, material)
  const head = new THREE.Mesh(headGeo, material)
  const group = new THREE.Group()
  group.add(shaft, head)

  let label: LabelHandle | null = null
  if (options.label) {
    label = createLabel3D(tracker, options.label, { color: `#${options.color.toString(16).padStart(6, '0')}` })
    group.add(label.sprite)
  }

  function setDirection(dir: Vec3Tuple, length: number): void {
    const vec = new THREE.Vector3(dir[0], dir[1], dir[2])
    const mag = vec.length()
    const safeLen = Number.isFinite(length) ? Math.max(0.001, length) : 0.001
    if (mag < 1e-8) {
      group.visible = false
      return
    }
    group.visible = true
    vec.normalize()
    const headLen = Math.min(headLength, safeLen * 0.55)
    const shaftLen = Math.max(0.001, safeLen - headLen)
    shaft.scale.set(1, shaftLen, 1)
    shaft.position.set(0, shaftLen / 2, 0)
    head.scale.set(1, headLen / headLength, 1)
    head.position.set(0, shaftLen + headLen / 2, 0)
    group.quaternion.setFromUnitVectors(UP, vec)
    if (label) {
      label.sprite.position.set(0, safeLen + 0.22, 0)
    }
  }

  return {
    group,
    setOrigin: (origin: Vec3Tuple) => group.position.set(origin[0], origin[1], origin[2]),
    setDirection,
    setVisible: (visible: boolean) => {
      group.visible = visible
    },
    label,
  }
}

/** 三维坐标轴：X 右、Y 上、Z 朝观察者（右手系） */
export function createAxes3D(
  tracker: ResourceTracker,
  options: AxesOptions = {},
): THREE.Group {
  const length = options.length ?? 4.2
  const radius = options.radius ?? 0.032
  const group = new THREE.Group()
  const defs: Array<{ dir: Vec3Tuple; color: number; name: string }> = [
    { dir: [1, 0, 0], color: 0xdc2626, name: 'X' },
    { dir: [0, 1, 0], color: 0x059669, name: 'Y' },
    { dir: [0, 0, 1], color: 0x2563eb, name: 'Z' },
  ]
  for (const def of defs) {
    const arrow = createArrow3D(tracker, {
      color: def.color,
      shaftRadius: radius,
      headRadius: radius * 2.8,
      headLength: 0.3,
      label: def.name,
    })
    arrow.setDirection(def.dir, length)
    group.add(arrow.group)
  }
  const originGeo = tracker.track(new THREE.SphereGeometry(0.085, 14, 12))
  const originMat = tracker.track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }))
  group.add(new THREE.Mesh(originGeo, originMat))
  return group
}

/** 运动轨迹：预分配缓冲，更新时写入同一几何体，避免逐帧重建 */
export function createTrajectory3D(
  tracker: ResourceTracker,
  options: TrajectoryOptions,
): TrajectoryHandle {
  const material = tracker.track(
    new THREE.LineBasicMaterial({
      color: options.color,
      transparent: true,
      opacity: options.opacity ?? 0.95,
    }),
  )
  let capacity = 256
  let geometry = tracker.track(new THREE.BufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3))
  geometry.setDrawRange(0, 0)

  const line = new THREE.Line(geometry, material)
  line.frustumCulled = false
  let count = 0

  function setPoints(points: readonly THREE.Vector3[]): void {
    count = Math.min(points.length, capacity)
    if (points.length > capacity) {
      capacity = Math.max(points.length, capacity * 2)
      const old = geometry
      geometry = tracker.track(new THREE.BufferGeometry())
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3))
      line.geometry = geometry
      tracker.release(old)
      count = points.length
    }
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute
    const data = attr.array as Float32Array
    for (let i = 0; i < count; i++) {
      const p = points[i]
      data[i * 3] = p.x
      data[i * 3 + 1] = p.y
      data[i * 3 + 2] = p.z
    }
    attr.needsUpdate = true
    geometry.setDrawRange(0, count)
    geometry.computeBoundingSphere()
  }

  return {
    line,
    setPoints,
    setVisible: (visible: boolean) => {
      line.visible = visible
    },
    pointCount: () => count,
  }
}

/** 空间粒子点 */
export function createPoint3D(
  tracker: ResourceTracker,
  color: number,
  radius = 0.2,
): PointHandle {
  const geometry = tracker.track(new THREE.SphereGeometry(radius, 20, 16))
  const material = tracker.track(
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.3,
      metalness: 0.1,
      emissive: color,
      emissiveIntensity: 0.16,
    }),
  )
  const mesh = new THREE.Mesh(geometry, material)
  return {
    mesh,
    setPosition: (pos: Vec3Tuple) => mesh.position.set(pos[0], pos[1], pos[2]),
    setVisible: (visible: boolean) => {
      mesh.visible = visible
    },
  }
}

/** 参考网格面（辅助元素，可隐藏） */
export function createGridPlane3D(
  tracker: ResourceTracker,
  size = 10,
  divisions = 10,
): THREE.GridHelper {
  const grid = new THREE.GridHelper(size, divisions, 0xcbd5e1, 0xe2e8f0)
  const material = grid.material
  if (Array.isArray(material)) {
    for (const m of material) tracker.track(m)
  } else {
    tracker.track(material)
  }
  tracker.track(grid.geometry)
  return grid
}
