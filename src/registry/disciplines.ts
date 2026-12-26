import type { DisciplineMeta } from './types'

/**
 * 学科注册中心（第一层）。
 *
 * 新增学科只需在此登记，平台主页、学科页与导航会自动识别，
 * 不需要修改物理学科的注册数据、模块代码或任何页面主体。
 */
export const DISCIPLINES: DisciplineMeta[] = [
  {
    id: 'physics',
    title: '物理',
    englishTitle: 'Physics',
    description: '首期建设学科。涵盖运动学、力学、电学、电磁学、光学、热学与热力学与实验探究。',
    status: 'available',
    order: 1,
  },
  {
    id: 'chemistry',
    title: '化学',
    englishTitle: 'Chemistry',
    description: '物质结构、化学反应与实验探究。规划中，尚未接入。',
    status: 'planned',
    order: 2,
  },
  {
    id: 'biology',
    title: '生物',
    englishTitle: 'Biology',
    description: '细胞、遗传与生命活动。规划中，尚未接入。',
    status: 'planned',
    order: 3,
  },
  {
    id: 'geography',
    title: '地理',
    englishTitle: 'Geography',
    description: '地球运动、大气与地表过程。规划中，尚未接入。',
    status: 'planned',
    order: 4,
  },
  {
    id: 'astronomy',
    title: '天文',
    englishTitle: 'Astronomy',
    description: '天体运动与宇宙结构。规划中，尚未接入。',
    status: 'planned',
    order: 5,
  },
]
