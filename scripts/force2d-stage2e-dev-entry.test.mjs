/** 阶段2E 测试入口静态核查：公共入口依赖、单次投影与正式入口隔离 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8')

const HTML = 'dev-force2d-test.html'
const APP = 'src/dev/force2d-test/App.tsx'
const SCENARIOS = 'src/dev/force2d-test/scenarios.ts'
const MAIN = 'src/dev/force2d-test/main.tsx'
const PUBLIC_INDEX = 'src/core/force2d/index.ts'

test('E01 独立开发 HTML 入口存在且仅挂载测试页', () => {
  assert.ok(existsSync(resolve(ROOT, HTML)))
  const html = read(HTML)
  assert.match(html, /id="dev-force2d-root"/)
  assert.match(html, /src="\/src\/dev\/force2d-test\/main\.tsx"/)
  assert.doesNotMatch(html, /src="\/src\/main\.tsx"/)
  const main = read(MAIN)
  assert.match(main, /getElementById\('dev-force2d-root'\)/)
})

test('E02 测试页仅从 force2d/index.ts 公共入口导入', () => {
  for (const rel of [APP, SCENARIOS, MAIN]) {
    const src = read(rel)
    for (const match of src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const spec = match[1]
      if (spec.includes('force2d')) {
        assert.equal(spec, '../../core/force2d', `${rel} 绕过了公共入口：${spec}`)
      }
    }
  }
  assert.match(read(APP), /开发验收用途，非正式教学模型/)
  assert.match(read(APP), /未加入模型注册与教材导航/)
})

test('E03 每次绘制仅一次 projectScene 与 layoutLabels，renderScene/buildHitTargets 共享结果', () => {
  const src = read(APP)
  for (const fn of ['projectScene', 'layoutLabels', 'renderScene', 'buildHitTargets']) {
    assert.equal((src.match(new RegExp(`\\b${fn}\\(`, 'g')) ?? []).length, 1, `${fn} 调用次数异常`)
  }
  const projectIdx = src.indexOf('const view = projectScene(')
  const placementsIdx = src.indexOf('const placements = layoutLabels(')
  const renderIdx = src.indexOf('renderScene({')
  const targetsIdx = src.indexOf('const targets = buildHitTargets(')
  assert.ok(projectIdx >= 0 && placementsIdx > projectIdx && renderIdx > placementsIdx && targetsIdx > renderIdx)
  assert.match(src, /view,\s*\n\s*labels: renderLabels/)
  assert.match(src, /const targets = buildHitTargets\(view, placements\)/)
})

test('E04 六个验收场景 A-F 齐全且均使用 Scene2D', () => {
  const src = read(SCENARIOS)
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F']) {
    assert.match(src, new RegExp(`id: '${id}',\\n\\s+title:`))
  }
  assert.match(src, /import type \{[\s\S]*Scene2D[\s\S]*\} from '\.\.\/\.\.\/core\/force2d'/)
  assert.match(src, /E-invalid/)
  assert.match(src, /L-F-wide/)
  assert.match(src, /L-F-tall/)
})

test('E05 正式入口、注册表与教材数据未引用测试页', () => {
  const files = [
    'src/app/PlatformApp.tsx',
    'src/main.tsx',
    ...readdirSync(resolve(ROOT, 'src/registry')).map((f) => `src/registry/${f}`),
    ...readdirSync(resolve(ROOT, 'src/textbook')).map((f) => `src/textbook/${f}`),
  ]
  for (const rel of files) {
    assert.doesNotMatch(read(rel), /dev-force2d-test|dev\/force2d-test/, `${rel} 意外引用测试入口`)
  }
  assert.ok(existsSync(resolve(ROOT, PUBLIC_INDEX)))
})
