/**
 * 平台通用三维场景容器。
 *
 * 负责 WebGL 初始化、教材式基础光照、自适应尺寸、视角接入与资源释放；
 * 不接触任何具体物理公式，供不同学科实验复用。
 */

import * as THREE from 'three'
import { OrbitCameraController } from './orbit-control'
import { ResourceTracker } from './resource-tracker'
import { DEFAULT_INITIAL_VIEW, DEFAULT_ORBIT_LIMITS, DEFAULT_STAGE_OPTIONS } from './types'
import type { OrbitState, StageOptions } from './types'

export interface StageStats {
  trackedResources: number
  sceneObjects: number
  pixelRatio: number
  width: number
  height: number
  disposed: boolean
}

export interface ThreeStage {
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly controls: OrbitCameraController
  readonly tracker: ResourceTracker
  add: (...objects: THREE.Object3D[]) => void
  remove: (object: THREE.Object3D) => void
  setBackground: (color: number) => void
  resize: () => void
  resetView: () => void
  render: () => void
  dispose: () => void
  getStats: () => StageStats
}

export function createThreeStage(container: HTMLElement, options: StageOptions = {}): ThreeStage {
  const background = options.background ?? DEFAULT_STAGE_OPTIONS.background
  const maxPixelRatio = options.maxPixelRatio ?? DEFAULT_STAGE_OPTIONS.maxPixelRatio
  const fov = options.fov ?? DEFAULT_STAGE_OPTIONS.fov
  const near = options.near ?? DEFAULT_STAGE_OPTIONS.near
  const far = options.far ?? DEFAULT_STAGE_OPTIONS.far
  const limits = options.limits ?? DEFAULT_ORBIT_LIMITS
  const initialView = options.initialView ?? DEFAULT_INITIAL_VIEW

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  })
  renderer.setClearColor(background, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.domElement.setAttribute('data-three-canvas', 'true')
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(background)

  const width = Math.max(1, container.clientWidth || 640)
  const height = Math.max(1, container.clientHeight || 420)
  const camera = new THREE.PerspectiveCamera(fov, width / height, near, far)

  // 明亮教材式光照：环境光保证暗部可辨，主方向光提供立体感
  const ambient = new THREE.AmbientLight(0xffffff, 0.85)
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 0.55)
  const key = new THREE.DirectionalLight(0xffffff, 0.65)
  key.position.set(8, 14, 10)
  scene.add(ambient, hemi, key)

  const tracker = new ResourceTracker()
  let disposed = false

  function applyView(state: OrbitState): void {
    const pos = [
      state.target[0] +
        state.distance * Math.sin(state.polar) * Math.sin(state.azimuth),
      state.target[1] + state.distance * Math.cos(state.polar),
      state.target[2] +
        state.distance * Math.sin(state.polar) * Math.cos(state.azimuth),
    ]
    camera.position.set(pos[0], pos[1], pos[2])
    camera.lookAt(state.target[0], state.target[1], state.target[2])
    camera.updateProjectionMatrix()
    if (!disposed) renderer.render(scene, camera)
  }

  const controls = new OrbitCameraController({
    element: container,
    canvas: renderer.domElement,
    initialView,
    limits,
    onApply: applyView,
  })

  function resize(): void {
    if (disposed) return
    const w = container.clientWidth
    const h = container.clientHeight
    if (w <= 0 || h <= 0) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio))
    renderer.setSize(w, h, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }

  resize()

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
  observer?.observe(container)

  function countObjects(root: THREE.Object3D): number {
    let n = 0
    root.traverse(() => {
      n++
    })
    return n
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    tracker,
    add: (...objects) => {
      if (!disposed) scene.add(...objects)
    },
    remove: (object) => {
      scene.remove(object)
    },
    setBackground: (color) => {
      scene.background = new THREE.Color(color)
      renderer.setClearColor(color, 1)
    },
    resize,
    resetView: () => controls.reset(),
    render: () => {
      if (!disposed) renderer.render(scene, camera)
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      observer?.disconnect()
      controls.dispose()
      tracker.disposeAll()
      renderer.dispose()
      try {
        renderer.forceContextLoss()
      } catch {
        // 部分浏览器在上下文已丢失时无需再强制释放
      }
      renderer.domElement.remove()
    },
    getStats: () => ({
      trackedResources: tracker.size,
      sceneObjects: countObjects(scene),
      pixelRatio: renderer.getPixelRatio(),
      width: container.clientWidth,
      height: container.clientHeight,
      disposed,
    }),
  }
}
