import type { CategoryMeta } from './types'

/**
 * 分类注册中心（第二层）。
 *
 * 每个分类必须通过 disciplineId 归属到已注册的学科。
 * 新增学科的分类只需追加到此数组，平台会自动挂到对应学科下。
 */
export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'kinematics',
    disciplineId: 'physics',
    title: '运动学',
    description: '描述物体位置、位移、速度与加速度随时间的变化规律。',
    status: 'available',
    order: 1,
  },
  {
    id: 'mechanics',
    disciplineId: 'physics',
    title: '力学',
    description: '力与运动的关系、牛顿运动定律、动量与能量。',
    status: 'planned',
    order: 2,
  },
  {
    id: 'electricity',
    disciplineId: 'physics',
    title: '电学',
    description: '电路、电流、电压、电阻与电功率。',
    status: 'planned',
    order: 3,
  },
  {
    id: 'electromagnetism',
    disciplineId: 'physics',
    title: '电磁学',
    description: '磁场、电磁感应与电磁波。',
    status: 'planned',
    order: 4,
  },
  {
    id: 'optics',
    disciplineId: 'physics',
    title: '光学',
    description: '光的传播、反射、折射、干涉与衍射。',
    status: 'planned',
    order: 5,
  },
  {
    id: 'thermal',
    disciplineId: 'physics',
    title: '热学与热力学',
    description: '温度、热量、物态变化与热力学定律。',
    status: 'planned',
    order: 6,
  },
  {
    id: 'inquiry',
    disciplineId: 'physics',
    title: '实验探究',
    description: '实验器材、数据处理、误差分析与探究方法。',
    status: 'planned',
    order: 7,
  },
]
