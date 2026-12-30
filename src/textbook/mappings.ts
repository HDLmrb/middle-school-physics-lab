/**
 * 教材知识主题 → 现有正式模型的多对多映射。
 *
 * 依据：《平台知识体系与模型组织规范 V1.0》§5，
 * 《中学科学互动实验室现有运动学模型覆盖情况与后续建设建议 V1.0》§2–§4。
 *
 * 约束：
 * - 全部 8 个现有模块纳入映射，路由由 getModulePath 从平台注册中心推导，不拼接；
 * - available 模块为学生端正式可用入口；testing 模块显示「测试中」，不计入正式可用模型统计；
 * - 互动模型与实验专题分开登记（kind），支持级别区分 full / partial / minimal；
 * - 教材核实状态（data.ts）、教学支持状态（TOPIC_SUPPORTS）与模块开发状态（registry）分别登记。
 */
import type { TopicModelLink, TopicSupport, TopicSupportStatus } from './types'

/** 主题 → 现有 8 个模块的多对多映射（一主题可多模型/实验专题，一模型可多主题） */
export const MODEL_LINKS: TopicModelLink[] = [
  // 1. uniform-acceleration（available）
  { topicId: 'K1-02', moduleId: 'uniform-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  {
    topicId: 'K1-03',
    moduleId: 'uniform-acceleration',
    role: 'primary',
    kind: 'simulation',
    level: 'partial',
    note: '部分覆盖：可读瞬时速度并手算平均速度，缺平均速度读数与缩小 Δt 逼近瞬时速度的探究',
  },
  { topicId: 'K1-04', moduleId: 'uniform-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  { topicId: 'K1-05', moduleId: 'uniform-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  { topicId: 'K1-06', moduleId: 'uniform-acceleration', role: 'primary', kind: 'simulation', level: 'full' },

  // 2. piecewise-acceleration（available）
  { topicId: 'K1-04', moduleId: 'piecewise-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  { topicId: 'K1-05', moduleId: 'piecewise-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  { topicId: 'K1-06', moduleId: 'piecewise-acceleration', role: 'primary', kind: 'simulation', level: 'full' },
  {
    topicId: 'K1-18',
    moduleId: 'piecewise-acceleration',
    role: 'supporting',
    kind: 'simulation',
    level: 'partial',
    mode: 'braking',
    note: '部分覆盖：汽车刹车仅提供「反应+制动」分段运动学与停车距离，无质量、受力与 F=ma 求解',
  },

  // 3. dual-car-chase（available）
  {
    topicId: 'K1-05',
    moduleId: 'dual-car-chase',
    role: 'supporting',
    kind: 'simulation',
    level: 'partial',
    note: '兼：双车各自匀变速运动的速度—时间关系',
  },
  {
    topicId: 'K1-06',
    moduleId: 'dual-car-chase',
    role: 'supporting',
    kind: 'simulation',
    level: 'partial',
    note: '兼：双车各自位移与相对位移关系',
  },
  { topicId: 'K1-09', moduleId: 'dual-car-chase', role: 'primary', kind: 'simulation', level: 'full' },

  // 4. vertical-motion（available）
  { topicId: 'K1-07', moduleId: 'vertical-motion', role: 'primary', kind: 'simulation', level: 'full' },
  { topicId: 'K1-08', moduleId: 'vertical-motion', role: 'primary', kind: 'simulation', level: 'full' },

  // 5. motion-composition（available）
  {
    topicId: 'K2-01',
    moduleId: 'motion-composition',
    role: 'supporting',
    kind: 'simulation',
    level: 'partial',
    note: '部分覆盖：仅匀速分运动合成外壳，缺切向/法向分解与曲线条件模式',
  },
  { topicId: 'K2-02', moduleId: 'motion-composition', role: 'primary', kind: 'simulation', level: 'full' },

  // 6. projectile-motion（available）
  {
    topicId: 'K2-01',
    moduleId: 'projectile-motion',
    role: 'primary',
    kind: 'simulation',
    level: 'partial',
    note: '部分覆盖：可见速度沿切线、总加速度为竖直向下的重力加速度，缺切向/法向分解教学',
  },
  {
    topicId: 'K2-02',
    moduleId: 'projectile-motion',
    role: 'supporting',
    kind: 'simulation',
    level: 'full',
    note: '以「匀速+匀变速」合成补足等时性与独立性',
  },
  { topicId: 'K2-03', moduleId: 'projectile-motion', role: 'primary', kind: 'simulation', level: 'full' },
  {
    topicId: 'K2-04',
    moduleId: 'projectile-motion',
    role: 'primary',
    kind: 'simulation',
    level: 'partial',
    note: '部分覆盖：有斜抛轨迹与三角度对比；教材射程/射高要求待教参核定，缺公式推导呈现',
  },

  // 7. charged-particle-3d（testing，互动模型，不计正式可用统计）
  {
    topicId: 'S2-02',
    moduleId: 'charged-particle-3d',
    role: 'primary',
    kind: 'simulation',
    level: 'partial',
    note: '测试中（部分支持）：F=q(v×B) 已表达，仅三维圆周/螺旋可视化验证，不承载复合场与定量求解',
  },
  {
    topicId: 'S2-03',
    moduleId: 'charged-particle-3d',
    role: 'primary',
    kind: 'simulation',
    level: 'minimal',
    note: '测试中（最小验证级）：仅匀强磁场中带电粒子三维运动验证，待 iPad 验收与 P10 修复',
  },

  // 8. ticker-timer（testing，实验专题，与互动模型分开组织）
  {
    topicId: 'E1-01',
    moduleId: 'ticker-timer',
    role: 'primary',
    kind: 'experiment',
    level: 'full',
    mode: 'S1',
    note: '测试中实现专题（S1 充分支持）：器材装配、打点、纸带测量与 v-t 数据拟合；尚未完成真机验收，不计正式可用模型',
  },
  {
    topicId: 'E1-04',
    moduleId: 'ticker-timer',
    role: 'supporting',
    kind: 'experiment',
    level: 'partial',
    mode: 'S2',
    note: '测试中实现专题（partial）：S2 仅有 a–F、a–1/M 对照卡片，未覆盖完整实验操作与数据处理',
  },
]

/**
 * 必修第一册、必修第二册 40 项主题的教学支持状态。
 * 统计：已覆盖 9、部分覆盖 4、未覆盖 26、待核实 1（E1-02）。
 * 其余 56 项（必修三及选必三册）无正式模型，统一归入「未覆盖/规划中」。
 */
export const TOPIC_SUPPORTS: TopicSupport[] = [
  { topicId: 'K1-01', status: 'planned', note: '定义与概念内容，规范建议图文呈现，暂无正式模型' },
  { topicId: 'K1-02', status: 'supported' },
  { topicId: 'K1-03', status: 'partial', note: '缺平均速度读数与 Δt 逐级缩小逼近瞬时速度的探究' },
  { topicId: 'K1-04', status: 'supported' },
  { topicId: 'K1-05', status: 'supported' },
  { topicId: 'K1-06', status: 'supported' },
  { topicId: 'K1-07', status: 'supported' },
  { topicId: 'K1-08', status: 'supported', note: '非独立节：习题/拓展内容' },
  { topicId: 'K1-09', status: 'supported', note: '非独立节：2.3 习题/应用' },
  {
    topicId: 'E1-01',
    status: 'planned',
    note: '实验专题：当前六个正式模型无器材装配、打点与数据拟合路径；测试版打点计时器 S1 尚未正式开放',
  },
  {
    topicId: 'E1-02',
    status: 'unverified',
    note: '2019 版无独立节（旧版 2.6），节号与教学要求待核定，暂无正式模型',
  },
  { topicId: 'K1-10', status: 'planned', note: '规划候选：尚无对应正式模型' },
  { topicId: 'K1-11', status: 'planned', note: '规划候选：尚无对应正式模型' },
  { topicId: 'K1-12', status: 'planned', note: '概念辨析，规范建议图文呈现' },
  { topicId: 'K1-13', status: 'planned', note: '独立模型候选，须按规范 §4、§8 评审，尚未批准立项' },
  { topicId: 'K1-14', status: 'planned', note: '独立模型候选，须按规范 §4、§8 评审，尚未批准立项' },
  { topicId: 'E1-03', status: 'planned', note: '实验专题规划，暂无模块或正式入口' },
  { topicId: 'K1-15', status: 'planned', note: '理想实验推理，规范建议图文呈现' },
  { topicId: 'K1-16', status: 'planned', note: '独立模型候选，须按规范 §4、§8 评审，尚未批准立项' },
  { topicId: 'K1-17', status: 'planned', note: '单位制内容，规范建议图文呈现' },
  { topicId: 'K1-18', status: 'partial', note: '仅汽车刹车分段运动学，无受力与 F=ma 求解' },
  { topicId: 'K1-19', status: 'planned', note: '规范 §6.3 A 候选方案，待专项评审' },
  {
    topicId: 'E1-04',
    status: 'planned',
    note: '实验专题：测试版打点计时器 S2 仅有卡片，未覆盖完整实验操作与数据处理',
  },
  {
    topicId: 'K2-01',
    status: 'partial',
    note: '缺「v 与 a 不共线」条件模式与切向/法向加速度分解教学',
  },
  { topicId: 'K2-02', status: 'supported' },
  { topicId: 'K2-03', status: 'supported' },
  { topicId: 'K2-04', status: 'partial', note: '斜抛教材深度（射程/射高）待教师用书核定，缺公式推导呈现' },
  { topicId: 'E2-01', status: 'planned', note: '实验专题未来规划，当前无平抛实验模块或入口' },
  { topicId: 'K2-05', status: 'planned', note: '圆周运动主题簇规划，暂无正式模型' },
  { topicId: 'K2-06', status: 'planned', note: '圆周运动主题簇规划，暂无正式模型' },
  { topicId: 'K2-07', status: 'planned', note: '圆周运动主题簇规划，暂无正式模型' },
  { topicId: 'K2-08', status: 'planned', note: '万有引力与宇宙航行主题簇规划，暂无正式模型' },
  { topicId: 'K2-09', status: 'planned', note: '可考虑数据卡承载，暂无正式模型' },
  { topicId: 'K2-10', status: 'planned', note: '万有引力与宇宙航行主题簇规划，暂无正式模型' },
  { topicId: 'K2-11', status: 'planned', note: '思想实验与图文内容' },
  { topicId: 'K2-12', status: 'planned', note: '功和能主题簇规划，暂无正式模型' },
  { topicId: 'K2-13', status: 'planned', note: '功和能主题簇规划，暂无正式模型' },
  { topicId: 'K2-14', status: 'planned', note: '功和能主题簇规划，暂无正式模型' },
  { topicId: 'K2-15', status: 'planned', note: '功和能主题簇规划，暂无正式模型' },
  { topicId: 'E2-02', status: 'planned', note: '实验专题规划，暂无模块或正式入口' },
]

/** 未列入 TOPIC_SUPPORTS 的主题默认状态 */
export const DEFAULT_SUPPORT_STATUS: TopicSupportStatus = 'planned'
