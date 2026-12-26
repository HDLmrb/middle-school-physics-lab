/**
 * 打点计时器虚拟实验模块 —— 器材目录、连接关系与两类设备独立说明
 *
 * 纯展示数据，不含物理公式。设备参数口径遵循阶段 A+B V1.2 审核修订：
 * 教材常见参考值与具体型号待核实严格区分；虚拟操作不构成真实接线指导。
 */

import type { ApparatusId, TimerDevice } from './state'

export interface ApparatusInfo {
  id: ApparatusId
  name: string
  purpose: string
  principle: string
  connections: readonly string[]
  /** 在装置示意图中的槽位说明 */
  slot: string
}

export const APPARATUS_LIST: readonly ApparatusInfo[] = [
  {
    id: 'timer',
    name: '打点计时器',
    purpose: '按固定时间间隔在纸带上留下点迹，记录小车运动的时间与位置对应关系。',
    principle: '接交流电后以电源频率周期性打点；50 Hz 交流电对应打点周期 0.02 s（教材常见参考值）。',
    connections: ['固定在长木板一端', '纸带穿过其限位孔或限位槽', '通过电源线与符合要求的交流电源相连'],
    slot: '长木板左端（固定）',
  },
  {
    id: 'car',
    name: '小车',
    purpose: '在长木板上运动，牵引纸带与细绳，是研究对象。',
    principle: '在细绳拉力作用下沿木板做直线运动；其运动状态由纸带点迹记录。',
    connections: ['靠计时器一侧固定纸带车端', '远离计时器一侧连接细绳'],
    slot: '长木板中部（可移动）',
  },
  {
    id: 'board',
    name: '长木板',
    purpose: '为小车提供运动轨道，并固定打点计时器与定滑轮。',
    principle: '提供近似平直的运动参考面；装置中挡板与限位孔应保持一致方向。',
    connections: ['固定打点计时器', '一端固定定滑轮', '承托小车'],
    slot: '实验台基准面',
  },
  {
    id: 'paper-tape',
    name: '纸带',
    purpose: '记录打点计时器留下的点迹，是后续位移与时间测量的原始载体。',
    principle: '纸带不可伸长且保持绷紧；穿过固定打点位置的部分随时间留下连续点迹。',
    connections: ['车端固定于小车靠计时器一侧', '穿过打点计时器固定打点位置', '另一端为自由端'],
    slot: '小车与计时器之间并穿过计时器',
  },
  {
    id: 'string',
    name: '细绳',
    purpose: '把悬挂砝码的牵引力传递给小车。',
    principle: '细绳不可伸长、保持绷紧，跨过定滑轮改变拉力方向。',
    connections: ['一端连接小车远离计时器一侧', '跨过定滑轮', '另一端连接砝码盘'],
    slot: '小车—定滑轮—砝码盘',
  },
  {
    id: 'pulley',
    name: '定滑轮',
    purpose: '改变细绳拉力方向，使悬挂砝码的重力牵引小车沿木板运动。',
    principle: '固定在长木板另一端，不随小车移动。',
    connections: ['固定在长木板远离计时器一端', '细绳跨过轮槽'],
    slot: '长木板右端（固定）',
  },
  {
    id: 'hanging-mass',
    name: '悬挂砝码及砝码盘',
    purpose: '提供牵引小车的拉力；质量需结合具体装置与实验目的合理选择。',
    principle: '砝码与砝码盘受重力作用，通过细绳牵引小车；本实验不规定适用于所有装置的固定砝码值。',
    connections: ['挂在细绳下垂端', '通过细绳与小车相连'],
    slot: '定滑轮下方（悬挂）',
  },
  {
    id: 'power-supply',
    name: '电源',
    purpose: '为打点计时器提供符合其设备要求的交流电源。',
    principle: '打点计时器使用交流电源，严禁接直流；具体电压以本校仪器铭牌和说明书为准。',
    connections: ['与所选打点计时器配套', '仅按说明书由教师在真实实验中接线'],
    slot: '装置外侧（虚拟示意）',
  },
]

export const APPARATUS_BY_ID: Readonly<Record<ApparatusId, ApparatusInfo>> =
  Object.fromEntries(APPARATUS_LIST.map(item => [item.id, item])) as Record<ApparatusId, ApparatusInfo>

/** 标准装置连接关系（D1 明示，不含错误接法） */
export const CONNECTION_SUMMARY: readonly { group: string; chain: string; note: string }[] = [
  {
    group: '纸带链路',
    chain: '小车（靠计时器一侧）← 纸带车端 → 穿过固定打点位置 → 纸带自由端',
    note: '纸带车端固定于小车靠计时器一侧；小车向远离计时器方向运动时，纸带被向右拉过固定打点位置。',
  },
  {
    group: '牵引链路',
    chain: '小车（远离计时器一侧）→ 细绳 → 定滑轮 → 悬挂砝码及砝码盘',
    note: '定滑轮固定在长木板远离计时器一端；悬挂物通过细绳牵引小车远离计时器。',
  },
  {
    group: '供电链路',
    chain: '交流电源 → 打点计时器（仅作原理示意，不提供真实接线图）',
    note: '打点计时器固定在长木板一端；真实接线必须阅读本校仪器铭牌和说明书。',
  },
]

export interface DeviceGuide {
  id: TimerDevice
  name: string
  principle: string
  power: string
  consumable: string
  steps: readonly string[]
  safety: string
  verifyStatus: string
}

export const DEVICE_GUIDES: Readonly<Record<TimerDevice, DeviceGuide>> = {
  electromagnetic: {
    id: 'electromagnetic',
    name: '电磁打点计时器',
    principle: '交流电使电磁铁周期性振动，振针通过复写纸在纸带上留下点迹；纸带穿过限位孔，限位孔与木板方向对正。',
    power: '使用交变（交流）电源，严禁接直流。人教版（2019）必修第一册 1.2 节表述「工作电压约为 8 V」；旧版配套教学资料常见 4–6 V 低压交流参考值。具体设备以铭牌和说明书为准，本虚拟实验不模拟具体型号的电压档位或接线端子。',
    consumable: '复写纸片压在纸带上面；纸带穿过限位孔。',
    steps: [
      '确认使用交流电源，电压以本校设备铭牌与说明书为准',
      '把纸带穿过限位孔，复写纸片置于纸带上方',
      '实验时先接通电源，待打点稳定后再释放小车',
      '实验结束后立即关闭电源，断电状态下更换纸带或调整复写纸',
    ],
    safety: '严禁接直流电；不得把某型号的电压档位当作所有型号统一标准；真实设备接线须在教师指导下按说明书操作。',
    verifyStatus: '约 8 V（人教版 2019 原文）、4–6 V（旧版常见参考值）；具体型号待核实',
  },
  'electric-spark': {
    id: 'electric-spark',
    name: '电火花计时器',
    principle: '利用高压脉冲放电在墨粉纸盘与纸带之间留下点迹；纸带阻力较小。',
    power: '常见型号使用 220 V 交流电源（教材常见参考值）；具体电压参数与接线方式以设备说明书为准。本虚拟实验仅显示交流/直流安全判断，不模拟真实接线柱、端子或接线图。',
    consumable: '墨粉纸盘套在纸盘轴上，夹在两条纸带之间；纸带穿过限位槽。',
    steps: [
      '确认纸带与墨粉纸盘按本校说明书安装到位',
      '使用符合说明书要求的交流电源，注意 220 V 交流用电安全',
      '先启动计时器脉冲输出，待稳定后再释放小车',
      '实验结束后立即断电，按规定更换纸带或墨粉纸盘',
    ],
    safety: '涉及 220 V 交流供电及内部脉冲放电，严禁拆机、打开外壳或接触内部电极；须在教师指导下操作，具体型号细节待核实。',
    verifyStatus: '220 V 交流（教材常见参考值）；具体型号与耗材规格待核实',
  },
}

/** 实验工作区常驻边界声明（按审核给定口径） */
export const IDEAL_BOUNDARY_NOTICE =
  '本实验是基于理想物理模型构建的虚拟实验。真实实验中可能受到纸带与限位孔摩擦、计时器工作状态、释放扰动、装置阻力和测量误差等因素影响，实际数据不一定与理想模型完全一致。'

export const VIRTUAL_OPERATION_NOTICE =
  '本页为理想化虚拟仿真操作演示，不构成真实仪器的接线、安装或维修指导。不同型号打点计时器的工作电压、接线端子、纸带路径、耗材规格与安全要求可能不同；真实实验必须阅读本校仪器铭牌与说明书，并在教师指导下操作。电火花计时器涉及 220 V 交流供电及内部脉冲放电，严禁拆机、打开外壳或接触内部电极。'
