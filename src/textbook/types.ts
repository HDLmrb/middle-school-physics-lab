/**
 * 教材知识体系与映射的数据类型。
 *
 * 与 src/registry 的三层注册（学科→分类→模块）完全分离：
 * 教材目录是课程视图的只读元数据，模型状态仍由 src/registry 管理。
 */
import type { ModuleMeta } from '../registry'

/** 教材内容核实状态，与模型开发状态无关 */
export type TextbookVerification =
  | 'verified' // 已核：官方电子课本目录依据
  | 'verified-non-section' // 已核·非独立节：习题/拓展
  | 'verified-pending-guide' // 已核·待教参：节次已核，课程要求须教师用书核定
  | 'unverified' // 待核：仅公开目录/二手资料，未核实教材原文

/** 知识主题类别 */
export type TextbookTopicKind = 'knowledge' | 'experiment'

/** 主题在当前平台的教学支持状态（来自覆盖审查报告，不等于教材核实状态） */
export type TopicSupportStatus =
  | 'supported' // 已覆盖：现有正式模型较好支持主要教学要求
  | 'partial' // 部分覆盖：有相关功能，但缺少重要教学内容
  | 'planned' // 未覆盖：保留教材位置，暂无对应正式模型
  | 'unverified' // 待核实：教材节号或要求尚未核定

/** 教材版本 */
export interface TextbookEdition {
  id: string
  title: string
  shortTitle: string
  description: string
}

/** 册次 */
export interface TextbookVolume {
  id: string
  editionId: string
  title: string
  shortTitle: string
  order: number
  verification: TextbookVerification
}

/** 章节（按规范节次位置归章，不臆造章名） */
export interface TextbookChapter {
  id: string
  volumeId: string
  number: number
  title: string
  sectionRange: string
  order: number
  note?: string
}

/** 知识主题：字段逐列对应规范 §3 表格 */
export interface TextbookTopic {
  id: string
  volumeId: string
  chapterId: string
  position: string
  title: string
  kind: TextbookTopicKind
  prerequisites: string[]
  representation: string
  /** 规范 §3「现有映射」原文，仅供说明；学生端入口只使用 MODEL_LINKS 中的正式模型 */
  legacyMapping: string
  verification: TextbookVerification
  verificationLabel: string
}

/** 教材主题关联资源的组织方式：互动模型与实验专题分开呈现 */
export type ResourceKind = 'simulation' | 'experiment'

/** 教学支持级别：完整支持 / 部分支持 / 最小验证级 */
export type SupportLevel = 'full' | 'partial' | 'minimal'

/** 主题 → 现有平台模块的多对多映射条目（含 available 与 testing） */
export interface TopicModelLink {
  topicId: string
  /** 必须是 src/registry 中真实存在的模块 ID */
  moduleId: string
  role: 'primary' | 'supporting'
  /** 互动模型或实验专题 */
  kind: ResourceKind
  /** 支持级别；testing 模块不得标记为完整教学支持 */
  level: SupportLevel
  /** 对应探究模式或实验阶段（如 S1、S2） */
  mode?: string
  /** 覆盖说明：部分覆盖、最小验证级与测试中状态须如实标注 */
  note?: string
}

/** 主题关联资源的查询结果（路径由平台注册中心推导） */
export interface TopicResource {
  module: ModuleMeta
  path: string
  link: TopicModelLink
  isTesting: boolean
}

/** 主题的教学支持状态登记 */
export interface TopicSupport {
  topicId: string
  status: TopicSupportStatus
  note?: string
}

/** 以册次为单位汇总的去重模型资源（V1.1 两级教材导航） */
export interface VolumeResource {
  module: ModuleMeta
  path: string
  isTesting: boolean
  kind: ResourceKind
  level: SupportLevel
  mode?: string
  note?: string
  topicIds: string[]
}

/** 教材知识体系完整只读数据 */
export interface TextbookData {
  edition: TextbookEdition
  volumes: readonly TextbookVolume[]
  chapters: readonly TextbookChapter[]
  topics: readonly TextbookTopic[]
  links: readonly TopicModelLink[]
  supports: readonly TopicSupport[]
}
