/**
 * 匀强磁场中的带电粒子三维运动（测试版）—— 阶段 B 平台集成与控制器测试。
 *
 * 用法：node --test scripts/charged-particle-3d-integration.test.mjs
 */
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const ROOT = process.cwd()
const server = await createServer({
  configFile: 'vite.config.ts',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
const R = await server.ssrLoadModule('/src/registry/index.ts')
const ctrl = await server.ssrLoadModule(
  '/src/modules/electromagnetism/charged-particle-3d/controller.ts',
)

after(async () => {
  await server.close()
})

const read = (p) => readFileSync(resolve(ROOT, p), 'utf8')

describe('三维最小测试模型 · 平台注册与路由', () => {
  it('模块按 testing 状态正式注册，归属电磁学分类与物理学科', () => {
    const m = R.getModule('electromagnetism', 'charged-particle-3d')
    assert.ok(m, '模块已注册')
    assert.equal(m.title, '匀强磁场中的带电粒子三维运动（测试版）')
    assert.equal(m.type, 'simulation')
    assert.equal(m.status, 'testing')
    assert.equal(m.version, '0.1.0')
    assert.equal(typeof m.loader, 'function')
    assert.equal(R.getModulePath(m), '/electromagnetism/charged-particle-3d')
    const cat = R.getCategory('electromagnetism')
    assert.equal(cat.status, 'testing')
    assert.equal(R.getDisciplineOfModule('electromagnetism', 'charged-particle-3d').id, 'physics')
  })

  it('模块卡片唯一且无重复入口', () => {
    const all = R.getModules()
    assert.equal(all.length, 8)
    assert.equal(all.filter((m) => m.id === 'charged-particle-3d').length, 1)
    assert.equal(R.getModules('electromagnetism').length, 1)
  })

  it('平台主页、学科页与分类页按注册数据自动驱动，路由未改', () => {
    const home = read('src/pages/HomePage.tsx')
    const app = read('src/app/PlatformApp.tsx')
    const modulePage = read('src/pages/ModulePage.tsx')
    assert.ok(home.includes('getDisciplines()'))
    assert.ok(app.includes('path="/:categoryId/:moduleId"'))
    assert.ok(modulePage.includes('loader()'))
  })
})

describe('三维最小测试模型 · 页面结构与文案', () => {
  const jsx = read('src/modules/electromagnetism/charged-particle-3d/App.tsx')
  const css = read('src/modules/electromagnetism/charged-particle-3d/App.css')

  it('正式页面无 prototype / 原型等开发用语', () => {
    assert.ok(!/prototype|原型|阶段\s*[ABC]|开发测试用途/i.test(jsx))
    assert.ok(jsx.includes('中学科学互动实验室 · 物理 · 电磁学'))
    assert.ok(jsx.includes('测试中 · 三维技术验证模型'))
  })

  it('页面接入通用三维框架，保留播放/暂停/重置与显隐开关', () => {
    assert.ok(jsx.includes("from '../../../core/three/Scene3D'"))
    assert.ok(jsx.includes("from './physics'"))
    for (const token of [
      'data-cp3d-play="true"',
      'data-cp3d-reset="true"',
      'data-cp3d-timeline="true"',
      'data-cp3d-scenario="circular"',
      'data-cp3d-scenario="helical"',
      'data-cp3d-toggle="field"',
      'data-cp3d-toggle="vectors"',
      'data-cp3d-view="reset"',
      'data-cp3d-playbar="true"',
    ]) assert.ok(jsx.includes(token), `缺少 ${token}`)
  })

  it('横竖屏布局与播放栏紧贴主场景下方', () => {
    assert.ok(css.includes('grid-template-columns: minmax(0, 1.85fr) minmax(280px, 1fr)'))
    assert.ok(css.includes('@media (max-width: 900px)'))
    assert.ok(css.includes('.cp3d-playbar') && css.includes('margin-top: 8px'))
  })
})

describe('三维最小测试模型 · 播放控制器逻辑', () => {
  it('clampTime 限制时间并处理非法值', () => {
    assert.equal(ctrl.clampTime(-3, 8), 0)
    assert.equal(ctrl.clampTime(99, 8), 8)
    assert.equal(ctrl.clampTime(Number.NaN, 8), 0)
  })

  it('advancePlayback 按倍速推进并在终点自动暂停', () => {
    const s = ctrl.advancePlayback({ t: 1, playing: true, speed: 2 }, 0.5, 5)
    assert.equal(s.t, 2)
    assert.equal(s.playing, true)
    const end = ctrl.advancePlayback({ t: 4.8, playing: true, speed: 2 }, 0.5, 5)
    assert.equal(end.t, 5)
    assert.equal(end.playing, false)
  })

  it('播放/暂停/切换/重置/跳转状态一致', () => {
    const c = ctrl.createPlaybackController()
    assert.deepEqual(c.get(), { t: 0, playing: false, speed: 1 })
    assert.equal(c.toggle().playing, true)
    assert.equal(c.pause().playing, false)
    assert.equal(c.play().playing, true)
    assert.equal(c.seek(3, 6).t, 3)
    assert.equal(c.seek(3, 6).playing, false)
    assert.deepEqual(c.reset(), { t: 0, playing: false, speed: 1 })
  })
})
