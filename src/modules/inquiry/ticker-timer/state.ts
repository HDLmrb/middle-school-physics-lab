/**
 * 打点计时器虚拟实验模块 —— 阶段 D 实验操作状态机
 *
 * 状态与物理计算严格分离：本文件只管理器材选择、装配进度、设备/电源、
 * 实验前检查与操作顺序，不编写任何物理公式，也不计算 μ。
 * 物理参数与映射规则一律来自阶段 C（physics.ts / analysis.ts）。
 */

export type TimerDevice = 'electromagnetic' | 'electric-spark'
export type PowerType = 'ac' | 'dc'

export type ApparatusId =
  | 'timer'
  | 'car'
  | 'board'
  | 'paper-tape'
  | 'string'
  | 'pulley'
  | 'hanging-mass'
  | 'power-supply'

export type AssemblyStepId =
  | 'fix-timer'
  | 'thread-tape'
  | 'attach-tape-to-car'
  | 'attach-string'
  | 'over-pulley'
  | 'attach-mass'
  | 'check-assembly'

export type OperationStepId =
  | 'check'
  | 'power-on'
  | 'start-timer'
  | 'release-car'
  | 'observe'
  | 'finish'

export type ExperimentPhase = 'apparatus' | 'assembly' | 'power' | 'operation' | 'result'

export type PreflightKey =
  | 'assembly'
  | 'tapeThreaded'
  | 'carFree'
  | 'tapePasses'
  | 'powerMatches'

export interface StateError {
  code: string
  message: string
}

export interface ExperimentState {
  phase: ExperimentPhase
  selectedApparatus: ApparatusId | null
  device: TimerDevice | null
  powerType: PowerType | null
  completedAssembly: AssemblyStepId[]
  preflight: Record<PreflightKey, boolean>
  completedOperations: OperationStepId[]
  /** UI 仿真时间游标（s）；物理数据仍由阶段 C 按该时刻解析计算 */
  simTime: number
  finished: boolean
  error: StateError | null
}

export type ExperimentAction =
  | { type: 'SET_PHASE'; phase: ExperimentPhase }
  | { type: 'SELECT_APPARATUS'; id: ApparatusId | null }
  | { type: 'SELECT_DEVICE'; device: TimerDevice }
  | { type: 'SELECT_POWER'; powerType: PowerType }
  | { type: 'ASSEMBLE'; step: AssemblyStepId }
  | { type: 'SET_PREFLIGHT'; key: PreflightKey; value: boolean }
  | { type: 'OPERATE'; step: OperationStepId }
  | { type: 'SET_SIM_TIME'; time: number }
  | { type: 'RESET' }

export interface StepSpec<T extends string> {
  id: T
  title: string
  detail: string
}

export const ASSEMBLY_STEPS: readonly StepSpec<AssemblyStepId>[] = [
  { id: 'fix-timer', title: '固定打点计时器', detail: '将打点计时器固定在长木板靠近滑轮一端以外的另一端，使限位孔与木板方向对正。' },
  { id: 'thread-tape', title: '穿入纸带', detail: '纸带穿过限位孔或限位槽，车端朝向小车，另一端为自由端。' },
  { id: 'attach-tape-to-car', title: '纸带车端固定在小车', detail: '将纸带车端固定在小车靠计时器一侧；纸带车端随小车一起运动。' },
  { id: 'attach-string', title: '细绳连接小车', detail: '将细绳一端系在小车前端（远离计时器一侧）。' },
  { id: 'over-pulley', title: '细绳跨过定滑轮', detail: '细绳经过固定在木板另一端的定滑轮并自然下垂。' },
  { id: 'attach-mass', title: '悬挂砝码及砝码盘', detail: '在细绳下垂端挂上砝码盘，按实验条件添加砝码，不提供通用固定质量值。' },
  { id: 'check-assembly', title: '检查整个装置', detail: '检查木板、计时器、纸带、小车、细绳、滑轮与悬挂物连接是否稳妥。' },
]

export const OPERATION_STEPS: readonly StepSpec<OperationStepId>[] = [
  { id: 'check', title: '第一步：检查实验装置', detail: '确认装配与实验前检查全部通过。' },
  { id: 'power-on', title: '第二步：接通符合设备要求的电源', detail: '按所选设备类型接通符合要求的交流电源。' },
  { id: 'start-timer', title: '第三步：启动打点计时器', detail: '先启动计时器，待打点稳定后再释放小车。' },
  { id: 'release-car', title: '第四步：释放小车', detail: '释放小车，使其牵引纸带通过固定打点位置。' },
  { id: 'observe', title: '第五步：观察小车运动和纸带打点', detail: '观察小车运动与纸带点迹同步生成。' },
  { id: 'finish', title: '第六步：结束实验，取下纸带', detail: '实验时间结束后断电并取下纸带。' },
]

export const PREFLIGHT_LABELS: readonly { key: PreflightKey; label: string }[] = [
  { key: 'assembly', label: '装置连接正确' },
  { key: 'tapeThreaded', label: '纸带已穿好' },
  { key: 'carFree', label: '小车能够正常运动' },
  { key: 'tapePasses', label: '纸带能正常通过打点位置' },
  { key: 'powerMatches', label: '电源类型符合设备要求' },
]

export const emptyPreflight = (): Record<PreflightKey, boolean> => ({
  assembly: false,
  tapeThreaded: false,
  carFree: false,
  tapePasses: false,
  powerMatches: false,
})

export const initialExperimentState = (): ExperimentState => ({
  phase: 'apparatus',
  selectedApparatus: 'timer',
  device: null,
  powerType: null,
  completedAssembly: [],
  preflight: emptyPreflight(),
  completedOperations: [],
  simTime: 0,
  finished: false,
  error: null,
})

const errorOf = (code: string, message: string): StateError => ({ code, message })

export const missingOperationPrerequisites = (state: ExperimentState): string[] => {
  const missing: string[] = []
  if (state.completedAssembly.length < ASSEMBLY_STEPS.length) {
    missing.push(`装置搭建仅完成 ${state.completedAssembly.length}/${ASSEMBLY_STEPS.length} 步`)
  }
  if (!state.device) missing.push('未选择打点计时器类型')
  if (!state.powerType) missing.push('未检查电源类型')
  for (const item of PREFLIGHT_LABELS) {
    if (!state.preflight[item.key]) missing.push(`实验前检查未完成：${item.label}`)
  }
  return missing
}

/**
 * 纯状态转移函数。duration 仅用于判定实验何时可结束，不参与物理公式计算。
 */
export function reduceExperiment(
  state: ExperimentState,
  action: ExperimentAction,
  duration: number,
): ExperimentState {
  switch (action.type) {
    case 'RESET':
      return initialExperimentState()

    case 'SET_PHASE': {
      if (action.phase === 'operation') {
        const missing = missingOperationPrerequisites(state)
        if (missing.length > 0) {
          return {
            ...state,
            error: errorOf('PREREQUISITE_MISSING', `进入实验操作前须先完成：${missing.join('；')}。`),
          }
        }
      }
      if (action.phase === 'result' && !state.finished) {
        return {
          ...state,
          error: errorOf('NOT_FINISHED', '请先按顺序完成实验操作并取下纸带，再查看实验结果。'),
        }
      }
      return { ...state, phase: action.phase, error: null }
    }

    case 'SELECT_APPARATUS':
      return { ...state, selectedApparatus: action.id, error: null }

    case 'SELECT_DEVICE': {
      const powerWarning = state.powerType === 'dc'
        ? '当前电源类型为直流；交流电才是打点计时器所需电源，请在实验前检查中修正。'
        : null
      return {
        ...state,
        device: action.device,
        error: powerWarning ? errorOf('DC_POWER_WARNING', powerWarning) : null,
      }
    }

    case 'SELECT_POWER': {
      if (action.powerType === 'dc') {
        return {
          ...state,
          powerType: 'dc',
          preflight: { ...state.preflight, powerMatches: false },
          error: errorOf(
            'DC_POWER_FORBIDDEN',
            '打点计时器必须使用交流电源，严禁接直流电；真实实验须按设备铭牌和说明书接线。',
          ),
        }
      }
      return {
        ...state,
        powerType: 'ac',
        error: state.device
          ? null
          : errorOf('DEVICE_UNSELECTED', '已选择交流电源；请继续选择打点计时器类型。'),
      }
    }

    case 'ASSEMBLE': {
      const idx = ASSEMBLY_STEPS.findIndex(s => s.id === action.step)
      if (idx < 0) return { ...state, error: errorOf('UNKNOWN_STEP', '未知装配步骤。') }
      if (state.completedAssembly.includes(action.step)) {
        return { ...state, error: null }
      }
      if (idx > state.completedAssembly.length) {
        const expected = ASSEMBLY_STEPS[state.completedAssembly.length]
        return {
          ...state,
          error: errorOf(
            'ASSEMBLY_OUT_OF_ORDER',
            `不能跳过必要步骤：请先完成「${expected.title}」，再执行「${ASSEMBLY_STEPS[idx].title}」。`,
          ),
        }
      }
      const next = [...state.completedAssembly, action.step]
      return {
        ...state,
        completedAssembly: next,
        error: null,
      }
    }

    case 'SET_PREFLIGHT': {
      const preflight = { ...state.preflight, [action.key]: action.value }
      if (
        action.key === 'powerMatches' &&
        action.value &&
        (state.powerType !== 'ac' || state.device === null)
      ) {
        return {
          ...state,
          preflight,
          error: errorOf(
            'POWER_NOT_VERIFIED',
            '勾选前请确认已选择打点计时器类型并选择交流电源。',
          ),
        }
      }
      return { ...state, preflight, error: null }
    }

    case 'SET_SIM_TIME': {
      const t = Math.max(0, Math.min(duration, action.time))
      const observeDone = state.completedOperations.includes('release-car') && t >= duration - 1e-9
      const completedOperations: OperationStepId[] = observeDone && !state.completedOperations.includes('observe')
        ? [...state.completedOperations, 'observe' as const]
        : state.completedOperations
      // rAF 时钟推进不得清空操作错误提示，否则错误反馈会被下一帧抹掉
      return { ...state, simTime: t, completedOperations }
    }

    case 'OPERATE': {
      const idx = OPERATION_STEPS.findIndex(s => s.id === action.step)
      if (idx < 0) return { ...state, error: errorOf('UNKNOWN_STEP', '未知操作步骤。') }

      if (state.completedOperations.includes(action.step)) {
        return { ...state, error: null }
      }

      if (action.step === 'check') {
        const missing = missingOperationPrerequisites(state)
        if (missing.length > 0) {
          return {
            ...state,
            error: errorOf('PREREQUISITE_MISSING', `检查未通过：${missing.join('；')}。`),
          }
        }
        return {
          ...state,
          completedOperations: [...state.completedOperations, 'check'],
          error: null,
        }
      }

      if (action.step === 'finish' && state.simTime < duration - 1e-9) {
        return {
          ...state,
          error: errorOf('STILL_RUNNING', '本段实验尚未结束，请等待小车运动完成后再断电取下纸带。'),
        }
      }

      if (idx > state.completedOperations.length) {
        const expected = OPERATION_STEPS[state.completedOperations.length]
        const hint = action.step === 'release-car' && !state.completedOperations.includes('start-timer')
          ? '必须先启动打点计时器，待打点稳定后再释放小车，以免纸带前段漏点。'
          : `操作顺序错误：请先执行「${expected.title}」。`
        return {
          ...state,
          error: errorOf('OPERATION_OUT_OF_ORDER', hint),
        }
      }

      if (action.step === 'power-on') {
        if (state.powerType !== 'ac') {
          return {
            ...state,
            error: errorOf('POWER_TYPE_INVALID', '电源类型不符合要求：打点计时器须使用交流电源。'),
          }
        }
        return {
          ...state,
          completedOperations: [...state.completedOperations, 'power-on'],
          error: null,
        }
      }

      if (action.step === 'start-timer') {
        return {
          ...state,
          completedOperations: [...state.completedOperations, 'start-timer'],
          error: null,
        }
      }

      if (action.step === 'release-car') {
        return {
          ...state,
          simTime: 0,
          completedOperations: [...state.completedOperations, 'release-car'],
          error: null,
        }
      }

      if (action.step === 'observe') {
        if (state.simTime < duration - 1e-9) {
          return {
            ...state,
            error: errorOf('STILL_RUNNING', '小车运动尚未结束，请继续观察纸带打点过程。'),
          }
        }
        return {
          ...state,
          completedOperations: [...state.completedOperations, 'observe'],
          error: null,
        }
      }

      if (action.step === 'finish') {
        if (state.simTime < duration - 1e-9) {
          return {
            ...state,
            error: errorOf('STILL_RUNNING', '本段实验尚未结束，请等待小车运动完成后再断电取下纸带。'),
          }
        }
        return {
          ...state,
          completedOperations: [...state.completedOperations, 'finish'],
          finished: true,
          phase: 'result',
          error: null,
        }
      }

      return state
    }

    default:
      return state
  }
}
