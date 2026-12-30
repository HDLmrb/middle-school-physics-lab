import type { ModuleMeta } from './types'

/**
 * 模块注册中心（第三层）。
 *
 * 每个模块必须通过 categoryId 归属到已注册的分类；访问路径由注册中心按
 * `/{categoryId}/{id}` 推导，因此模块永远拥有独立且与归属一致的路径。
 *
 * 新增模块只需在此登记，所属分类页与学科页会自动展示。
 */
export const MODULES: ModuleMeta[] = [
  {
    id: 'uniform-acceleration',
    categoryId: 'kinematics',
    title: '匀变速直线运动',
    description:
      '调节初速度、加速度与运动时间，观察小车运动、实时物理量与 s-t、v-t、a-t 三张联动图像。',
    type: 'simulation',
    status: 'available',
    version: '2.0.0',
    loader: () => import('../modules/kinematics/uniform-acceleration/App'),
  },
  {
    id: 'piecewise-acceleration',
    categoryId: 'kinematics',
    title: '分阶段变加速直线运动',
    description:
      '配置 2–5 个恒定加速度阶段，观察阶段边界处的位置与速度连续、加速度阶跃，以及减速反向和负位置运动。',
    type: 'simulation',
    status: 'available',
    version: '1.0.0',
    loader: () => import('../modules/kinematics/piecewise-acceleration/App'),
  },
  {
    id: 'dual-car-chase',
    categoryId: 'kinematics',
    title: '双车追及与相遇',
    description:
      '同时观察 A、B 两辆小车的运动，调节各自的初始位置、初速度与加速度，切换典型追及与相遇情景，查看实时读数、追及/相遇事件与 x-t、v-t、a-t 三张联动图像。',
    type: 'simulation',
    status: 'available',
    version: '1.0.0',
    loader: () => import('../modules/kinematics/dual-car-chase/App'),
  },
  {
    id: 'vertical-motion',
    categoryId: 'kinematics',
    title: '竖直运动',
    description:
      '统一竖直运动模型：自由落体、竖直上抛与竖直下抛，观察小球运动及速度、加速度方向，联动 s-t、v-t、a-t 三张图像，计算最高点与落地时刻。',
    type: 'simulation',
    status: 'available',
    version: '1.0.0',
    loader: () => import('../modules/kinematics/vertical-motion/App'),
  },
  {
    id: 'motion-composition',
    categoryId: 'kinematics',
    title: '小船渡河模型',
    description:
      '以小船渡河研究运动的合成与分解：最短时间、正对岸与自由调节三种预设，联动速度矢量合成图、x/y 分运动与 x-t、y-t 同轴图像。',
    type: 'simulation',
    status: 'available',
    version: '1.0.0',
    loader: () => import('../modules/kinematics/motion-composition/App'),
  },
  {
    id: 'projectile-motion',
    categoryId: 'kinematics',
    title: '抛体运动模型',
    description:
      '通过水平抛出与斜向上抛出的运动演示，观察速度分解、运动轨迹及不同抛射角度对运动的影响。',
    type: 'simulation',
    status: 'available',
    version: '1.0.0',
    loader: () => import('../modules/kinematics/projectile-motion/App'),
  },
  {
    id: 'charged-particle-3d',
    categoryId: 'electromagnetism',
    title: '匀强磁场中的带电粒子三维运动（测试版）',
    description:
      '在三维匀强磁场中观察带电粒子的圆周与螺旋运动，区分磁场方向、速度方向、洛伦兹力方向及真实物理轨迹。',
    type: 'simulation',
    status: 'testing',
    version: '0.1.0',
    loader: () => import('../modules/electromagnetism/charged-particle-3d/App'),
  },
  {
    id: 'ticker-timer',
    categoryId: 'inquiry',
    title: '打点计时器实验',
    description:
      '认识打点计时器及实验装置，按顺序完成虚拟实验操作，观察与测量纸带，整理读数并分析速度与时间的关系，并通过知识地图浏览相关知识与关系。',
    type: 'simulation',
    status: 'testing',
    version: '1.0.0',
    loader: () => import('../modules/inquiry/ticker-timer/TickerLabWorkspace'),
  },
]
