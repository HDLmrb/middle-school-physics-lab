import { REGISTRY } from '../registry'
import { CHAPTERS, EDITION, TOPICS, VOLUMES } from './data'
import { DEFAULT_SUPPORT_STATUS, MODEL_LINKS, TOPIC_SUPPORTS } from './mappings'
import type { TextbookData } from './types'

/** 当前教材视图的完整只读数据 */
export const TEXTBOOK_DATA: TextbookData = {
  edition: EDITION,
  volumes: VOLUMES,
  chapters: CHAPTERS,
  topics: TOPICS,
  links: MODEL_LINKS,
  supports: TOPIC_SUPPORTS,
}

const LEVELS = new Set(['full', 'partial', 'minimal'])
const KINDS = new Set(['simulation', 'experiment'])

/**
 * 校验教材目录、映射与现有三层注册的一致性。
 *
 * 覆盖：ID 唯一性、上下级引用完整性、前置引用、8 个模块全部纳入映射、
 * 映射模块真实存在且与状态一致（available 为正式入口，testing 必带说明）、
 * 教学支持状态与正式模型链接一致；不修改任何数据。
 */
export function validateTextbookData(data: TextbookData = TEXTBOOK_DATA): {
  errors: string[]
  warnings: string[]
} {
  const errors: string[] = []
  const warnings: string[] = []

  const volumeIds = new Set<string>()
  for (const v of data.volumes) {
    if (volumeIds.has(v.id)) errors.push(`册次 ID 重复：${v.id}`)
    volumeIds.add(v.id)
    if (v.editionId !== data.edition.id) errors.push(`册次 "${v.id}" 的 editionId 与当前教材版本不一致`)
  }

  const chapterIds = new Set<string>()
  for (const c of data.chapters) {
    if (chapterIds.has(c.id)) errors.push(`章节 ID 重复：${c.id}`)
    chapterIds.add(c.id)
    if (!volumeIds.has(c.volumeId)) errors.push(`章节 "${c.id}" 的 volumeId 悬空：${c.volumeId}`)
  }

  const topicIds = new Set<string>()
  for (const t of data.topics) {
    if (topicIds.has(t.id)) errors.push(`知识主题 ID 重复：${t.id}`)
    topicIds.add(t.id)
    if (!volumeIds.has(t.volumeId)) errors.push(`主题 "${t.id}" 的 volumeId 悬空：${t.volumeId}`)
    if (!chapterIds.has(t.chapterId)) errors.push(`主题 "${t.id}" 的 chapterId 悬空：${t.chapterId}`)
    const chapter = data.chapters.find((c) => c.id === t.chapterId)
    if (chapter && chapter.volumeId !== t.volumeId) {
      errors.push(`主题 "${t.id}" 的章节 "${t.chapterId}" 不属于册次 "${t.volumeId}"`)
    }
  }
  for (const t of data.topics) {
    for (const pre of t.prerequisites) {
      if (!topicIds.has(pre)) errors.push(`主题 "${t.id}" 的前置 "${pre}" 未注册`)
    }
  }

  const moduleById = new Map(REGISTRY.modules.map((m) => [m.id, m]))
  const linkKeys = new Set<string>()
  const linkedTopics = new Set<string>()
  const formalTopics = new Set<string>()
  const mappedModules = new Set<string>()
  for (const link of data.links) {
    const key = `${link.topicId}->${link.moduleId}`
    if (linkKeys.has(key)) errors.push(`映射重复：${key}`)
    linkKeys.add(key)
    if (!topicIds.has(link.topicId)) errors.push(`映射的主题 ID 未注册：${link.topicId}`)
    const module = moduleById.get(link.moduleId)
    if (!module) {
      errors.push(`映射的模块 ID 不存在于平台注册中心：${link.moduleId}`)
      continue
    }
    mappedModules.add(module.id)
    if (!KINDS.has(link.kind)) errors.push(`映射 "${key}" 的 kind 非法：${link.kind}`)
    if (!LEVELS.has(link.level)) errors.push(`映射 "${key}" 的 level 非法：${link.level}`)
    if (module.status === 'testing') {
      if (!link.note) errors.push(`测试中模块映射 "${key}" 必须附带支持级别与测试中说明`)
      if (link.kind === 'experiment' && data.topics.find((t) => t.id === link.topicId)?.kind !== 'experiment') {
        errors.push(`实验专题映射 "${key}" 对应主题不是实验专题`)
      }
    } else if (module.status !== 'available') {
      errors.push(`映射的模块 "${module.id}" 状态异常：${module.status}`)
    } else {
      formalTopics.add(link.topicId)
    }
    linkedTopics.add(link.topicId)
  }

  for (const module of REGISTRY.modules) {
    if (!mappedModules.has(module.id)) errors.push(`现有模块 "${module.id}" 未纳入教材映射`)
  }

  const supportIds = new Set<string>()
  const supportByTopic = new Map<string, string>()
  for (const s of data.supports) {
    if (supportIds.has(s.topicId)) errors.push(`教学支持状态重复：${s.topicId}`)
    supportIds.add(s.topicId)
    if (!topicIds.has(s.topicId)) errors.push(`教学支持状态的主题 ID 未注册：${s.topicId}`)
    supportByTopic.set(s.topicId, s.status)
  }

  for (const t of data.topics) {
    const status = supportByTopic.get(t.id) ?? DEFAULT_SUPPORT_STATUS
    const hasFormal = formalTopics.has(t.id)
    if ((status === 'supported' || status === 'partial') && !hasFormal) {
      errors.push(`主题 "${t.id}" 标记为 ${status}，但没有对应的正式模型映射`)
    }
    if (status === 'unverified' && linkedTopics.has(t.id)) {
      errors.push(`主题 "${t.id}" 教材内容待核，不应建立模型映射`)
    }
    if (status === 'planned' && hasFormal) {
      errors.push(`主题 "${t.id}" 标记为规划中，不应有正式模型映射`)
    }
  }

  if (data.volumes.length !== 6) warnings.push(`教材册次数量为 ${data.volumes.length}，规范为 6`)
  return { errors, warnings }
}

/** 校验失败时阻断启动 */
export function assertTextbookValid(data?: TextbookData): void {
  const { errors } = validateTextbookData(data)
  if (errors.length > 0) {
    throw new Error(`教材知识体系校验失败：\n- ${errors.join('\n- ')}`)
  }
}
