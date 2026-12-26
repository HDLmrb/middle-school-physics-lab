import type { ComponentType } from 'react'

/**
 * 三层注册体系的统一状态。
 * planned 规划中 / developing 建设中 / testing 测试中 / available 已开放
 */
export type RegistryStatus = 'planned' | 'developing' | 'testing' | 'available'

/** 模块类型：仿真 / 实验探究 / 演示 */
export type ModuleType = 'simulation' | 'experiment' | 'demo'

/** 学科（Discipline）：平台第一层，例如物理、化学、生物 */
export interface DisciplineMeta {
  id: string
  title: string
  englishTitle: string
  description: string
  status: RegistryStatus
  order: number
}

/** 分类（Category）：平台第二层，必须通过 disciplineId 归属到某一学科 */
export interface CategoryMeta {
  id: string
  disciplineId: string
  title: string
  description: string
  status: RegistryStatus
  order: number
}

/** 模块（Module）：平台第三层，必须通过 categoryId 归属到某一分类 */
export interface ModuleMeta {
  id: string
  categoryId: string
  title: string
  description: string
  type: ModuleType
  status: RegistryStatus
  version: string
  /**
   * 可选的显式访问路径。仅用于防止路径与归属不一致：
   * 若提供，必须等于 `/{categoryId}/{id}`，否则校验失败。
   * 不提供时由注册中心按归属推导。
   */
  path?: string
  cover?: string
  /**
   * 模块页面入口（懒加载）。
   * status 为 available / testing / developing 时可提供；status 为 planned 时不得提供。
   */
  loader?: () => Promise<{ default: ComponentType }>
}

/** 注册中心完整数据，用于校验与测试 */
export interface RegistryData {
  disciplines: readonly DisciplineMeta[]
  categories: readonly CategoryMeta[]
  modules: readonly ModuleMeta[]
}

/** 校验结果 */
export interface ValidationResult {
  errors: string[]
  warnings: string[]
}
