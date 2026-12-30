/**
 * 教材知识体系与映射专项测试（只读，不写 dist）。
 *
 * 用法：node --test scripts/textbook.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

let server
let T
let R

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  T = await server.ssrLoadModule('/src/textbook/index.ts')
  R = await server.ssrLoadModule('/src/registry/index.ts')
})

after(async () => {
  await server?.close()
})

describe('教材目录注册', () => {
  it('校验通过且六册与规范 §3 一致', () => {
    assert.deepEqual(T.validateTextbookData(T.TEXTBOOK_DATA).errors, [])
    assert.deepEqual(
      T.getVolumes().map((v) => [v.id, v.title]),
      [
        ['b1', '必修第一册'],
        ['b2', '必修第二册'],
        ['b3', '必修第三册'],
        ['s1', '选择性必修第一册'],
        ['s2', '选择性必修第二册'],
        ['s3', '选择性必修第三册'],
      ],
    )
    assert.deepEqual(
      T.getVolumes().map((v) => T.getTopics(v.id).length),
      [23, 17, 19, 14, 11, 12],
    )
    assert.equal(T.getChapters().length, 27)
  })

  it('96 项主题 ID 唯一，核实状态分布与规范附录 A 一致', () => {
    const topics = T.getTopics()
    assert.equal(topics.length, 96)
    assert.equal(new Set(topics.map((t) => t.id)).size, 96)
    const counts = {}
    for (const t of topics) counts[t.verificationLabel] = (counts[t.verificationLabel] ?? 0) + 1
    assert.deepEqual(counts, {
      已核: 36,
      '已核·非独立节': 2,
      '已核·待教参': 1,
      待核: 57,
    })
  })

  it('必修第一册、必修第二册主题 ID 与规范 §3.1–§3.2 完全一致', () => {
    assert.deepEqual(
      T.getTopics('b1').map((t) => t.id),
      [
        'K1-01', 'K1-02', 'K1-03', 'K1-04', 'K1-05', 'K1-06', 'K1-07', 'K1-08', 'K1-09',
        'E1-01', 'E1-02', 'K1-10', 'K1-11', 'K1-12', 'K1-13', 'K1-14', 'E1-03', 'K1-15',
        'K1-16', 'K1-17', 'K1-18', 'K1-19', 'E1-04',
      ],
    )
    assert.deepEqual(
      T.getTopics('b2').map((t) => t.id),
      [
        'K2-01', 'K2-02', 'K2-03', 'K2-04', 'E2-01', 'K2-05', 'K2-06', 'K2-07', 'K2-08',
        'K2-09', 'K2-10', 'K2-11', 'K2-12', 'K2-13', 'K2-14', 'K2-15', 'E2-02',
      ],
    )
  })

  it('保留非独立节、待核、待教参及 5.3/5.4 区分', () => {
    const e102 = T.getTopic('E1-02')
    assert.equal(e102.verification, 'unverified')
    assert.equal(e102.position, '待核（2019 版无独立节；旧版 2.6）')
    assert.equal(T.getTopicSupport('E1-02').status, 'unverified')
    assert.equal(T.getTopic('K1-08').verificationLabel, '已核·非独立节')
    assert.equal(T.getTopic('K1-09').verificationLabel, '已核·非独立节')
    assert.equal(T.getTopic('K2-04').verificationLabel, '已核·待教参')
    assert.equal(T.getTopic('E2-01').position, '5.3')
    assert.equal(T.getTopic('K2-03').position, '5.4（主）')
    assert.equal(T.getTopic('E2-01').kind, 'experiment')
  })
})

describe('现有六个正式模型的多对多映射', () => {
  const six = [
    'uniform-acceleration',
    'piecewise-acceleration',
    'dual-car-chase',
    'vertical-motion',
    'motion-composition',
    'projectile-motion',
  ]

  it('六个模型全部映射且路由来自平台注册中心', () => {
    for (const id of six) {
      const topics = T.getTopicsForModule(id)
      assert.ok(topics.length > 0, `${id} 未映射到教材主题`)
      const module = R.getModule('kinematics', id)
      assert.equal(module.status, 'available')
      for (const topicId of topics) {
        const entry = T.getTopicModules(topicId).find((x) => x.module.id === id)
        assert.equal(entry.path, R.expectedModulePath('kinematics', id))
      }
    }
  })

  it('支持一主题多模型与一模型多主题', () => {
    assert.deepEqual(
      T.getTopicModules('K1-06').map((x) => x.module.id),
      ['uniform-acceleration', 'piecewise-acceleration', 'dual-car-chase'],
    )
    assert.ok(T.getTopicsForModule('uniform-acceleration').length >= 5)
  })

  it('教学支持状态统计与覆盖审查报告 V1.0 一致', () => {
    const c = T.getSupportCounts()
    assert.deepEqual(c, { supported: 9, partial: 4, planned: 82, unverified: 1 })
    const firstTwo = T.getTopics('b1').concat(T.getTopics('b2'))
    const byStatus = {}
    for (const t of firstTwo) {
      const s = T.getTopicSupport(t.id).status
      byStatus[s] = (byStatus[s] ?? 0) + 1
    }
    assert.deepEqual(byStatus, { supported: 9, partial: 4, planned: 26, unverified: 1 })
  })

  it('部分覆盖主题保留覆盖说明，未覆盖与待核实主题不提供模型入口', () => {
    for (const id of ['K1-03', 'K1-18', 'K2-01', 'K2-04']) {
      assert.equal(T.getTopicSupport(id).status, 'partial')
      assert.ok(T.getTopicModules(id).length > 0)
      assert.ok(T.getTopicModules(id).some((x) => x.link.note), `${id} 缺部分覆盖说明`)
    }
    for (const id of ['E1-02', 'E2-01', 'K1-10', 'K2-05', 'S2-02', 'S2-03']) {
      assert.deepEqual(T.getTopicModules(id), [])
    }
  })
})

describe('学生端入口接入', () => {
  it('主页只负责学科选择，教材入口不置于学科并列层', () => {
    const home = readFileSync('src/pages/HomePage.tsx', 'utf8')
    assert.ok(home.includes('getDisciplines()'))
    assert.ok(home.includes('to={`/${discipline.id}`}'))
    assert.ok(home.includes('选择学科'))
    assert.equal(home.includes('按教材学习'), false)
    assert.equal(home.includes('TEXTBOOK_ENTRY_PATH'), false)
  })

  it('顶层保留路径接入教材页且不改变现有两级路由', () => {
    const top = readFileSync('src/pages/TopLevelPage.tsx', 'utf8')
    const app = readFileSync('src/app/PlatformApp.tsx', 'utf8')
    assert.ok(top.includes('TEXTBOOK_ENTRY_ID') && top.includes('<TextbookPage />'))
    assert.ok(app.includes('<Route path="/:first" element={<TopLevelPage />} />'))
    assert.ok(app.includes('<Route path="/:categoryId/:moduleId" element={<ModulePage />} />'))
    assert.equal(T.TEXTBOOK_ENTRY_PATH, '/textbooks')
    assert.equal(R.resolveTopLevel('textbooks'), null, '教材入口不占用学科/分类顶层命名空间')
  })
})

describe('八个现有模块全部纳入教材映射', () => {
  it('available 与 testing 模块集合与平台注册完全一致，且不计 testing 为正式入口', () => {
    const mapped = T.getMappedModuleIds()
    const registry = R.getModules()
    assert.deepEqual(
      [...mapped.available].sort(),
      registry.filter((m) => m.status === 'available').map((m) => m.id).sort(),
    )
    assert.deepEqual(
      [...mapped.testing].sort(),
      registry.filter((m) => m.status === 'testing').map((m) => m.id).sort(),
    )
    assert.equal(mapped.available.length, 6)
    assert.equal(mapped.testing.length, 2)
    assert.equal(registry.length, 8)
  })

  it('四个既有指定映射准确区分支持级别与实验专题', () => {
    const proj = T.getTopicsForModule('projectile-motion')
    for (const id of ['K2-02', 'K2-03', 'K2-04']) assert.ok(proj.includes(id), `缺 ${id}`)
    assert.equal(T.getTopicResources('K2-03').find((r) => r.module.id === 'projectile-motion').link.level, 'full')
    assert.equal(T.getTopicResources('K2-04').find((r) => r.module.id === 'projectile-motion').link.level, 'partial')

    const e101 = T.getTopicResources('E1-01').find((r) => r.module.id === 'ticker-timer')
    assert.equal(e101.link.kind, 'experiment')
    assert.equal(e101.link.mode, 'S1')
    assert.equal(e101.link.level, 'full')
    assert.equal(e101.isTesting, true)
    assert.equal(T.getTopicModules('E1-01').length, 0, 'testing 不计入正式可用入口')

    const e104 = T.getTopicResources('E1-04').find((r) => r.module.id === 'ticker-timer')
    assert.equal(e104.link.kind, 'experiment')
    assert.equal(e104.link.mode, 'S2')
    assert.equal(e104.link.level, 'partial')
    assert.equal(T.getTopicModules('E1-04').length, 0)

    const s202 = T.getTopicResources('S2-02').find((r) => r.module.id === 'charged-particle-3d')
    assert.equal(s202.link.kind, 'simulation')
    assert.equal(s202.link.level, 'partial')
    assert.equal(s202.isTesting, true)

    const s203 = T.getTopicResources('S2-03').find((r) => r.module.id === 'charged-particle-3d')
    assert.equal(s203.link.level, 'minimal')
    assert.equal(s203.link.note.includes('测试中'), true)
    assert.equal(T.getTopicModules('S2-03').length, 0)
  })

  it('testing 主题的教学支持状态仍为规划中，不计入正式覆盖统计', () => {
    for (const id of ['E1-01', 'E1-04', 'S2-02', 'S2-03']) {
      assert.equal(T.getTopicSupport(id).status, 'planned', `${id} 不应标为已有正式模型`)
    }
    assert.deepEqual(T.getSupportCounts(), { supported: 9, partial: 4, planned: 82, unverified: 1 })
  })

  it('无重复映射、主题不注册为平台模块、testing 映射必带说明', () => {
    const keys = new Set()
    const registered = new Set([
      ...R.getDisciplines().map((x) => x.id),
      ...R.getCategories().map((x) => x.id),
      ...R.getModules().map((x) => x.id),
    ])
    for (const link of T.TEXTBOOK_DATA.links) {
      const key = `${link.topicId}->${link.moduleId}`
      assert.equal(keys.has(key), false, `重复映射：${key}`)
      keys.add(key)
      assert.equal(registered.has(link.topicId), false, `教材主题被注册为平台模块：${link.topicId}`)
      const module = R.getModules().find((m) => m.id === link.moduleId)
      assert.ok(module, `映射模块不存在：${link.moduleId}`)
      if (module.status === 'testing') assert.ok(link.note && link.note.includes('测试中'))
    }
  })

  it('学生端页面以两级教材模型卡片区分正式可用与测试中状态（V1.1）', () => {
    const page = readFileSync('src/pages/TextbookPage.tsx', 'utf8')
    assert.ok(page.includes('getVolumeResources'))
    assert.ok(page.includes('ModelCard'))
    assert.ok(page.includes('正式可用') && page.includes('测试中'))
    assert.ok(page.includes('state={{ from: \'textbook\', volumeId }}'))
    assert.equal(page.includes('getChapters('), false, 'V1.1 教材页不再展示章节目录')
    assert.equal(page.includes('getTopics('), false, 'V1.1 教材页不再展示知识主题列表')
  })
})

describe('V1.1 教材主次入口、两级教材模型集合与安全返回上下文', () => {
  it('物理学科页以六册教材为主体、知识领域为次级入口', () => {
    const discipline = readFileSync('src/pages/DisciplinePage.tsx', 'utf8')
    assert.ok(discipline.includes('TEXTBOOK_DISCIPLINE_ID'))
    assert.ok(discipline.indexOf('按教材学习') < discipline.indexOf('按知识领域学习'))
    assert.ok(discipline.includes('pl-primary-tag') && discipline.includes('主要入口'))
    assert.ok(discipline.includes('pl-domain-secondary'))
    assert.ok(discipline.includes('getVolumes()') && discipline.includes('getVolumeResources(v.id)'))
    assert.ok(discipline.includes('to={`${TEXTBOOK_ENTRY_PATH}?volume=${v.id}`}'))
  })

  it('每册模型集合按现有映射去重汇总，且不虚构待核册次内容', () => {
    assert.deepEqual(
      T.getVolumeResources('b1').map((r) => [r.module.id, r.isTesting, r.kind]),
      [
        ['uniform-acceleration', false, 'simulation'],
        ['piecewise-acceleration', false, 'simulation'],
        ['dual-car-chase', false, 'simulation'],
        ['vertical-motion', false, 'simulation'],
        ['ticker-timer', true, 'experiment'],
      ],
    )
    assert.deepEqual(
      T.getVolumeResources('b2').map((r) => r.module.id),
      ['motion-composition', 'projectile-motion'],
    )
    assert.deepEqual(T.getVolumeResources('b3'), [])
    assert.deepEqual(T.getVolumeResources('s1'), [])
    assert.deepEqual(
      T.getVolumeResources('s2').map((r) => [r.module.id, r.isTesting, r.level]),
      [['charged-particle-3d', true, 'partial']],
    )
    assert.deepEqual(T.getVolumeResources('s3'), [])
    for (const v of T.getVolumes()) {
      const ids = T.getVolumeResources(v.id).map((r) => r.module.id)
      assert.equal(new Set(ids).size, ids.length, `${v.id} 内有重复模型`)
    }
  })

  it('教材返回上下文只接受站内合法卷号，拒绝任意外部 URL', () => {
    assert.deepEqual(
      T.parseTextbookReturn({ from: 'textbook', volumeId: 'b1' }),
      { to: '/textbooks?volume=b1', label: '必修第一册' },
    )
    assert.deepEqual(
      T.parseTextbookReturn({ from: 'textbook', volumeId: 'b2', returnTo: 'https://evil.example' }),
      { to: '/textbooks?volume=b2', label: '必修第二册' },
    )
    assert.equal(T.parseTextbookReturn(null), null)
    assert.equal(T.parseTextbookReturn({ from: 'domain' }), null)
    assert.equal(T.parseTextbookReturn({ from: 'textbook', volumeId: 'evil' }), null)
  })

  it('模块页按来源显示教材返回上下文，不改动原有面包屑与路由', () => {
    const mod = readFileSync('src/pages/ModulePage.tsx', 'utf8')
    assert.ok(mod.includes('parseTextbookReturn(location.state)'))
    assert.ok(mod.includes('pl-back-context'))
    assert.ok(mod.includes('← 返回'))
    const breadcrumbs = readFileSync('src/core/components/Breadcrumbs.tsx', 'utf8')
    assert.ok(breadcrumbs.includes('resolveTopLevel'))
  })
})

describe('V1.2 物理学科内部教材导航层级', () => {
  it('首页仅呈现学科选择，不与物理、化学、生物并列教材入口', () => {
    const home = readFileSync('src/pages/HomePage.tsx', 'utf8')
    assert.ok(home.includes('<h1 className="pl-title">选择学科</h1>'))
    assert.equal(home.includes('按教材学习'), false)
    assert.equal(home.includes('按知识领域学习'), false)
    assert.equal(home.includes('pl-home-volume'), false)
  })

  it('物理学科内部同时保留教材主入口与知识领域次入口，且权重不同', () => {
    const discipline = readFileSync('src/pages/DisciplinePage.tsx', 'utf8')
    assert.ok(discipline.includes("discipline.id === TEXTBOOK_DISCIPLINE_ID"))
    assert.ok(discipline.includes('主要入口') && discipline.includes('辅助查找'))
    assert.ok(discipline.includes('pl-home-volumes') && discipline.includes('pl-domain-secondary'))
    assert.ok(discipline.includes('getCategories(discipline.id)'))
    assert.ok(discipline.includes('to={`/${category.id}`}'))
    assert.equal(T.TEXTBOOK_DISCIPLINE_ID, 'physics')
  })

  it('教材页返回指向物理学科页且仍不展示章节与知识主题目录', () => {
    const page = readFileSync('src/pages/TextbookPage.tsx', 'utf8')
    assert.ok(page.includes('← 返回物理学科'))
    assert.ok(page.includes('const disciplinePath = `/${TEXTBOOK_DISCIPLINE_ID}`'))
    assert.equal(page.includes('getChapters('), false)
    assert.equal(page.includes('getTopics('), false)
  })
})
