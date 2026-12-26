import type { CategoryMeta, DisciplineMeta, RegistryData, ValidationResult } from './types'

/** id 命名约定：小写字母与数字，用连字符分隔，例如 uniform-acceleration */
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** 模块访问路径的唯一合法形式 */
export function expectedModulePath(categoryId: string, moduleId: string): string {
  return `/${categoryId}/${moduleId}`
}

function checkId(kind: string, id: string, errors: string[]): void {
  if (!ID_PATTERN.test(id)) {
    errors.push(`${kind} id 不合法（只允许小写字母、数字与连字符）："${id}"`)
  }
}

function findDiscipline(data: RegistryData, id: string): DisciplineMeta | undefined {
  return data.disciplines.find((d) => d.id === id)
}

function findCategory(data: RegistryData, id: string): CategoryMeta | undefined {
  return data.categories.find((c) => c.id === id)
}

/**
 * 校验三层注册数据的完整关联关系。
 *
 * 覆盖：id 合法性与唯一性、学科与分类的顶层命名空间冲突、
 * 悬空引用（分类的 disciplineId、模块的 categoryId）、
 * 路径与归属不一致、状态与实际内容不一致、跨学科错误归属。
 *
 * 该函数不修改数据，可对任意数据调用（测试用它构造错误数据）。
 */
export function validateRegistry(data: RegistryData): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  const disciplineIds = new Set<string>()
  for (const d of data.disciplines) {
    checkId('学科', d.id, errors)
    if (disciplineIds.has(d.id)) errors.push(`学科 id 重复：${d.id}`)
    disciplineIds.add(d.id)
  }

  const categoryIds = new Set<string>()
  for (const c of data.categories) {
    checkId('分类', c.id, errors)
    if (categoryIds.has(c.id)) errors.push(`分类 id 重复：${c.id}`)
    categoryIds.add(c.id)

    if (!disciplineIds.has(c.disciplineId)) {
      errors.push(`分类 "${c.id}" 的 disciplineId 悬空：学科 "${c.disciplineId}" 未注册`)
    }
    // 学科页与分类页共用 `/:id` 顶层路径，命名空间必须互斥
    if (disciplineIds.has(c.id)) {
      errors.push(`顶层命名空间冲突：分类 id "${c.id}" 与学科 id 相同，会导致路由歧义`)
    }
  }

  const moduleKeys = new Set<string>()
  for (const m of data.modules) {
    const key = `${m.categoryId}/${m.id}`
    checkId('模块', m.id, errors)
    if (moduleKeys.has(key)) errors.push(`模块路径重复：${key}`)
    moduleKeys.add(key)

    const category = findCategory(data, m.categoryId)
    if (!category) {
      errors.push(`模块 "${key}" 的 categoryId 悬空：分类 "${m.categoryId}" 未注册`)
    }

    const expected = expectedModulePath(m.categoryId, m.id)
    if (m.path !== undefined && m.path !== expected) {
      errors.push(`模块 "${key}" 的 path 与归属不一致：${m.path} ≠ ${expected}`)
    }

    if (m.status === 'available' && !m.loader) {
      errors.push(`模块 "${key}" 状态为 available，但缺少 loader`)
    }
    if (m.status === 'planned' && m.loader) {
      errors.push(`模块 "${key}" 状态为 planned，但提供了 loader`)
    }

    // 跨学科错误归属：模块所属学科尚未开放时，模块不得标为可用
    const discipline = category ? findDiscipline(data, category.disciplineId) : undefined
    if (discipline && discipline.status === 'planned' && m.status !== 'planned') {
      errors.push(
        `模块 "${key}" 属于未开放学科 "${discipline.id}"，状态不能为 ${m.status}（应为 planned）`,
      )
    }
  }

  for (const c of data.categories) {
    const discipline = findDiscipline(data, c.disciplineId)
    if (discipline && discipline.status === 'planned' && c.status !== 'planned') {
      errors.push(
        `分类 "${c.id}" 属于未开放学科 "${discipline.id}"，状态不能为 ${c.status}（应为 planned）`,
      )
    }
    if (c.status === 'available') {
      const hasOpenModule = data.modules.some(
        (m) => m.categoryId === c.id && (m.status === 'available' || m.status === 'testing'),
      )
      if (!hasOpenModule) {
        errors.push(`分类 "${c.id}" 状态为 available，但没有 available / testing 的模块`)
      }
    }
  }

  for (const d of data.disciplines) {
    if (d.status === 'available' && !data.categories.some((c) => c.disciplineId === d.id)) {
      errors.push(`学科 "${d.id}" 状态为 available，但没有任何分类`)
    }
  }

  return { errors, warnings }
}

/** 校验失败时抛出错误，用于启动期与构建期阻断 */
export function assertRegistryValid(data: RegistryData): void {
  const { errors } = validateRegistry(data)
  if (errors.length > 0) {
    throw new Error(`注册中心校验失败：\n- ${errors.join('\n- ')}`)
  }
}
