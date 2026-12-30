import { getModulePath, REGISTRY } from '../registry'
import { CHAPTERS, EDITION, TOPICS, VOLUMES } from './data'
import { DEFAULT_SUPPORT_STATUS, MODEL_LINKS, TOPIC_SUPPORTS } from './mappings'
import { assertTextbookValid, TEXTBOOK_DATA, validateTextbookData } from './validate'
import type {
  SupportLevel,
  TopicResource,
  VolumeResource,
  TopicSupport,
  TopicSupportStatus,
  TextbookChapter,
  TextbookEdition,
  TextbookTopic,
  TextbookVolume,
} from './types'

/**
 * 教材知识体系访问入口（只读元数据，与 src/registry 三层注册分离）。
 * 教材入口使用单段保留路径，不改变现有 /:first 与 /:categoryId/:moduleId 路由层级。
 */
/** 教材目录归属的学科；教材是该学科内部的内容组织方式，不是独立学科 */
export const TEXTBOOK_DISCIPLINE_ID = 'physics'
export const TEXTBOOK_ENTRY_ID = 'textbooks'
export const TEXTBOOK_ENTRY_PATH = `/${TEXTBOOK_ENTRY_ID}`

assertTextbookValid()

const byOrder = <T extends { order: number }>(a: T, b: T): number => a.order - b.order

export function getEdition(): TextbookEdition {
  return EDITION
}

export function getVolumes(): TextbookVolume[] {
  return [...VOLUMES].sort(byOrder)
}

export function getVolume(id: string): TextbookVolume | undefined {
  return VOLUMES.find((v) => v.id === id)
}

export function getChapters(volumeId?: string): TextbookChapter[] {
  const list = volumeId ? CHAPTERS.filter((c) => c.volumeId === volumeId) : CHAPTERS
  return [...list].sort(byOrder)
}

export function getChapter(id: string): TextbookChapter | undefined {
  return CHAPTERS.find((c) => c.id === id)
}

export function getTopics(volumeId?: string, chapterId?: string): TextbookTopic[] {
  return TOPICS.filter(
    (t) =>
      (volumeId === undefined || t.volumeId === volumeId) &&
      (chapterId === undefined || t.chapterId === chapterId),
  )
}

export function getTopic(id: string): TextbookTopic | undefined {
  return TOPICS.find((t) => t.id === id)
}

export function getTopicSupport(topicId: string): TopicSupport {
  return (
    TOPIC_SUPPORTS.find((s) => s.topicId === topicId) ?? {
      topicId,
      status: DEFAULT_SUPPORT_STATUS,
      note: '该册教材目录尚待核实，当前无对应正式模型',
    }
  )
}

/** 主题关联的正式模型入口（仅 available，路径从平台注册中心推导，不拼接） */
export function getTopicModules(topicId: string): TopicResource[] {
  return getTopicResources(topicId).filter((r) => !r.isTesting)
}

/** 主题关联的全部现有资源（正式模型 + 测试中互动模型/实验专题，正式在前） */
export function getTopicResources(topicId: string): TopicResource[] {
  return MODEL_LINKS.filter((link) => link.topicId === topicId).flatMap((link) => {
    const module = REGISTRY.modules.find((m) => m.id === link.moduleId)
    if (!module) return []
    return [{
      module,
      path: getModulePath(module),
      link,
      isTesting: module.status === 'testing',
    }]
  }).sort((a, b) => Number(a.isTesting) - Number(b.isTesting))
}

/** 反向查询：某一现有模块映射到哪些教材主题 */
export function getTopicsForModule(moduleId: string): string[] {
  return MODEL_LINKS.filter((link) => link.moduleId === moduleId).map((link) => link.topicId)
}

/** 教材体系内已纳入映射的模块 ID 集合（区分正式可用与测试中） */
export function getMappedModuleIds(): { available: string[]; testing: string[] } {
  const available = new Set<string>()
  const testing = new Set<string>()
  for (const link of MODEL_LINKS) {
    const module = REGISTRY.modules.find((m) => m.id === link.moduleId)
    if (module?.status === 'available') available.add(module.id)
    if (module?.status === 'testing') testing.add(module.id)
  }
  return { available: [...available], testing: [...testing] }
}

const LEVEL_RANK: Record<SupportLevel, number> = { full: 2, partial: 1, minimal: 0 }

/** 按现有教材映射汇总某一册已有的互动模型与实验专题；同一模块只出现一次 */
export function getVolumeResources(volumeId: string): VolumeResource[] {
  const topicIds = new Set(getTopics(volumeId).map((t) => t.id))
  const byModule = new Map<string, VolumeResource>()
  for (const link of MODEL_LINKS) {
    if (!topicIds.has(link.topicId)) continue
    const module = REGISTRY.modules.find((m) => m.id === link.moduleId)
    if (!module) continue
    const existing = byModule.get(module.id)
    if (!existing) {
      byModule.set(module.id, {
        module,
        path: getModulePath(module),
        isTesting: module.status === 'testing',
        kind: link.kind,
        level: link.level,
        mode: link.mode,
        note: link.note,
        topicIds: [link.topicId],
      })
    } else {
      if (LEVEL_RANK[link.level] > LEVEL_RANK[existing.level]) {
        existing.level = link.level
        existing.mode = link.mode
        existing.note = link.note
      }
      if (!existing.topicIds.includes(link.topicId)) existing.topicIds.push(link.topicId)
    }
  }
  const order = new Map(REGISTRY.modules.map((m, i) => [m.id, i]))
  return [...byModule.values()].sort(
    (a, b) =>
      Number(a.isTesting) - Number(b.isTesting) ||
      (order.get(a.module.id) ?? 999) - (order.get(b.module.id) ?? 999),
  )
}

/**
 * 从模型页导航状态解析安全的教材返回目标。
 * 只接受本平台注册卷号重建的站内路径，不采纳任意外部 URL。
 */
export function parseTextbookReturn(state: unknown): { to: string; label: string } | null {
  if (!state || typeof state !== 'object') return null
  const s = state as Record<string, unknown>
  if (s.from !== 'textbook' || typeof s.volumeId !== 'string') return null
  const volume = getVolume(s.volumeId)
  if (!volume) return null
  return { to: `${TEXTBOOK_ENTRY_PATH}?volume=${volume.id}`, label: volume.title }
}

export function getSupportCounts(): Record<TopicSupportStatus, number> {
  const counts: Record<TopicSupportStatus, number> = {
    supported: 0,
    partial: 0,
    planned: 0,
    unverified: 0,
  }
  for (const t of TOPICS) counts[getTopicSupport(t.id).status] += 1
  return counts
}

export { assertTextbookValid, validateTextbookData, TEXTBOOK_DATA }
export type {
  ResourceKind,
  SupportLevel,
  TextbookChapter,
  TextbookData,
  TextbookEdition,
  TextbookTopic,
  TextbookTopicKind,
  TextbookVerification,
  TextbookVolume,
  TopicModelLink,
  TopicResource,
  VolumeResource,
  TopicSupport,
  TopicSupportStatus,
} from './types'
