/** 通用二维向量数学公共入口（仅导出阶段 1 已实现的能力） */

export type { Vec2 } from './types'

export {
  F_ZERO_EPS,
  COEF_ZERO_EPS,
  DIR_PARALLEL_EPS,
  NEAR_PARALLEL_WARN,
  ILL_CONDITIONED_WARN,
  CLOSURE_ABS_EPS,
  CLOSURE_REL_EPS,
} from './tolerance'

export {
  add,
  subtract,
  scale,
  dot,
  cross,
  magnitude,
  normalize,
  angle,
  rotate,
  project,
  solveLinearCombination2D,
  isClosed,
} from './vector'

export type {
  ProjectionResult,
  ProjectionSuccess,
  ProjectionFailure,
  ProjectionFailureReason,
  LinearCombinationResult,
  LinearCombinationSuccess,
  LinearCombinationFailure,
  LinearCombinationFailureReason,
  ClosedResult,
} from './vector'
