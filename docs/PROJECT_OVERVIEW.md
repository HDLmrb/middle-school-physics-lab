# 项目总览（PROJECT_OVERVIEW）

## 1. 项目定位

**中学科学互动实验室（Interactive Science Lab）**是一个面向中学生（初中高年级至高中）的**浏览器端科学交互实验平台**。

它不是单个网页，而是一个由**学科（Discipline）→ 分类（Category）→ 模块（Module）**三层注册驱动的可扩展平台：每个实验模块提供可调参数、实时动画、实时读数与联动图像，让学生通过动手调节参数，直观理解科学量随时间的变化规律。

**当前仅物理学科实际开放**，已实现 1 个模块：**匀变速直线运动**。化学、生物、地理、天文登记为 `planned`，仅显示「即将开放」与统一说明页，不含具体功能。

## 2. 平台边界（明确不包含）

平台为纯本地知识库与交互实验载体：

- 无后端、无数据库、无账号系统、不存储用户数据；
- **不包含**学生账号、学习进度、题库、在线测评与教学管理功能；
- 不依赖第三方 API。

## 3. 面向群体

| 群体 | 使用场景 |
|---|---|
| 中学生 | 课前预习、课后巩固、自主探究；iPad 横屏/竖屏均可 |
| 科学教师 | 课堂演示（投影 / 智慧黑板），切换预设快速展示典型现象 |
| 自学者 | 配合教材理解 s-t、v-t、a-t 图像的物理意义 |

## 4. 三层结构与实验室整体功能

```
中学科学互动实验室（Interactive Science Lab，平台层）
│
├── 学科层 Discipline（src/registry/disciplines.ts）
│   ├── 物理 physics            ← available，首期建设
│   ├── 化学 chemistry          ← planned
│   ├── 生物 biology            ← planned
│   ├── 地理 geography          ← planned
│   └── 天文 astronomy          ← planned
│
├── 物理学科的分类层 Category（src/registry/categories.ts，disciplineId = physics）
│   ├── 运动学 kinematics            ← available
│   │   └── 匀变速直线运动             ← available（v2.0.0）
│   ├── 力学 mechanics                ← planned
│   ├── 电学 electricity              ← planned
│   ├── 电磁学 electromagnetism       ← planned
│   ├── 光学 optics                   ← planned
│   ├── 热学与热力学 thermal           ← planned
│   └── 实验探究 inquiry              ← planned
│
├── 平台外壳与页面层（src/app、src/pages、src/core）
│   ├── 主页 / 学科页 / 分类页 / 模块宿主 / 未开放说明页 / 404
│   ├── 面包屑导航与状态徽标（全部由注册数据生成）
│   └── 平台样式统一 pl- 前缀，与模块样式隔离
│
└── 模块内部能力层（以匀变速直线运动为例）
    ├── 参数控制（滑块 + 数值输入框 + 校验）      ← 已实现（ParamControl）
    ├── 仿真时钟（播放 / 暂停 / 单步 / 跳转 / 倍速）← 已实现（simulation.ts）
    ├── 典型实验预设                              ← 已实现（PresetBar）
    ├── 实时物理量读数                            ← 已实现
    ├── 联动图像绘制（s-t / v-t / a-t）           ← 已实现（draw/charts.ts）
    └── 基础设施：物理计算（physics.ts）、坐标映射（view.ts）、Canvas 绘制（draw/）
```

学科、分类与模块的详细字段、校验规则与接入步骤见 [docs/REGISTRY_GUIDE.md](./REGISTRY_GUIDE.md)。

## 5. 当前模块

| 学科 | 分类 | 模块 | 状态 | 路径 | 代码入口 |
|---|---|---|---|---|---|
| 物理 | 运动学 | 匀变速直线运动 | **已实现并验收（v2.0.0）** | `/kinematics/uniform-acceleration` | `src/modules/kinematics/uniform-acceleration/App.tsx` |

## 6. 未来计划

物理学科内的其他分类与模块、以及其他四个学科均登记在注册中心，状态为 `planned`。规划见 [docs/PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md)。**尚未实现，不得在文档或界面中标记为已完成。**

## 7. 层级关系与扩展机制

- **注册驱动**：主页、学科页、分类页、模块页与面包屑全部从注册数据生成，禁止硬编码。
- **引用完整**：`module.categoryId → category.id`、`category.disciplineId → discipline.id`，启动期与构建期均校验，悬空引用、重复 ID、顶层命名冲突与跨学科错误归属会直接阻断。
- **简洁路径**：模块路径为 `/{categoryId}/{moduleId}`，URL 不含学科前缀；学科归属通过注册层级反查，用于面包屑与导航。
- **无侵入扩展**：新增化学或生物时，只追加学科、分类、模块注册数据及模块代码，不修改物理学科注册数据、模块代码或平台页面主体。

## 8. 项目原则

1. **物理正确优先**：数值必须可复核，公式集中管理，不允许各模块各自实现公式。
2. **一份数据，多处呈现**：动画、读数、标尺、图像必须来自同一份仿真状态。
3. **动画连续**：点击播放后必须看到连续运动，暂停不跳变，继续从原位置恢复。
4. **实测为准**：功能是否通过以真实浏览器测试为准，不以代码审查代替。
5. **不破坏已验收功能**：新功能开发不得回退已有能力。
6. **文档与代码同步**：代码变更必须同步更新对应文档。
