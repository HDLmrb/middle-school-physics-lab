/**
 * 阶段 B.1 布局静态约束测试：
 * 1. 播放控制栏位于河道主画面正下方并与其同宽，且不重复出现。
 * 2. 下方顺序为实时读数 → 实验参数 → x-t / y-t 图像。
 * 3. 阶段 A / B 已验收的物理、时钟、状态转移、绘图与测试文件 SHA256 不变。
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

const FROZEN = {
  'src/modules/kinematics/motion-composition/physics.ts': '13dd98f45b64fa79976d9f1e72163b070472181b94eb550fa61fadd4b9eed62d',
  'src/modules/kinematics/motion-composition/scenes.ts': '32a1d9d63fe4788d42a13674a427830d53696af30e9c23e43c7415de11e3d77f',
  'src/core/kinematics2d/clock.ts': '2d149b5a5d5efa3b1878329fb98ff55e236c995aabdfeaf054cb49d1cdfda016',
  'src/modules/kinematics/motion-composition/controller.ts': '393c72032fadf4ce246b3bb4a0039a827b6564f027500e1cc3d3a62d7f5c74a4',
  'src/modules/kinematics/motion-composition/draw/stage.ts': 'd8b09359968e60d6665fbf71d326cd72d6ea140ea4cae4e2b5aee60aa6140fdf',
  'src/modules/kinematics/motion-composition/draw/vectorDiagram.ts': 'e75ce158a5226388927714dbd8c413268d5b66123694afed16cd7f03d08d0f44',
  'src/modules/kinematics/motion-composition/draw/components.ts': 'd1957ed4ade186370d7762e9b29c495417a631baecc8a1915e8e0cc0b7c026a6',
  'src/modules/kinematics/motion-composition/draw/chart.ts': 'c5f66c1464cef4c21befb3d2814e207077453e0d56f6a38157258d7a5ad62fda',
  'scripts/motion-composition.test.mjs': 'ec3786dacae5ff9d52829c34bfdfb1802fb4bd6f82c45ba001dd7ec5404d2c27',
  'scripts/motion-composition-ui.test.mjs': '1f0e1f07d439a11b4afd6041ed8d27eb619c8170abb1c467bb5915baebe270fc',
}

describe('阶段 B.1 布局静态约束', () => {
  const jsx = read('src/modules/kinematics/motion-composition/App.tsx')
  const css = read('src/modules/kinematics/motion-composition/App.css')

  it('主实验区由河道卡片与紧贴其下的唯一播放控制栏组成', () => {
    const pane = jsx.match(/<div className="mc-main-pane">([\s\S]*?)<\/div>\s*\n\s*<div className="mc-side-pane">/)
    assert.ok(pane, '存在 mc-main-pane')
    const inner = pane[1]
    const stageIdx = inner.indexOf('<section className="mc-card mc-stage-card">')
    const playIdx = inner.indexOf('<section className="mc-playbar"')
    assert.ok(stageIdx >= 0 && playIdx > stageIdx, '播放控制栏紧跟在河道主画面之后')
    assert.equal((inner.match(/mc-playbar"/g) || []).length, 1, '播放控制栏不重复')
    assert.equal((inner.match(/className="mc-btn primary"/g) || []).length, 1, '播放/暂停按钮唯一')
    assert.equal((inner.match(/aria-label="时间进度滑块"/g) || []).length, 1, '时间进度滑块唯一')
    assert.equal((inner.match(/aria-label="播放倍速"/g) || []).length, 1, '倍速选择唯一')
  })

  it('播放控制栏保留播放/暂停、重置、当前时间、倍速与时间滑块', () => {
    const pane = jsx.match(/<div className="mc-main-pane">([\s\S]*?)<\/div>\s*\n\s*<div className="mc-side-pane">/)[1]
    const bar = pane.slice(pane.indexOf('<section className="mc-playbar"'))
    for (const token of [
      'handleToggle', 'handleResetProgress', 'ref={timeValueRef}',
      'SPEED_OPTIONS.map', 'handleSpeed', 'ref={timeSliderRef}', 'handleSeek',
      'playing ?', 'finished ?',
    ]) assert.ok(bar.includes(token), `控制栏包含 ${token}`)
    assert.ok(!bar.includes('handleRestoreDefaults'), '恢复默认参数不放入紧凑控制栏')
    assert.ok(!bar.includes('mc-readout"'), '实时读数不放入紧凑控制栏')
  })

  it('横屏与竖屏网格均将播放控制栏绑定在河道下方的同一左栏', () => {
    const area = css.match(/\.mc-layout\s*\{([\s\S]*?)\}/)[1]
    assert.ok(area.includes("'main side'"), '横屏左右分栏')
    assert.ok(area.includes("'readouts readouts'"), '读数区通栏')
    assert.ok(area.includes("'params params'"), '参数区通栏')
    assert.ok(area.includes("'chart chart'"), '图像区通栏')
    assert.ok(css.includes('.mc-main-pane') && css.includes('gap: 8px'), '主栏内控制栏与河道小间距紧贴')
    assert.ok(css.includes('.mc-playbar-seek'), '时间滑块独立第二行')
    assert.ok(css.includes('.mc-btn.primary[data-playing=\'true\']'), '播放中按钮有明显状态区分')
    const narrow = css.match(/@media \(max-width: 900px\)\s*\{([\s\S]*?)\n\}/)[1]
    assert.ok(narrow.includes("'main'"), '竖屏主栏纵向排列')
    assert.ok(narrow.includes("'side'"), '竖屏辅助区在主栏之后')
    assert.ok(narrow.includes("'readouts'") && narrow.includes("'params'") && narrow.includes("'chart'"), '竖屏下方顺序保持')
  })

  it('DOM 中各卡片顺序保持 河道→矢量→分运动→读数→参数→图像', () => {
    const order = [
      'mc-stage-card', 'mc-playbar', 'mc-vector-card', 'mc-component-card',
      'mc-readout-card', 'mc-params-card', 'mc-chart-card',
    ]
    let prev = -1
    for (const cls of order) {
      const idx = jsx.indexOf(`${cls}"`)
      assert.ok(idx > prev, `${cls} 位于前一项之后`)
      prev = idx
    }
    assert.equal((jsx.match(/<canvas\b/g) || []).length, 4, '四块画布数量不变')
  })

  it('阶段 A / B 已验收的物理、时钟、绘图与测试文件未改动', () => {
    for (const [file, expected] of Object.entries(FROZEN)) {
      assert.equal(sha(file), expected, `${file} SHA256 应保持不变`)
    }
  })
})
