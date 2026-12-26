# 中学科学互动实验室

> Interactive Science Lab

一个面向中学生的**浏览器端科学交互实验平台**。通过可调参数、实时动画、实时读数与联动图像，帮助学生直观理解科学规律。

**当前版本：3.0.0**（平台化实现已完成，待最终验收后创建 `v3.0.0` 标签；稳定的上一正式版本为 `v2.0.0`）

仓库地址：https://github.com/HDLmrb/middle-school-physics-lab （公开，默认分支 `main`；仓库名为历史名称，平台定位已扩展为中学科学互动实验室）

在线演示：https://a5e41e3fa4a144ebc.app.workbuddy.host/?sharecode=IJTCBJ2HCR

## 平台定位与边界

平台长期覆盖物理、化学、生物、地理、天文等学科。**当前仅物理学科实际开放**，其余学科登记为 `planned`，点击后显示统一的未开放说明页，不包含任何学科功能代码。

平台是**纯本地交互知识库与实验载体**：

- 无后端、无数据库、无账号系统、不存储用户数据；
- **不包含**学生账号、学习进度、题库、在线测评与教学管理功能；
- 不依赖第三方 API，无额外服务费用。

## 三层注册架构

平台采用 **学科（Discipline）→ 分类（Category）→ 模块（Module）** 三层注册体系：

```
平台（中学科学互动实验室 / Interactive Science Lab）
├── 物理 Physics（available，首期建设）
│   ├── 运动学 kinematics（available）→ 匀变速直线运动 uniform-acceleration（available，v2.0.0）
│   ├── 力学 mechanics（planned）
│   ├── 电学 electricity（planned）
│   ├── 电磁学 electromagnetism（planned）
│   ├── 光学 optics（planned）
│   ├── 热学与热力学 thermal（planned）
│   └── 实验探究 inquiry（planned）
├── 化学 Chemistry（planned）
├── 生物 Biology（planned）
├── 地理 Geography（planned）
└── 天文 Astronomy（planned）
```

- 学科注册：`src/registry/disciplines.ts`
- 分类注册：`src/registry/categories.ts`（通过 `disciplineId` 归属学科）
- 模块注册：`src/registry/modules.ts`（通过 `categoryId` 归属分类）
- 引用校验：`src/registry/validate.ts`；查询 API：`src/registry/index.ts`
- 主页、学科页、分类页、模块页与面包屑**全部由注册数据生成**，不在页面组件中硬编码学科与分类。
- 新增学科、分类或模块只需追加对应注册项与模块代码，无需修改其他学科的注册数据、模块代码或平台页面主体。详见 [docs/REGISTRY_GUIDE.md](./docs/REGISTRY_GUIDE.md)。

## 路由规则

采用两级模块路径，URL 不含学科前缀，学科归属由注册层级决定：

| 路径 | 页面 |
|---|---|
| `/` | 主页（五个学科及状态） |
| `/physics` | 物理学科页（七大分类及状态） |
| `/kinematics` | 运动学分类页（模块列表） |
| `/kinematics/uniform-acceleration` | 匀变速直线运动模块 |
| `/chemistry` 等 | 未开放学科说明页 |
| 其他 | 404 页面 |

因此未来化学模块可采用 `/chemistry/molecular-structure`、生物模块可采用 `/biology/cell-structure`。部署服务需支持 SPA History API fallback（见 [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md)）。

## 已开放模块：匀变速直线运动（v2.0.0）

| 功能 | 说明 |
|---|---|
| 小车动画 | Canvas 连续渲染；车轮滚动、车头随速度方向翻转、速度箭头与位移箭头实时更新 |
| 自适应标尺 | 按参数与运动预测自动确定范围；刻度间隔自动取 1/2/5×10ⁿ；含零点；支持正负方向；运动中不抖动 |
| 统一比例 | 标尺、轨道、小车尺寸、箭头共用同一 `scale`；小车尺寸随标尺缩放并夹取上下限 |
| 参数控制 | v₀、a、T 三个参数，均为「滑块 + 数值输入框」双向同步；支持负数与小数；输入校验；暂存值与已应用值分离 |
| 三图联动 | s-t、v-t、a-t 三张图像共用同一份采样数据与同一仿真时间；含当前时刻指示线与追踪点；正负值正确显示 |
| 实时物理量 | 仿真时间 t、初速度 v₀、当前速度 v、当前位移 s、当前加速度 a、累计路程（与位移分开显示） |
| 播放控制 | 播放 / 暂停 / 继续 / 重置、单步 ±0.1 s、指定时间跳转、0.5×/1×/2× 倍速 |
| 典型实验预设 | 匀速、从静止匀加速、有初速度匀加速、匀减速、减速至零后反向 |
| iPad 适配 | 横屏 / 竖屏均无横向溢出；控件最小高度 44 px；输入框字号 16 px；不依赖鼠标悬停 |

核心原则：**动画、数值、标尺和图像使用同一套物理计算数据**，不允许各自独立计算。

尚未实现的具体实验模块见 [docs/PRODUCT_ROADMAP.md](./docs/PRODUCT_ROADMAP.md)。

## 技术栈

| 层 | 选型 | 版本 |
|---|---|---|
| 框架 | React | 19.3.1 |
| 路由 | React Router | 7.18.8 |
| 语言 | TypeScript | 7.1.2 |
| 构建 | Vite | 8.4.6 |
| 渲染 | Canvas 2D（无第三方图表库） | — |
| 动画 | requestAnimationFrame（单一循环） | — |
| 包管理 | pnpm（保留 `pnpm-lock.yaml`） | 12.16.1 |
| 静态检查 | oxlint | 1.98.x |
| 注册校验测试 | Node 内置测试运行器（`node --test`） | 零新增依赖 |

## 快速开始

环境要求：Node.js `^20.19.0 || >=22.12.0`（Vite 8 的要求），pnpm。

```bash
git clone https://github.com/HDLmrb/middle-school-physics-lab.git
cd middle-school-physics-lab

pnpm install --frozen-lockfile   # 按 lockfile 精确安装
pnpm dev                         # 开发服务器 http://localhost:5173
pnpm check:registry              # 三层注册引用完整性校验
pnpm test:registry               # 注册中心自动化测试
pnpm lint                        # 静态检查
pnpm build                       # 校验 + 类型检查 + 生产构建，产物在 dist/
pnpm preview                     # 预览生产构建（支持 SPA fallback）
```

## 项目结构

```
├── README.md                 本文件
├── AI_HANDOVER.md            AI 接力开发交接说明
├── DEVELOPMENT_STATUS.md     当前开发状态（动态进度）
├── CHANGELOG.md              版本变更记录
├── CONTRIBUTING.md           贡献与协作说明
├── docs/                     详细技术文档（含 docs/REGISTRY_GUIDE.md）
├── scripts/                  注册校验脚本与自动化测试
│   ├── check-registry.mjs    构建前引用完整性校验
│   └── registry.test.mjs     注册中心与接入示例测试
├── public/                   静态资源
├── src/
│   ├── main.tsx              React 挂载入口
│   ├── index.css             模块使用的全局 CSS 变量与基础样式
│   ├── registry/             三层注册中心（disciplines / categories / modules / validate / types / index）
│   ├── app/                  平台外壳、BrowserRouter、平台样式（pl- 前缀）
│   ├── pages/                主页、学科页、分类页、模块宿主、未开放说明页、404
│   ├── core/                 平台共享 UI 与标签、文档标题 Hook
│   └── modules/
│       └── kinematics/uniform-acceleration/   V2.0 匀变速直线运动模块（保持原内部结构与逻辑）
│           ├── App.tsx / App.css
│           ├── physics.ts / simulation.ts / view.ts
│           ├── draw/stage.ts / draw/charts.ts
│           └── components/ParamControl.tsx / PresetBar.tsx
├── index.html                页面入口（标题为中学科学互动实验室）
├── package.json / pnpm-lock.yaml / vite.config.ts
└── tsconfig*.json / .oxlintrc.json
```

## 文档入口

| 文档 | 内容 |
|---|---|
| [AI_HANDOVER.md](./AI_HANDOVER.md) | **接手本项目的 AI 请先读这个** |
| [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) | 当前版本、已验收功能、已知问题、下一阶段计划 |
| [CHANGELOG.md](./CHANGELOG.md) | 版本历史与变更明细 |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | 协作与提交规范 |
| [docs/PROJECT_OVERVIEW.md](./docs/PROJECT_OVERVIEW.md) | 产品定位、学科/分类/模块结构、教学目标 |
| [docs/PRODUCT_ROADMAP.md](./docs/PRODUCT_ROADMAP.md) | 学科与模块规划（均未实现） |
| [docs/REGISTRY_GUIDE.md](./docs/REGISTRY_GUIDE.md) | **三层注册、路由与新增学科/模块接入步骤** |
| [docs/TECHNICAL_ARCHITECTURE.md](./docs/TECHNICAL_ARCHITECTURE.md) | 平台架构、数据流、动画机制 |
| [docs/PHYSICS_MODELS.md](./docs/PHYSICS_MODELS.md) | 物理公式、单位、正负约定、精度 |
| [docs/MODULE_GUIDE.md](./docs/MODULE_GUIDE.md) | 已开放模块的使用方法与代码入口 |
| [docs/UI_DESIGN.md](./docs/UI_DESIGN.md) | 界面规范、布局、响应式断点 |
| [docs/DEVELOPMENT_GUIDE.md](./docs/DEVELOPMENT_GUIDE.md) | 开发纪律与测试要求 |
| [docs/ACCEPTANCE_TESTS.md](./docs/ACCEPTANCE_TESTS.md) | 实际执行的测试与结果（含未测试项） |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | 构建、部署、SPA fallback、回滚 |

## 验收状态

- V2.0 模型全量回归：**32 / 32 通过**（真实 Chromium；V3 平台化后在新路径下重跑仍 32 / 32）。
- 注册中心自动化测试：**30 / 30 通过**；平台冒烟：**21 / 21 通过**；新增学科接入能力（testing / available）各 **15 / 15 通过**；校验拦截 **8 / 8 通过**。
- 模块 DOM 哈希与改造前完全一致，三视口像素差异 ≤ 48、最大通道差值 1/255（视觉等价）。
- 明细见 [docs/ACCEPTANCE_TESTS.md](./docs/ACCEPTANCE_TESTS.md)。

## 许可

暂未指定开源许可协议（LICENSE 文件待补充）。
