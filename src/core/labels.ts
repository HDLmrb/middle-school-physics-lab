import type { ModuleType, RegistryStatus } from '../registry'

/** 平台正式名称 */
export const PLATFORM_TITLE = '中学科学互动实验室'
export const PLATFORM_ENGLISH = 'Interactive Science Lab'

/** 状态文案 */
export const STATUS_LABELS: Record<RegistryStatus, string> = {
  available: '已开放',
  developing: '建设中',
  testing: '测试中',
  planned: '即将开放',
}

/** 模块类型文案 */
export const MODULE_TYPE_LABELS: Record<ModuleType, string> = {
  simulation: '仿真实验',
  experiment: '实验探究',
  demo: '演示',
}
