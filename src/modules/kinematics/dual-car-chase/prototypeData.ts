/**
 * 阶段 A 已验收的双车配色配置（视觉体系常量）
 *
 * 阶段 A 静态示例场景、示例帧与示例交点已在阶段 C/D 清理完毕：
 * 当前运动场景、读数、事件与三张图像全部由 physics.ts / scenes.ts /
 * simulation.ts / draw/chartModel.ts 的真实计算驱动，本文件仅保留配色。
 *
 * 两车配色统一从平台现有视觉体系选取：
 *  A 车 = --blue (#2563eb，原单车模型车身色)
 *  B 车 = --amber (#d97706，原单车模型位移标注色)
 */

export const CAR_COLORS = {
  a: '#2563eb',
  aDark: '#1d4ed8',
  aWindow: '#bfdbfe',
  b: '#d97706',
  bDark: '#b45309',
  bWindow: '#fde68a',
} as const
