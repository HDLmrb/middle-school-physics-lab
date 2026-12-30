/**
 * 平台通用三维实验基础框架 —— 阶段 A 专项测试
 *
 * 覆盖球坐标视角数学、触控缩放计算与 WebGL 资源登记释放。
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码（零新增测试依赖）。
 * 用法：node --test scripts/three-framework.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let orbit
let trackerMod
let types

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  orbit = await server.ssrLoadModule('/src/core/three/orbit-control.ts')
  trackerMod = await server.ssrLoadModule('/src/core/three/resource-tracker.ts')
  types = await server.ssrLoadModule('/src/core/three/types.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} 应接近 ${expected}`)

describe('三维框架 · 视角与控制数学', () => {
  it('导出默认视角约束与初始视角', () => {
    assert.equal(types.DEFAULT_INITIAL_VIEW.target.length, 3)
    assert.ok(types.DEFAULT_ORBIT_LIMITS.minPolar > 0)
    assert.ok(types.DEFAULT_ORBIT_LIMITS.maxPolar < Math.PI)
    assert.ok(types.DEFAULT_ORBIT_LIMITS.minDistance > 0)
  })

  it('clamp 限制有限值并处理非法输入', () => {
    close(orbit.clamp(5, 0, 3), 3)
    close(orbit.clamp(-5, 0, 3), 0)
    close(orbit.clamp(1.5, 0, 3), 1.5)
    close(orbit.clamp(Number.NaN, 0, 3), 0)
  })

  it('clampOrbit 将极角与距离约束到合法区间', () => {
    const s = orbit.clampOrbit(
      { azimuth: 1.2, polar: 9, distance: 0.01, target: [1, 2, 3] },
      { ...types.DEFAULT_ORBIT_LIMITS, minDistance: 2, maxDistance: 20 },
    )
    close(s.polar, types.DEFAULT_ORBIT_LIMITS.maxPolar)
    close(s.distance, 2)
    assert.deepEqual(s.target, [1, 2, 3])
  })

  it('clampOrbit 对非有限方位角回退默认视角', () => {
    const s = orbit.clampOrbit({ azimuth: Number.NaN, polar: 1, distance: 8, target: [0, 0, 0] })
    close(s.azimuth, types.DEFAULT_INITIAL_VIEW.azimuth)
  })

  it('orbitToPosition 在经典视角下与右手系一致', () => {
    const pos = orbit.orbitToPosition({
      azimuth: 0,
      polar: Math.PI / 2,
      distance: 10,
      target: [0, 0, 0],
    })
    close(pos[0], 0)
    close(pos[1], 0)
    close(pos[2], 10)
    const top = orbit.orbitToPosition({
      azimuth: 0,
      polar: 0.001,
      distance: 10,
      target: [0, 0, 0],
    })
    assert.ok(top[1] > 9.99)
  })

  it('orbitToPosition 正确叠加观察中心偏移', () => {
    const pos = orbit.orbitToPosition({
      azimuth: Math.PI / 2,
      polar: Math.PI / 2,
      distance: 5,
      target: [1, 2, 3],
    })
    close(pos[0], 6)
    close(pos[1], 2)
    close(pos[2], 3)
  })

  it('touchSpread 计算双指间距', () => {
    close(orbit.touchSpread({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
    close(orbit.touchSpread({ x: 10, y: 10 }, { x: 10, y: 10 }), 0)
  })

  it('zoomDistance 按捏合比例缩放并受边界约束', () => {
    const limits = { ...types.DEFAULT_ORBIT_LIMITS, minDistance: 2, maxDistance: 20 }
    close(orbit.zoomDistance(10, 2, limits), 5)
    close(orbit.zoomDistance(10, 0.5, limits), 20)
    close(orbit.zoomDistance(1, 10, limits), 2)
    close(orbit.zoomDistance(100, 0.1, limits), 20)
    close(orbit.zoomDistance(10, Number.NaN, limits), 10)
    close(orbit.zoomDistance(10, -1, limits), 10)
  })
})

describe('三维框架 · 资源登记与释放', () => {
  it('track 登记资源并可统计数量', () => {
    const tracker = new trackerMod.ResourceTracker()
    let disposed = 0
    tracker.track({ dispose: () => { disposed++ } })
    tracker.track({ dispose: () => { disposed++ } })
    assert.equal(tracker.size, 2)
    assert.equal(tracker.isDisposed, false)
    assert.equal(disposed, 0)
  })

  it('release 释放单个资源且不重复释放', () => {
    const tracker = new trackerMod.ResourceTracker()
    let disposed = 0
    const res = { dispose: () => { disposed++ } }
    tracker.track(res)
    tracker.release(res)
    tracker.release(res)
    assert.equal(disposed, 1)
    assert.equal(tracker.size, 0)
  })

  it('disposeAll 释放全部资源且幂等', () => {
    const tracker = new trackerMod.ResourceTracker()
    let disposed = 0
    for (let i = 0; i < 5; i++) tracker.track({ dispose: () => { disposed++ } })
    tracker.disposeAll()
    tracker.disposeAll()
    assert.equal(disposed, 5)
    assert.equal(tracker.size, 0)
    assert.equal(tracker.isDisposed, true)
  })

  it('已释放后再 track 立即销毁传入资源，避免泄漏', () => {
    const tracker = new trackerMod.ResourceTracker()
    tracker.disposeAll()
    let disposed = 0
    tracker.track({ dispose: () => { disposed++ } })
    assert.equal(disposed, 1)
    assert.equal(tracker.size, 0)
  })
})
