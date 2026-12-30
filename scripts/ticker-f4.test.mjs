/**
 * 打点计时器虚拟实验模块 —— 阶段 F4 平台注册与导航接入专项测试
 *
 * 覆盖 F4-01 ~ F4-10：注册唯一性与状态、学科分类归属、平台入口生成、
 * 模块路由与懒加载、平台返回导航、旧运动学模块不受影响、双区常驻切换、
 * 无重复注册或路由、刷新/直接访问规范、冻结文件 SHA256 零变化。
 *
 * 用法：node --test scripts/ticker-f4.test.mjs
 * 浏览器导航与布局验收另行统计，不以源码断言替代。
 */

import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8')
const sha256 = (rel) =>
  createHash('sha256').update(readFileSync(resolve(ROOT, rel))).digest('hex')

let server
let R

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  R = await server.ssrLoadModule('/src/registry/index.ts')
})

after(async () => {
  await server?.close()
})

const MODULE_DIR = 'src/modules/inquiry/ticker-timer/'

/**
 * F3 冻结的最终 SHA256 基线（F4 开发前逐文件核对一致）。
 * 实际测试开放阶段仅等价更新 TickerLabWorkspace.tsx、KnowledgeMapWorkspace.tsx
 * 与两个旧运动学模型 App.tsx 的哈希（解除阶段四门禁、统一观察区→三图→参数区布局、
 * 分阶段模型新增汽车刹车情景切换，均为布局/入口/情景 UI 调整，不改物理核心与操作顺序），
 * 其余 24 项零变化。
 */
const FROZEN_SHA256 = {
  'src/app/PlatformApp.tsx': '6c04f07ecdcf33737b377b4d503f6068cb054db7f73628279186c7d27b1ebd43',
  'src/app/PlatformLayout.tsx': '0bed1f50e5ab2808734f9eafd9904e44c0b1fa3e429fe6f6bbbe9a282ebc1d43',
  'src/core/components/Breadcrumbs.tsx': '96fdc2e8b49e8287b6756013b8d6aafd29de7a35482fa8ee70a48beb76998847',
  'src/registry/validate.ts': '1d200457ab6557defaa997b399d8b4c0b3ad5c3f809c89d3fcb2fb8939c273aa',
  'src/modules/inquiry/ticker-timer/physics.ts': '24ac2d1aeb30a8c998175a54fd0ab9a8b78a45e36aca29b9491ab80b25ebf5ab',
  'src/modules/inquiry/ticker-timer/sampling.ts': '621e5c39aba30f45b8b5be63359ab91758ffd200f042e0af9d72e1b6aee7a8f8',
  'src/modules/inquiry/ticker-timer/tape.ts': '841a9fa3a7affb36f5448f03eeebfadbd09882298fd5c9b187d6ad7fca87f2a8',
  'src/modules/inquiry/ticker-timer/analysis.ts': '46a951a94069e0a883d2d83e089239a1bc4a2b8a6b71a6a2a6877b2464ed1bac',
  'src/modules/inquiry/ticker-timer/state.ts': '02a7ba07fb43a65bc5b586c2f5781d0685ea4360fe0d580a0f14b74b9d7b7772',
  'src/modules/inquiry/ticker-timer/view.ts': '3cd7784c4f6c8f77ff0de2b8e6255c4309a55649db245c023d8e9c83a8e974df',
  'src/modules/inquiry/ticker-timer/apparatus.ts': '5763899db5fd513c41b47eb41639506e0d833faef8da3019d8954ff04ec38a3a',
  'src/modules/inquiry/ticker-timer/App.tsx': '68d221a3985be0f2554ec6e5a56f543f6d9a211fe43b6648ad9bb94bf3f1725d',
  'src/modules/inquiry/ticker-timer/TickerLabWorkspace.tsx': '8f056f632235df0a8c2ea144b67e9bd672b2f5cb21d1cbc58c3a8b5ff921d43b',
  'src/modules/inquiry/ticker-timer/MeasurementReadOnlyGuard.tsx': '99243542df19a63b6eea943c241907b3b76a93f45cd779155d0d81f38b8f3808',
  'src/modules/inquiry/ticker-timer/components/TapeResult.tsx': '8837da8d2d78ca006e02dd09d4d406c69522255e2dfa41a23f4ab231d3b5fa01',
  'src/modules/inquiry/ticker-timer/measurement/E1App.tsx': '12ffc25c3367fa5c8d632c80c4b281439de401c81c28d33340445001afc7401a',
  'src/modules/inquiry/ticker-timer/measurement/data/records.ts': '4b5b332b5d14e446e357fb203af7dc7a49134b5ed4858a93b2701e9e1dbe89a1',
  'src/modules/inquiry/ticker-timer/measurement/data/derived.ts': '7c51a39f426ac11b5c234e518d30859b802f6aca1a766106cb4c8968290a5b32',
  'src/modules/inquiry/ticker-timer/measurement/data/fitSelection.ts': '0d3ea13acabdc3af02fcfb20b65e9b7cf3d2505589838481f047f468fb2e1d93',
  'src/modules/inquiry/ticker-timer/measurement/data/useMeasurementData.ts': 'fc6ad59341cf7b5c611a0d21afa5048b19f8a1f948dce3f004139fc0b0e34cb7',
  'src/modules/inquiry/ticker-timer/knowledge/knowledgeGraphData.ts': '9d7730f0502cb3be83fefa1b490f5d10d430d5ac61acf8cbe2ce529fb3a07d9c',
  'src/modules/inquiry/ticker-timer/knowledgeMap/KnowledgeMapWorkspace.tsx': 'c0c99f57a3881748f0b80bc19cbe6bebccdb3e2263e100e54f0aefbf8eb35b24',
  'src/modules/kinematics/uniform-acceleration/App.tsx': '07f0a070836a2929fd4ecd522e1a8622c9c20cb00daefac3a39b9ce2754268c3',
  'src/modules/kinematics/uniform-acceleration/physics.ts': '07b6752d28b564b53d9c8b33ab3b8f91b0141765f7ca595d9a033202c522b035',
  'src/modules/kinematics/uniform-acceleration/view.ts': 'b3d60593d15c02abc711dad0e1402dc27f4d5624effa4b65919c7e58255183ac',
  'src/modules/kinematics/piecewise-acceleration/App.tsx': '34b7246cab5171745dd1ccaa3654765dc06c065246c7f42894bbc1ba27495111',
  'src/modules/kinematics/piecewise-acceleration/physics.ts': 'fe1d91f43885d9e33c048d976c459b0c4982586a7dc687ab0399fddc05ba13a1',
  'src/modules/kinematics/piecewise-acceleration/view.ts': '972e071d01456fe08dbc2f7cab87b6438b171c890c113c52dd1aa6752d48d70f',
}

test('F4-01 打点计时器模块注册唯一且有效', () => {
  assert.deepEqual(R.validateRegistry(R.REGISTRY).errors, [])
  const hits = R.getModules().filter(
    (m) => m.id === 'ticker-timer' && m.categoryId === 'inquiry',
  )
  assert.equal(hits.length, 1, 'ticker-timer 只能注册一次')
  assert.equal(R.getModules().filter((m) => m.id === 'ticker-timer').length, 1)
  const m = hits[0]
  assert.equal(m.title, '打点计时器实验')
  assert.equal(m.status, 'testing', 'F5 真机验收尚未完成，应为测试中而非已开放')
  assert.equal(typeof m.loader, 'function')
  assert.ok(m.description.includes('虚拟实验'), '简介应明确虚拟实验性质')
  for (const key of ['认识打点计时器', '按顺序', '观察与测量纸带', '整理读数', '速度与时间的关系', '知识地图']) {
    assert.ok(m.description.includes(key), `简介缺少要点：${key}`)
  }
  assert.ok(!/考试|评分|成绩|通关|真机|分数/.test(m.description), '简介不得宣传未实现功能')
})

test('F4-02 物理学科及 inquiry 分类归属正确', () => {
  const category = R.getCategory('inquiry')
  assert.ok(category)
  assert.equal(category.title, '实验探究')
  assert.equal(category.disciplineId, 'physics')
  assert.equal(category.status, 'testing')
  assert.equal(R.getDisciplineOfCategory('inquiry').id, 'physics')
  const m = R.getModule('inquiry', 'ticker-timer')
  assert.equal(R.getDisciplineOfModule('inquiry', 'ticker-timer').id, 'physics')
  assert.equal(m.type, 'simulation')
  assert.equal(R.getModulePath(m), '/inquiry/ticker-timer')
  assert.equal(R.resolveTopLevel('inquiry')?.kind, 'category')
})

test('F4-03 平台入口能够定位到正确模块', () => {
  const home = read('src/pages/HomePage.tsx')
  const disciplinePage = read('src/pages/DisciplinePage.tsx')
  const categoryPage = read('src/pages/CategoryPage.tsx')
  for (const src of [home, disciplinePage, categoryPage]) {
    assert.ok(!src.includes('ticker-timer'), '页面不得硬编码模块入口')
    assert.ok(!src.includes("'inquiry'"), '页面不得硬编码分类入口')
  }
  assert.ok(home.includes('getDisciplines()') && home.includes('to={`/${discipline.id}`}'))
  assert.ok(disciplinePage.includes('getCategories(discipline.id)') && disciplinePage.includes('to={`/${category.id}`}'))
  assert.ok(categoryPage.includes('getModules(category.id)') && categoryPage.includes('to={getModulePath(module)}'))
  // 按平台入口生成链路逐层推导
  assert.ok(R.getDisciplines().some((d) => d.id === 'physics' && d.status === 'available'))
  assert.ok(R.getCategories('physics').some((c) => c.id === 'inquiry' && c.status !== 'planned'))
  const m = R.getModules('inquiry').find((x) => x.id === 'ticker-timer')
  assert.ok(m && R.getModulePath(m) === '/inquiry/ticker-timer')
  assert.ok(!['planned'].includes(m.status), '不应落入 ComingSoonPage')
})

test('F4-04 模块路由可访问且懒加载目标有效', async () => {
  const platform = read('src/app/PlatformApp.tsx')
  const modulePage = read('src/pages/ModulePage.tsx')
  assert.ok(platform.includes('<Route path="/:categoryId/:moduleId" element={<ModulePage />} />'))
  assert.ok(modulePage.includes('useParams()') && modulePage.includes('getModule(categoryId, moduleId)'))
  assert.ok(modulePage.includes('loader={module.loader}'))
  const m = R.getModule('inquiry', 'ticker-timer')
  assert.ok(m.loader)
  const loaded = await m.loader()
  assert.equal(typeof loaded.default, 'function', 'loader 应导出默认组件')
  const ssr = await server.ssrLoadModule('/src/modules/inquiry/ticker-timer/TickerLabWorkspace.tsx')
  assert.equal(typeof ssr.default, 'function')
  assert.equal(ssr.default.name, 'TickerLabWorkspace')
})

test('F4-05 平台返回导航正确且复用面包屑', () => {
  const layout = read('src/app/PlatformLayout.tsx')
  const crumbs = read('src/core/components/Breadcrumbs.tsx')
  assert.ok(layout.includes('!isHome') || layout.includes('isHome ?'))
  assert.ok(layout.includes('<Breadcrumbs />'), '非主页统一显示平台面包屑')
  assert.ok(crumbs.includes("{ label: '平台', to: '/' }"))
  assert.ok(crumbs.includes('resolveTopLevel') && crumbs.includes('getDisciplineOfCategory'))
  assert.ok(crumbs.includes('getCategory(categoryId)') && crumbs.includes('getModule(categoryId, moduleId)'))
  // 核验 /inquiry/ticker-timer 的返回链：平台 → 物理 → 实验探究 → 打点计时器实验
  assert.equal(R.resolveTopLevel('physics')?.kind, 'discipline')
  assert.equal(R.resolveTopLevel('inquiry')?.kind, 'category')
  assert.equal(R.getDisciplineOfCategory('inquiry').title, '物理')
  assert.equal(R.getCategory('inquiry').title, '实验探究')
  assert.equal(R.getModule('inquiry', 'ticker-timer').title, '打点计时器实验')
  assert.ok(!read(`${MODULE_DIR}TickerLabWorkspace.tsx`).includes('返回平台'), '不得在模块内另建平行返回入口')
})

test('F4-06 旧运动学模块注册与路由不受影响', () => {
  const kinematics = R.getModules('kinematics')
  assert.equal(kinematics.length, 6)
  assert.deepEqual(
    kinematics.map((m) => m.id),
    [
      'uniform-acceleration',
      'piecewise-acceleration',
      'dual-car-chase',
      'vertical-motion',
      'motion-composition',
      'projectile-motion',
    ],
  )
  for (const m of kinematics.slice(0, 4)) {
    assert.equal(m.status, 'available')
    assert.equal(m.version, m.id === 'uniform-acceleration' ? '2.0.0' : '1.0.0')
    assert.equal(m.categoryId, 'kinematics')
    assert.equal(R.getDisciplineOfModule('kinematics', m.id).id, 'physics')
    assert.equal(R.getModulePath(m), `/kinematics/${m.id}`)
    assert.equal(typeof m.loader, 'function')
    assert.ok(existsSync(resolve(ROOT, `src/modules/kinematics/${m.id}/App.tsx`)))
  }
  const added = kinematics[4]
  assert.equal(added.id, 'motion-composition')
  assert.equal(added.title, '小船渡河模型')
  assert.equal(added.status, 'available')
  assert.equal(added.version, '1.0.0')
  assert.equal(R.getModulePath(added), '/kinematics/motion-composition')
  assert.equal(R.getDisciplineOfModule('kinematics', added.id).id, 'physics')
  assert.equal(typeof added.loader, 'function')
  assert.ok(existsSync(resolve(ROOT, 'src/modules/kinematics/motion-composition/App.tsx')))
  assert.equal(R.getCategory('two-dimensional-motion'), undefined)
  const projectile = kinematics[5]
  assert.equal(projectile.id, 'projectile-motion')
  assert.equal(projectile.title, '抛体运动模型')
  assert.equal(projectile.status, 'available')
  assert.equal(R.getModulePath(projectile), '/kinematics/projectile-motion')
  assert.equal(R.getDisciplineOfModule('kinematics', projectile.id).id, 'physics')
  assert.equal(typeof projectile.loader, 'function')
  assert.ok(existsSync(resolve(ROOT, 'src/modules/kinematics/projectile-motion/App.tsx')))
})

test('F4-07 实验工作区与知识地图内部切换不受影响', () => {
  const ws = read(`${MODULE_DIR}TickerLabWorkspace.tsx`)
  assert.ok(ws.includes("type TopEntry = 'workspace' | 'knowledge-map'"))
  assert.ok(ws.includes("useState<TopEntry>('workspace')"), '默认展示实验工作区')
  assert.ok(ws.includes('data-tlw="layout"') && ws.includes('data-tlw="knowledge-map-host"'))
  assert.ok(ws.includes('tlw-workspace-hidden') && ws.includes('inert=') && ws.includes('aria-hidden='))
  assert.ok(ws.includes('<DExperimentAdapter') && ws.includes('<E3Controller />'))
  assert.ok(ws.includes('onJumpFromKnowledgeMap') && ws.includes('const measurementUnlocked = true'), '知识地图跳转与测量入口开放保留')
  const guard = read(`${MODULE_DIR}MeasurementReadOnlyGuard.tsx`)
  assert.ok(guard.includes('data-e2="e2-app"'), 'E3 唯一实例保护仍在')
})

test('F4-08 平台注册不引入重复模块或重复路由', () => {
  const keys = R.getModules().map((m) => `${m.categoryId}/${m.id}`)
  assert.equal(new Set(keys).size, keys.length, '模块路径不得重复')
  assert.equal(R.getModules().length, 8)
  assert.equal(readdirSync(resolve(ROOT, 'src/registry')).sort().join(','),
    'categories.ts,disciplines.ts,index.ts,modules.ts,types.ts,validate.ts')
  const platform = read('src/app/PlatformApp.tsx')
  assert.equal((platform.match(/<Route\b/g) || []).length, 4)
  assert.ok(!platform.includes('ticker-timer'), '不得新增针对本模块的专用路由')
  assert.ok(!/HashRouter|createBrowserHistory/.test(platform))
})

test('F4-09 页面刷新及直接访问符合平台现有规范', () => {
  const platform = read('src/app/PlatformApp.tsx')
  const modulePage = read('src/pages/ModulePage.tsx')
  assert.ok(platform.includes('<BrowserRouter>'))
  assert.ok(platform.includes('<Route path="/" element={<HomePage />} />'))
  assert.ok(platform.includes('<Route path="/:first" element={<TopLevelPage />} />'))
  assert.ok(platform.includes('<Route path="*" element={<NotFoundPage />} />'))
  assert.ok(modulePage.includes('key={`${module.categoryId}/${module.id}`}'), '模块实例按路由键挂载')
  assert.ok(modulePage.includes('if (!module) return <NotFoundPage />'))
  // 直接访问 /inquiry/ticker-timer 与刷新时按注册数据解析，不依赖新持久化
  assert.ok(R.getModule('inquiry', 'ticker-timer'))
  assert.ok(R.getModule('optics', 'ticker-timer') === undefined)
  for (const rel of ['src/app/PlatformApp.tsx', 'src/app/PlatformLayout.tsx',
    'src/pages/HomePage.tsx', 'src/pages/DisciplinePage.tsx',
    'src/pages/CategoryPage.tsx', 'src/pages/ModulePage.tsx']) {
    assert.ok(!/localStorage|sessionStorage/.test(read(rel)), `${rel} 不得引入新持久化机制`)
  }
})

test('F4-10 平台接入未改变冻结的实验逻辑与图谱数据', () => {
  for (const [rel, expected] of Object.entries(FROZEN_SHA256)) {
    assert.equal(sha256(rel), expected, `冻结文件 SHA256 变化：${rel}`)
  }
  assert.equal(Object.keys(FROZEN_SHA256).length, 28)
})
