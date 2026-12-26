import { CATEGORIES } from './categories'
import { DISCIPLINES } from './disciplines'
import { MODULES } from './modules'
import { assertRegistryValid, expectedModulePath, validateRegistry } from './validate'
import type {
  CategoryMeta,
  DisciplineMeta,
  ModuleMeta,
  ModuleType,
  RegistryData,
  RegistryStatus,
  ValidationResult,
} from './types'

/**
 * 平台注册中心：学科 → 分类 → 模块。
 *
 * 页面与路由只允许通过本文件暴露的查询函数读取注册数据，
 * 不得在页面组件中硬编码学科、分类或模块。
 */

/** 注册数据（唯一数据源） */
export const REGISTRY: RegistryData = {
  disciplines: DISCIPLINES,
  categories: CATEGORIES,
  modules: MODULES,
}

/** 启动期校验：存在悬空引用、命名冲突或状态不一致时直接失败 */
assertRegistryValid(REGISTRY)

const byOrder = <T extends { order: number }>(a: T, b: T): number => a.order - b.order

/** 全部学科，按 order 排序 */
export function getDisciplines(): DisciplineMeta[] {
  return [...REGISTRY.disciplines].sort(byOrder)
}

export function getDiscipline(id: string): DisciplineMeta | undefined {
  return REGISTRY.disciplines.find((d) => d.id === id)
}

/** 全部分类，或某一学科下的分类，按 order 排序 */
export function getCategories(disciplineId?: string): CategoryMeta[] {
  const list = disciplineId
    ? REGISTRY.categories.filter((c) => c.disciplineId === disciplineId)
    : REGISTRY.categories
  return [...list].sort(byOrder)
}

export function getCategory(id: string): CategoryMeta | undefined {
  return REGISTRY.categories.find((c) => c.id === id)
}

/** 全部模块，或某一分类下的模块 */
export function getModules(categoryId?: string): ModuleMeta[] {
  const list = categoryId
    ? REGISTRY.modules.filter((m) => m.categoryId === categoryId)
    : REGISTRY.modules
  return [...list]
}

export function getModule(categoryId: string, moduleId: string): ModuleMeta | undefined {
  return REGISTRY.modules.find((m) => m.categoryId === categoryId && m.id === moduleId)
}

/** 模块访问路径：由归属推导，保证与注册数据一致 */
export function getModulePath(module: ModuleMeta): string {
  return expectedModulePath(module.categoryId, module.id)
}

/** 分类所属学科 */
export function getDisciplineOfCategory(categoryId: string): DisciplineMeta | undefined {
  const category = getCategory(categoryId)
  return category ? getDiscipline(category.disciplineId) : undefined
}

/** 模块所属学科（经由分类） */
export function getDisciplineOfModule(
  categoryId: string,
  moduleId: string,
): DisciplineMeta | undefined {
  const module = getModule(categoryId, moduleId)
  return module ? getDisciplineOfCategory(module.categoryId) : undefined
}

/** 顶层路径解析结果：学科页或分类页 */
export type TopLevelEntry =
  | { kind: 'discipline'; discipline: DisciplineMeta }
  | { kind: 'category'; category: CategoryMeta }

/**
 * 解析 `/:id` 顶层路径。
 * 学科与分类共享顶层命名空间（校验保证二者 id 互斥），因此可无歧义解析。
 */
export function resolveTopLevel(id: string): TopLevelEntry | null {
  const discipline = getDiscipline(id)
  if (discipline) return { kind: 'discipline', discipline }
  const category = getCategory(id)
  if (category) return { kind: 'category', category }
  return null
}

export { assertRegistryValid, expectedModulePath, validateRegistry }
export type {
  CategoryMeta,
  DisciplineMeta,
  ModuleMeta,
  ModuleType,
  RegistryData,
  RegistryStatus,
  ValidationResult,
}
