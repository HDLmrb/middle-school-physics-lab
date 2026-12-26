/**
 * 打点计时器虚拟实验模块 —— 阶段 F2a 知识数据结构（只读数据层）
 *
 * 设计依据：《打点计时器模块：阶段 F2 教学内容与知识地图设计方案 V1.1》
 * 原始清单依据：《打点计时器完整虚拟实验模块：阶段 A+B 内容核实与交互原型 V1.0》§一
 * 物理依据：阶段 C 冻结源码 physics.ts / sampling.ts / analysis.ts
 *
 * 本文件只定义类型，不包含任何 UI、测量状态、评分或运行逻辑。
 */

/** 原始六阶段编号（A+B V1.0） */
export type KnowledgeStage = 1 | 2 | 3 | 4 | 5 | 6

/** 八个知识主题（知识分类，与实验阶段为两个独立维度） */
export type KnowledgeTopic = 'EQ' | 'PR' | 'AP' | 'OP' | 'DA' | 'LA' | 'ER' | 'SF'

/** KM-<原阶段两位>-<原行序两位> */
export type KnowledgeNodeId = `KM-${string}-${string}`

/** 五类知识关系；前四类中有向，contrasts 无向单边 */
export type RelationType =
  | 'prerequisite'
  | 'derives'
  | 'applies'
  | 'contrasts'
  | 'procedure'

/** 当前代码实际实现状态，与原始规划纳入决定独立保存 */
export type ImplementationStatus =
  | 'implemented'
  | 'partial'
  | 'unimplemented'
  | 'card'
  | 'not-planned'
  | 'pending-verification'

/** A+B V1.0 原始「纳入 V1.0」决定 */
export type PlannedInclusion = 'included' | 'excluded'

/** A+B V1.0 §一「呈现方式」基元 */
export type PresentationKind =
  | 'interactive'
  | 'animation'
  | 'explanation'
  | 'worked-example'
  | 'checklist'
  | 'planned'

/** A+B V1.0 §「来源索引」中真实存在的资料编号 */
export type SourceRef =
  | 'R1'
  | 'R2'
  | 'R3'
  | 'R4'
  | 'R5'
  | 'R6'
  | 'R7'
  | 'R8'
  | 'R9'
  | 'R10'
  | 'R11'

export interface TopicMeta {
  readonly id: KnowledgeTopic
  readonly label: string
  readonly description: string
}

export interface SourceEntry {
  readonly ref: SourceRef
  readonly title: string
  readonly url: string
  /** 资料性质：教材目录 / 教学资料 / 仪器资料；不含虚构页码、设备说明书或来源编号 */
  readonly kind: '教材目录' | '教学资料' | '仪器资料' | '题解资料'
}

/** 每条知识点的可核查来源与待核实边界 */
export interface KnowledgeSource {
  readonly abSources: readonly SourceRef[]
  /** 当前源码实现证据（相对路径与导出符号） */
  readonly codeEvidence: readonly string[]
  /** 当前自动化测试证据 */
  readonly testEvidence: readonly string[]
  /** 具体设备型号、参数与资料待核实事项；不得自动转换为通用设备结论 */
  readonly pendingVerification: readonly string[]
}

/**
 * 学习前置组：与 KNOWLEDGE_EDGES 中 type 为 prerequisite / derives 的边一一对应。
 * 多源组必须声明 combinator: 'AND'，表示多个前置条件共同成立，不生成虚拟知识点。
 */
export interface PrerequisiteGroup {
  readonly sources: readonly KnowledgeNodeId[]
  readonly combinator?: 'AND'
  readonly edgeId: string
}

export interface KnowledgeNode {
  readonly id: KnowledgeNodeId
  /** A+B V1.0 §一原始行序 1–45，禁止重排 */
  readonly sourceOrder: number
  /** A+B V1.0 §一原始名称，逐字保留 */
  readonly name: string
  readonly originalStage: KnowledgeStage
  /** 知识分类，不等于实验阶段 */
  readonly topic: KnowledgeTopic
  /** V1.1 §5.2 关联实验阶段数字串，如 '156' */
  readonly relatedExperimentStages: string
  /** V1.1 §5.2 地图位置 */
  readonly mapPosition: string
  /** 原始呈现方式基元 */
  readonly originalPresentation: PresentationKind
  /** A+B V1.0 §一呈现方式原文，如 'animation + explanation' */
  readonly originalPresentationDetail: string
  /** A+B V1.0 §一原始教学内容 */
  readonly originalTeachingContent: string
  /** A+B V1.0 §一适用情境 */
  readonly originalApplicableContext: string
  /** 规划纳入决定（独立于实现状态） */
  readonly plannedInclusion: PlannedInclusion
  /** 暂不实现原因与后续计划原文（A+B V1.0 §一） */
  readonly plannedDecisionNote: string
  /** 当前代码实际实现状态 */
  readonly implementationStatus: ImplementationStatus
  /** partial：已实现内容说明 */
  readonly implementedContent?: string
  /** partial：尚缺内容说明 */
  readonly missingContent?: string
  /** 实现状态核查说明（含未实现、卡片、不做的原因） */
  readonly statusNote: string
  /** 学习前置：由边表派生，保证与关系边不矛盾 */
  readonly prerequisites: readonly PrerequisiteGroup[]
  /** 静态概念说明与教学边界 */
  readonly conceptNote: string
  readonly applicabilityConditions?: readonly string[]
  readonly sources: KnowledgeSource
  /** 建议跳转的实验阶段（仅数据，F2a 不实现跳转 UI） */
  readonly suggestedExperimentStage?: KnowledgeStage
}

/**
 * 知识关系边（V1.1 §4.3）。
 * - 单源边 sources.length === 1；
 * - 多源 AND 组 sources.length > 1 且必须声明 combinator: 'AND'，groupId 用于渲染汇合；
 * - contrasts 无向单边，仅允许单源单目标，禁止建立反向重复边；
 * - derives 与 procedure 必须提供证据；procedure 的 dStepRefs 必须对应 D 阶段真实步骤。
 */
export interface KnowledgeEdge {
  readonly id: string
  readonly sources: readonly KnowledgeNodeId[]
  readonly target: KnowledgeNodeId
  readonly type: RelationType
  readonly combinator?: 'AND'
  readonly groupId?: string
  readonly evidence: string
  readonly dStepRefs?: readonly string[]
  readonly label: string
}

/** 静态教学内容主题（阶段五 5.1–5.5、阶段六 6.1–6.4） */
export interface TeachingTopic {
  readonly id: string
  readonly title: string
  readonly summary: string
  readonly detailParagraphs: readonly string[]
  /** 关联适用性条件 ID（见 APPLICABILITY_CONDITIONS） */
  readonly applicabilityConditionIds?: readonly string[]
  readonly relatedKnowledgeIds: readonly KnowledgeNodeId[]
  readonly suggestedJump?: {
    readonly label: string
    readonly targetStage?: KnowledgeStage
    readonly knowledgeIds?: readonly KnowledgeNodeId[]
  }
}

/** 阶段六 6.4 十问证据链（非考试、非评分） */
export interface TenQuestionItem {
  readonly order: number
  readonly question: string
  readonly evidenceChain: readonly string[]
  readonly relatedKnowledgeIds: readonly KnowledgeNodeId[]
}

/** 误差来源 A/B/C 物理因果分组（V1.1 §二） */
export interface ErrorCausalityGroup {
  readonly id: 'A' | 'B' | 'C'
  readonly title: string
  readonly statement: string
  readonly factors: readonly {
    readonly name: string
    readonly effect: string
    readonly boundary: string
  }[]
  readonly forbiddenClaim: string
}

/** 四类教学归因＋概念辨析映射（V1.1 §2.5，保留四类 12 项框架） */
export interface ErrorCategoryEntry {
  readonly category: '仪器' | '系统性' | '操作' | '测量' | '概念辨析'
  readonly count: number
  readonly causalityGroups: readonly ('A' | 'B' | 'C' | '—')[]
  readonly points: readonly string[]
  readonly note: string
}

/** S1/S2 实验目的与装置条件对照（V1.1 §三） */
export interface ExperimentConditionComparison {
  readonly id: 'S1' | 'S2'
  readonly title: string
  readonly purpose: string
  readonly boardAndFriction: string
  readonly hangingMass: string
  readonly implementationBoundary: string
}

/** 带适用条件的物理陈述 */
export interface ApplicabilityCondition {
  readonly id: string
  readonly title: string
  readonly statement: string
  readonly condition: string
  readonly relatedKnowledgeIds: readonly KnowledgeNodeId[]
}

/** 具体设备型号、参数与资料待核实事项 */
export interface PendingVerificationItem {
  readonly id: string
  readonly item: string
  readonly boundary: string
  readonly relatedKnowledgeIds: readonly KnowledgeNodeId[]
}

/** 阶段 F2a 完整静态知识数据集合（只读） */
export interface KnowledgeBundle {
  readonly topics: readonly TopicMeta[]
  readonly nodes: readonly KnowledgeNode[]
  readonly edges: readonly KnowledgeEdge[]
  readonly stageFiveTopics: readonly TeachingTopic[]
  readonly stageSixTopics: readonly TeachingTopic[]
  readonly tenQuestions: readonly TenQuestionItem[]
  readonly errorCausalityGroups: readonly ErrorCausalityGroup[]
  readonly errorCategoryMap: readonly ErrorCategoryEntry[]
  readonly experimentConditions: readonly ExperimentConditionComparison[]
  readonly applicabilityConditions: readonly ApplicabilityCondition[]
  readonly pendingVerification: readonly PendingVerificationItem[]
  readonly sources: readonly SourceEntry[]
}
