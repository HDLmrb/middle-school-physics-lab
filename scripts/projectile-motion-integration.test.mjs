/**
 * 抛体运动模型 —— 阶段 C 正式集成与模块注册专项测试。
 *
 * 覆盖：注册元数据与唯一性、平台主页/学科/分类入口链、正式路由与懒加载、
 * 面包屑返回路径、正式页面文案、阶段 B.1 已验收功能与物理核心冻结保护。
 * 用法：node --test scripts/projectile-motion-integration.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8')
const sha = (p) => createHash('sha256').update(readFileSync(resolve(ROOT, p))).digest('hex')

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

const MODULE_DIR = 'src/modules/kinematics/projectile-motion/'

/** 阶段 A/B/B.1 已验收内容冻结（阶段 C 仅调整正式页面 eyebrow 与注册中心） */
const FROZEN_B1 = {
  [`${MODULE_DIR}physics.ts`]: '0105e3c05adcf09fb900d75755f06f5f091f6f6fd5da367f4bda54e98b972e36',
  [`${MODULE_DIR}controller.ts`]: 'd4a9897b9d5183b5e5c245010331b1e3956873be76b2facfc9be73e3c40d3845',
  [`${MODULE_DIR}App.css`]: 'f16803870802cab327fa63c2d110e507ac24acebd92b06dc447c5e1e22f16567',
  [`${MODULE_DIR}preview.tsx`]: '517c23a44fc5e3b7a75b2415339c8af9d2692054035d53e009da9d626ca9cbf7',
  [`${MODULE_DIR}components/ParamField.tsx`]: '4f1372f649d180aaf482bc55d32aefd0f60163d592cdf741a7f1a7b1c28accdc',
  [`${MODULE_DIR}draw/stage.ts`]: 'a28de52e8ba6d511e59168d9eeb0cd404c24c82adc108c5a45a94866fbc4b60d',
  [`${MODULE_DIR}draw/components.ts`]: '40b3e9224bad77b6929eddd7e25eb1e5521b4f73e94709d92a51fb886b3dbeda',
  [`${MODULE_DIR}draw/chart.ts`]: '4bd3da5926a3319c5a3b179f2ec2f1064db1be3ac5a48b4d4fc7b390464683ab',
  'scripts/projectile-motion.test.mjs': '60c0bfbcabd8d69cfa7b37e4222c75dfc88e1993bb5ff02c6d2b8b680f2feb00',
  'scripts/projectile-motion-ui.test.mjs': 'c30e7a391c76a60d784e72039872e921f6cb1c84eae5b0bf7e32e58ea04bd2fe',
  'scripts/projectile-motion-compare.test.mjs': '5ef70aec885f0f9c87bb1d97676050dc20de0c6bbdcddc13ea5f6537e0916ac0',
}

describe('阶段 C · 正式注册与入口', () => {
  it('注册中心校验通过且抛体运动模型唯一注册', () => {
    assert.deepEqual(R.validateRegistry(R.REGISTRY).errors, [])
    const hits = R.getModules().filter((m) => m.id === 'projectile-motion')
    assert.equal(hits.length, 1, '不得出现重复模块')
    const m = hits[0]
    assert.equal(m.categoryId, 'kinematics')
    assert.equal(m.title, '抛体运动模型')
    assert.equal(m.type, 'simulation')
    assert.equal(m.status, 'available', '用户 iPad 实机验收通过，正式开放')
    assert.equal(m.version, '1.0.0')
    assert.equal(typeof m.loader, 'function')
    assert.equal(R.getModulePath(m), '/kinematics/projectile-motion')
    assert.equal(R.getDisciplineOfModule('kinematics', 'projectile-motion').id, 'physics')
    assert.equal(R.getDisciplineOfModule('kinematics', 'projectile-motion').title, '物理')
    assert.equal(R.getCategory('kinematics').title, '运动学')
    assert.equal(R.getCategory('kinematics').status, 'available')
    assert.equal(R.getDiscipline('physics').status, 'available')
  })

  it('模块简介符合正式文案要求且无开发用语', () => {
    const m = R.getModule('kinematics', 'projectile-motion')
    for (const key of ['水平抛出', '斜向上抛出', '速度分解', '运动轨迹', '抛射角度']) {
      assert.ok(m.description.includes(key), `简介缺少要点：${key}`)
    }
    assert.ok(!/原型|prototype|测试用途|阶段 B|待接入/.test(m.description), '正式简介不得含开发用语')
  })

  it('运动学模块列表包含新增模块，全局无重复路径', () => {
    assert.deepEqual(
      R.getModules('kinematics').map((m) => m.id),
      [
        'uniform-acceleration',
        'piecewise-acceleration',
        'dual-car-chase',
        'vertical-motion',
        'motion-composition',
        'projectile-motion',
      ],
    )
    const keys = R.getModules().map((m) => `${m.categoryId}/${m.id}`)
    assert.equal(new Set(keys).size, keys.length, '模块路径唯一')
    assert.equal(R.getModules().length, 8)
    assert.equal(R.getModule('kinematics', 'projectile-motion'), R.getModules('kinematics')[5])
  })

  it('主页 → 物理 → 运动学 → 抛体运动模型入口链由注册数据驱动', () => {
    const home = read('src/pages/HomePage.tsx')
    const disciplinePage = read('src/pages/DisciplinePage.tsx')
    const categoryPage = read('src/pages/CategoryPage.tsx')
    const entryCard = read('src/core/components/EntryCard.tsx')
    assert.ok(home.includes('getDisciplines()') && home.includes('getCategories(discipline.id)'))
    assert.ok(disciplinePage.includes('getCategories(discipline.id)') && disciplinePage.includes('getModules(category.id)'))
    assert.ok(categoryPage.includes('getModules(category.id)') && categoryPage.includes('getModulePath(module)'))
    assert.ok(entryCard.includes('<Link className="pl-card" to={to}>'), '入口卡片使用平台内部链接')
    assert.equal(R.resolveTopLevel('physics')?.kind, 'discipline')
    assert.equal(R.resolveTopLevel('kinematics')?.kind, 'category')
    assert.equal(R.getCategories('physics').length, 7)
    assert.ok(R.getModules('kinematics').some((m) => m.id === 'projectile-motion'))
  })

  it('正式路由采用平台通用两级动态路由，模块组件按 loader 懒加载', () => {
    const platform = read('src/app/PlatformApp.tsx')
    const modulePage = read('src/pages/ModulePage.tsx')
    assert.equal((platform.match(/<Route\b/g) || []).length, 4, '不新增专用路由')
    assert.ok(platform.includes('<Route path="/:categoryId/:moduleId" element={<ModulePage />} />'))
    assert.ok(!platform.includes('projectile-motion'), '路由不硬编码模块')
    assert.ok(modulePage.includes('getModule(categoryId, moduleId)'))
    assert.ok(modulePage.includes('loader().then((mod) =>'))
    assert.ok(modulePage.includes('return <ModuleHost key={`${module.categoryId}/${module.id}`} loader={module.loader} />'))
    assert.ok(!modulePage.includes('if (module.status !== \'available\')'), '正式路由不按模块状态做专用拦截')
    assert.ok(existsSync(resolve(ROOT, `${MODULE_DIR}App.tsx`)), '正式模块入口组件存在')
    assert.ok(existsSync(resolve(ROOT, `${MODULE_DIR}physics.ts`)), '物理核心存在')
  })

  it('面包屑返回路径由注册数据解析', () => {
    const crumbs = read('src/core/components/Breadcrumbs.tsx')
    assert.ok(crumbs.includes("{ label: '平台', to: '/' }"))
    assert.ok(crumbs.includes('resolveTopLevel') && crumbs.includes('getDisciplineOfCategory'))
    assert.ok(crumbs.includes('getCategory(categoryId)') && crumbs.includes('getModule(categoryId, moduleId)'))
    const category = R.getCategory('kinematics')
    const discipline = R.getDisciplineOfCategory('kinematics')
    assert.equal(discipline.title, '物理')
    assert.equal(category.title, '运动学')
    assert.equal(R.getModule('kinematics', 'projectile-motion').title, '抛体运动模型')
  })

  it('正式页面无 prototype/原型测试等开发用语，独立原型仅作开发验证', () => {
    const jsx = read(`${MODULE_DIR}App.tsx`)
    assert.ok(jsx.includes('中学科学互动实验室 · 运动学 · 抛体运动模型'))
    assert.ok(!/prototype|原型|阶段 B|开发测试用途/.test(jsx), '正式页面不得残留开发用语')
    const html = read('projectile-prototype.html')
    assert.ok(html.includes('preview.tsx'), '独立原型入口保留用于开发验证')
    assert.ok(html.includes('阶段 B 交互原型（开发测试用途）'), '独立原型保持明确标识')
    assert.ok(!read('src/main.tsx').includes('projectile-prototype'), '正式入口不依赖独立原型')
    assert.ok(!read('index.html').includes('projectile-prototype'), '正式页面不依赖独立原型')
  })
})

describe('阶段 C · 阶段 B.1 功能与物理核心保护', () => {
  it('物理核心与 B/B.1 绘制、控制器、样式及专项测试零改动', () => {
    for (const [path, hash] of Object.entries(FROZEN_B1)) {
      assert.equal(sha(path), hash, `${path} 与阶段 B.1 交付一致`)
    }
  })

  it('已验收 B.1 交互与视觉功能在正式组件中完整保留', () => {
    const jsx = read(`${MODULE_DIR}App.tsx`)
    const controller = read(`${MODULE_DIR}controller.ts`)
    const comp = read(`${MODULE_DIR}draw/components.ts`)
    for (const token of [
      'data-pm-mode="horizontal"', 'data-pm-mode="oblique"',
      'data-pm-action="toggle"', 'data-pm-action="step"', 'data-pm-action="reset"',
      'ref={timeSliderRef}', 'SPEED_OPTIONS.map', 'data-pm="stage"',
      'data-pm="comp-x"', 'data-pm="comp-y"', 'data-pm="charts"',
      'data-pm-comp={ui.compare ? \'compare\' : \'single\'}',
      'drawCompareHorizontalComponents', 'drawCompareVerticalComponents',
      'handleApexJump', 'handleRestoreDefaults', 'CHART_TABS.map',
    ]) assert.ok(jsx.includes(token), `正式组件缺少已验收功能：${token}`)
    assert.ok(jsx.includes('ctx.setTransform(1, 0, 0, 1, 0, 0)'), 'WebKit DPR 2 清屏修复保留')
    assert.ok(controller.includes('compareStates') && controller.includes('compareComponentGeometry'))
    assert.ok(comp.includes('export function drawCompareHorizontalComponents'))
    assert.ok(comp.includes('export function drawCompareVerticalComponents'))
  })
})
