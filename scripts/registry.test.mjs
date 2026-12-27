/**
 * 注册中心自动化测试（零新增依赖）。
 *
 * 使用 Node 内置测试运行器 + Vite 的 SSR 加载能力执行 TypeScript 源码，
 * 覆盖：三层关联完整性、悬空引用、命名冲突、状态一致性、跨学科错误归属与查询 API。
 *
 * 用法：node --test scripts/registry.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let registry

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  registry = await server.ssrLoadModule('/src/registry/index.ts')
})

after(async () => {
  await server?.close()
})

/** 最小合法注册数据，测试中在其上做单点变异 */
function baseRegistry() {
  return {
    disciplines: [
      {
        id: 'physics',
        title: '物理',
        englishTitle: 'Physics',
        description: '',
        status: 'available',
        order: 1,
      },
    ],
    categories: [
      {
        id: 'kinematics',
        disciplineId: 'physics',
        title: '运动学',
        description: '',
        status: 'available',
        order: 1,
      },
    ],
    modules: [
      {
        id: 'demo',
        categoryId: 'kinematics',
        title: '示例模块',
        description: '',
        type: 'simulation',
        status: 'available',
        version: '1.0.0',
        loader: async () => ({ default: () => null }),
      },
    ],
  }
}

function errorsOf(data) {
  return registry.validateRegistry(data).errors
}

describe('真实注册数据', () => {
  it('校验无错误', () => {
    assert.deepEqual(registry.validateRegistry(registry.REGISTRY).errors, [])
  })

  it('学科注册包含物理与四个规划学科', () => {
    const disciplines = registry.getDisciplines()
    assert.deepEqual(
      disciplines.map((d) => d.id),
      ['physics', 'chemistry', 'biology', 'geography', 'astronomy'],
    )
    assert.equal(disciplines[0].status, 'available')
    for (const d of disciplines.slice(1)) {
      assert.equal(d.status, 'planned', `${d.id} 应为 planned`)
    }
  })

  it('物理学科下有七个分类，且全部归属物理', () => {
    const categories = registry.getCategories('physics')
    assert.deepEqual(
      categories.map((c) => c.id),
      [
        'kinematics',
        'mechanics',
        'electricity',
        'electromagnetism',
        'optics',
        'thermal',
        'inquiry',
      ],
    )
    assert.equal(registry.getCategory('two-dimensional-motion'), undefined, '不再保留独立的二维运动分类')
    for (const c of categories) {
      assert.equal(c.disciplineId, 'physics')
    }
  })

  it('规划学科下没有分类', () => {
    for (const id of ['chemistry', 'biology', 'geography', 'astronomy']) {
      assert.deepEqual(registry.getCategories(id), [])
    }
  })

  it('匀变速直线运动归属运动学，并经由分类归属物理', () => {
    const module = registry.getModule('kinematics', 'uniform-acceleration')
    assert.ok(module)
    assert.equal(module.status, 'available')
    assert.equal(registry.getModulePath(module), '/kinematics/uniform-acceleration')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'uniform-acceleration').id, 'physics')
  })

  it('顶层路径解析区分学科、分类与未知 id', () => {
    assert.equal(registry.resolveTopLevel('physics')?.kind, 'discipline')
    assert.equal(registry.resolveTopLevel('kinematics')?.kind, 'category')
    assert.equal(registry.resolveTopLevel('unknown-id'), null)
  })

  it('分阶段变加速直线运动归属运动学，并经由分类归属物理', () => {
    const module = registry.getModule('kinematics', 'piecewise-acceleration')
    assert.ok(module)
    assert.equal(module.status, 'available')
    assert.equal(registry.getModulePath(module), '/kinematics/piecewise-acceleration')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'piecewise-acceleration').id, 'physics')
  })

  it('双车追及与相遇归属运动学，并经由分类归属物理，状态为正式可用', () => {
    const module = registry.getModule('kinematics', 'dual-car-chase')
    assert.ok(module)
    assert.equal(module.status, 'available')
    assert.equal(module.version, '1.0.0')
    assert.equal(registry.getModulePath(module), '/kinematics/dual-car-chase')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'dual-car-chase').id, 'physics')
  })

  it('竖直运动归属运动学，并经由分类归属物理，状态为正式可用', () => {
    const module = registry.getModule('kinematics', 'vertical-motion')
    assert.ok(module)
    assert.equal(module.status, 'available')
    assert.equal(module.version, '1.0.0')
    assert.equal(registry.getModulePath(module), '/kinematics/vertical-motion')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'vertical-motion').id, 'physics')
  })

  it('小船渡河模型归属运动学分类，并经由分类归属物理', () => {
    const category = registry.getCategory('kinematics')
    assert.ok(category)
    assert.equal(category.status, 'available')
    const module = registry.getModule('kinematics', 'motion-composition')
    assert.ok(module)
    assert.equal(module.title, '小船渡河模型')
    assert.equal(module.type, 'simulation')
    assert.equal(module.status, 'available')
    assert.equal(module.version, '1.0.0')
    assert.equal(typeof module.loader, 'function')
    assert.equal(registry.getModulePath(module), '/kinematics/motion-composition')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'motion-composition').id, 'physics')
    assert.deepEqual(
      registry.getModules('kinematics').map((m) => m.id),
      [
        'uniform-acceleration',
        'piecewise-acceleration',
        'dual-car-chase',
        'vertical-motion',
        'motion-composition',
        'projectile-motion',
      ],
    )
  })

  it('抛体运动模型归属运动学分类，经由分类归属物理，状态为正式可用', () => {
    const module = registry.getModule('kinematics', 'projectile-motion')
    assert.ok(module)
    assert.equal(module.title, '抛体运动模型')
    assert.equal(module.type, 'simulation')
    assert.equal(module.status, 'available')
    assert.equal(module.version, '1.0.0')
    assert.equal(typeof module.loader, 'function')
    assert.equal(registry.getModulePath(module), '/kinematics/projectile-motion')
    assert.equal(registry.getDisciplineOfModule('kinematics', 'projectile-motion').id, 'physics')
  })

  it('模块查询按分类过滤，且不存在的模块返回 undefined', () => {
    assert.equal(registry.getModules('kinematics').length, 6)
    assert.equal(registry.getModules('optics').length, 0)
    assert.equal(registry.getModule('optics', 'uniform-acceleration'), undefined)
    assert.equal(registry.getModule('two-dimensional-motion', 'motion-composition'), undefined)
  })
})

describe('引用完整性校验', () => {
  it('基线数据合法', () => {
    assert.deepEqual(errorsOf(baseRegistry()), [])
  })

  it('分类的 disciplineId 悬空时报错', () => {
    const data = baseRegistry()
    data.categories[0].disciplineId = 'chemistry'
    assert.match(errorsOf(data).join('\n'), /disciplineId 悬空/)
  })

  it('模块的 categoryId 悬空时报错', () => {
    const data = baseRegistry()
    data.modules[0].categoryId = 'optics'
    assert.match(errorsOf(data).join('\n'), /categoryId 悬空/)
  })

  it('学科 id 与分类 id 冲突时报错（顶层命名空间互斥）', () => {
    const data = baseRegistry()
    data.categories[0].id = 'physics'
    assert.match(errorsOf(data).join('\n'), /顶层命名空间冲突/)
  })

  it('学科 id 重复时报错', () => {
    const data = baseRegistry()
    data.disciplines.push({ ...data.disciplines[0] })
    assert.match(errorsOf(data).join('\n'), /学科 id 重复/)
  })

  it('分类 id 重复时报错', () => {
    const data = baseRegistry()
    data.categories.push({ ...data.categories[0] })
    assert.match(errorsOf(data).join('\n'), /分类 id 重复/)
  })

  it('模块路径重复时报错', () => {
    const data = baseRegistry()
    data.modules.push({ ...data.modules[0] })
    assert.match(errorsOf(data).join('\n'), /模块路径重复/)
  })

  it('非法 id 格式报错', () => {
    const data = baseRegistry()
    data.modules[0].id = 'Uniform Acceleration'
    assert.match(errorsOf(data).join('\n'), /id 不合法/)
  })
})

describe('状态与路径一致性校验', () => {
  it('available 模块缺少 loader 时报错', () => {
    const data = baseRegistry()
    delete data.modules[0].loader
    assert.match(errorsOf(data).join('\n'), /状态为 available，但缺少 loader/)
  })

  it('planned 模块提供了 loader 时报错', () => {
    const data = baseRegistry()
    data.modules[0].status = 'planned'
    assert.match(errorsOf(data).join('\n'), /状态为 planned，但提供了 loader/)
  })

  it('显式 path 与归属不一致时报错', () => {
    const data = baseRegistry()
    data.modules[0].path = '/optics/demo'
    assert.match(errorsOf(data).join('\n'), /path 与归属不一致/)
  })

  it('显式 path 与归属一致时通过', () => {
    const data = baseRegistry()
    data.modules[0].path = '/kinematics/demo'
    assert.deepEqual(errorsOf(data), [])
  })

  it('available 分类没有可用模块时报错', () => {
    const data = baseRegistry()
    data.modules[0].status = 'planned'
    delete data.modules[0].loader
    assert.match(errorsOf(data).join('\n'), /状态为 available，但没有 available \/ testing 的模块/)
  })

  it('available 学科没有任何分类时报错', () => {
    const data = baseRegistry()
    data.categories = []
    data.modules = []
    assert.match(errorsOf(data).join('\n'), /状态为 available，但没有任何分类/)
  })
})

describe('跨学科错误归属校验', () => {
  it('未开放学科下的分类不得标为可用', () => {
    const data = baseRegistry()
    data.disciplines[0].status = 'planned'
    assert.match(errorsOf(data).join('\n'), /属于未开放学科/)
  })

  it('未开放学科下的模块不得标为可用', () => {
    const data = baseRegistry()
    data.disciplines[0].status = 'planned'
    data.categories[0].status = 'planned'
    assert.match(errorsOf(data).join('\n'), /属于未开放学科/)
  })

  it('规划学科下登记 planned 分类与模块时通过', () => {
    const data = baseRegistry()
    data.disciplines[0].status = 'planned'
    data.categories[0].status = 'planned'
    data.modules[0].status = 'planned'
    delete data.modules[0].loader
    assert.deepEqual(errorsOf(data), [])
  })
})

describe('校验失败阻断', () => {
  it('assertRegistryValid 对非法数据抛出错误', () => {
    const data = baseRegistry()
    data.modules[0].categoryId = 'optics'
    assert.throws(() => registry.assertRegistryValid(data), /注册中心校验失败/)
  })

  it('assertRegistryValid 对合法数据不抛出', () => {
    assert.doesNotThrow(() => registry.assertRegistryValid(baseRegistry()))
  })
})

/**
 * 新增学科接入示例（保留为可重复执行的接入范例，不进入正式注册表）。
 *
 * 演示：登记一个新学科、一个分类、一个模块后，注册中心如何校验关联关系并推导访问路径。
 * 正式平台的端到端接入（含页面自动展示、懒加载与深链接）已在阶段 4 通过浏览器验证。
 */
describe('新增学科接入示例', () => {
  const withChemistry = () => {
    const data = baseRegistry()
    data.disciplines.push({
      id: 'chemistry',
      title: '化学',
      englishTitle: 'Chemistry',
      description: '示例学科',
      status: 'available',
      order: 2,
    })
    data.categories.push({
      id: 'molecular-structure',
      disciplineId: 'chemistry',
      title: '分子结构',
      description: '示例分类',
      status: 'available',
      order: 1,
    })
    data.modules.push({
      id: 'water-molecule',
      categoryId: 'molecular-structure',
      title: '水分子结构',
      description: '示例模块',
      type: 'simulation',
      status: 'available',
      version: '1.0.0',
      loader: async () => ({ default: () => null }),
    })
    return data
  }

  it('按三层登记后校验通过', () => {
    assert.deepEqual(errorsOf(withChemistry()), [])
  })

  it('模块访问路径按归属自动推导', () => {
    assert.equal(
      registry.expectedModulePath('molecular-structure', 'water-molecule'),
      '/molecular-structure/water-molecule',
    )
  })

  it('新学科接入不影响既有学科数据', () => {
    const data = withChemistry()
    const physics = data.disciplines.find((d) => d.id === 'physics')
    const kinematics = data.categories.find((c) => c.id === 'kinematics')
    assert.equal(physics?.status, 'available')
    assert.equal(kinematics?.disciplineId, 'physics')
    assert.equal(data.modules.filter((m) => m.categoryId === 'kinematics').length, 1)
  })

  it('新学科引用悬空时同样被拦截', () => {
    const data = withChemistry()
    data.modules[data.modules.length - 1].categoryId = 'not-registered'
    assert.match(errorsOf(data).join('\n'), /categoryId 悬空/)
  })
})
