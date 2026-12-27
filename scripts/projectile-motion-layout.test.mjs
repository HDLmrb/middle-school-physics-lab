/**
 * 抛体运动阶段 B 布局与保护范围静态约束测试：
 * 1. 播放控制栏紧贴主场景下方且同宽，位于 pm-main-pane 内。
 * 2. 竖屏/窄屏按可用宽度切换单列，两个分运动区优先并排。
 * 3. 阶段 A 物理核心与专项测试、既有 10 项 SHA256 冻结文件全部零改动。
 * 4. 独立原型入口保留并标识开发测试用途；正式模块按 available 状态注册且正式页面无开发用语。
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8')
const sha = (p) => createHash('sha256').update(readFileSync(resolve(ROOT, p))).digest('hex')

const PHASE_A_FROZEN = {
  'src/modules/kinematics/projectile-motion/physics.ts': '0105e3c05adcf09fb900d75755f06f5f091f6f6fd5da367f4bda54e98b972e36',
  'scripts/projectile-motion.test.mjs': '60c0bfbcabd8d69cfa7b37e4222c75dfc88e1993bb5ff02c6d2b8b680f2feb00',
}

/** 从既有冻结测试中提取 10 项已验收文件哈希，避免重复维护 */
function legacyFrozen() {
  const src = read('scripts/motion-composition-layout.test.mjs')
  const block = src.match(/const FROZEN = \{([\s\S]*?)\n\}/)
  assert.ok(block, '既有冻结清单可读')
  const entries = [...block[1].matchAll(/'([^']+)':\s*'([0-9a-f]{64})'/g)]
  assert.equal(entries.length, 10, '既有冻结文件为 10 项')
  return Object.fromEntries(entries.map((m) => [m[1], m[2]]))
}

describe('抛体运动阶段 B · 布局与冻结保护', () => {
  const jsx = read('src/modules/kinematics/projectile-motion/App.tsx')
  const css = read('src/modules/kinematics/projectile-motion/App.css')

  it('阶段 A 两个文件 SHA256 完全冻结', () => {
    for (const [path, hash] of Object.entries(PHASE_A_FROZEN)) {
      assert.equal(sha(path), hash, `${path} 与阶段 A 交付一致`)
    }
  })

  it('既有 10 项 SHA256 冻结文件全部保持一致', () => {
    for (const [path, hash] of Object.entries(legacyFrozen())) {
      assert.equal(sha(path), hash, `${path} 保持不变`)
    }
  })

  it('主场景中播放控制栏紧贴主场景卡片下方且唯一', () => {
    const pane = jsx.match(/<div className="pm-main-pane">([\s\S]*?)<\/div>\s*\n\s*<div className="pm-side-pane">/)
    assert.ok(pane, '存在 pm-main-pane')
    const inner = pane[1]
    const stageIdx = inner.indexOf('<section className="pm-card pm-stage-card">')
    const playIdx = inner.indexOf('<section className="pm-playbar"')
    assert.ok(stageIdx >= 0 && playIdx > stageIdx, '播放控制栏在主场景正下方')
    assert.equal((inner.match(/pm-playbar"/g) || []).length, 1, '播放控制栏唯一')
    for (const token of [
      'data-pm-action="toggle"', 'data-pm-action="step"', 'data-pm-action="reset"',
      'data-pm-action="apex"', 'SPEED_OPTIONS.map', 'ref={timeSliderRef}', 'handleSeek',
    ]) assert.ok(inner.includes(token), `主栏包含 ${token}`)
    assert.ok(!inner.includes('pm-params-card'), '参数区不隔开主场景与播放栏')
  })

  it('DOM 卡片顺序与竖屏媒体查询顺序满足教学布局', () => {
    const order = [
      'pm-card pm-stage-card', '<section className="pm-playbar"',
      'data-pm="comp-x"', 'data-pm="params"', 'data-pm="readouts"', 'data-pm="charts"',
    ]
    let prev = -1
    for (const token of order) {
      const idx = jsx.indexOf(token)
      assert.ok(idx > prev, `${token} 顺序正确`)
      prev = idx
    }
    assert.equal((jsx.match(/<canvas /g) || []).length, 4, '主场景、水平区、竖直区、图像共四块画布')
    const area = css.match(/\.pm-layout\s*\{([\s\S]*?)\}/)[1]
    assert.ok(area.includes("'main side'"), '横屏左右分栏')
    assert.ok(area.includes("'params params'") && area.includes("'readouts readouts'"), '下方通栏顺序')
    assert.ok(css.includes('.pm-main-pane') && css.includes('gap: 8px'), '主场景与播放栏紧贴')
    const portrait = css.match(/@media \(max-width: 899px\)\s*\{([\s\S]*?)\n\}/)[1]
    assert.ok(portrait.includes("'main'") && portrait.includes("'side'"), '竖屏主场景后接辅助区')
    assert.ok(portrait.includes("'params'") && portrait.includes("'readouts'") && portrait.includes("'charts'"), '竖屏下方顺序')
    assert.ok(portrait.includes('repeat(2, minmax(0, 1fr))'), '竖屏两个辅助区优先并排')
    assert.ok(css.includes('@media (max-width: 619px)'), '窄屏辅助区纵向排列')
  })

  it('独立原型入口标识开发用途，正式模块已按 available 注册且正式页面无开发用语', () => {
    const html = read('projectile-prototype.html')
    assert.ok(html.includes('preview.tsx'), '原型挂载独立入口')
    assert.ok(html.includes('阶段 B 交互原型（开发测试用途）'), '原型标题明确开发测试用途')
    assert.ok(jsx.includes('中学科学互动实验室 · 运动学 · 抛体运动模型'), '正式页面 eyebrow 为正式文案')
    assert.ok(!/prototype|原型|阶段 B|开发测试用途/.test(jsx), '正式页面不得残留开发用语')
    const registry = read('src/registry/modules.ts')
    assert.ok(registry.includes("id: 'projectile-motion'"), '正式模块已注册')
    assert.ok(registry.includes("categoryId: 'kinematics'"), '归属运动学分类')
    assert.ok(/id: 'projectile-motion'[\s\S]*?status: 'available'/.test(registry), '正式模块状态为 available')
  })
})
