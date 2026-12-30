# 中学科学互动实验室

> Interactive Science Lab

一个面向中学生的**浏览器端科学交互实验平台**。通过可调参数、实时动画、实时读数与联动图像，帮助学生直观理解科学规律。

**当前版本：V4.0.0**（正式标签 `v4.0.0`；平台与全部已接入模块保持开放，可继续交互与测试）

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
│   ├── 运动学 kinematics（available）
│   │   ├── 匀变速直线运动 uniform-acceleration（available，v2.0.0）
│   │   ├── 分阶段变加速直线运动 piecewise-acceleration（available，v1.0.0，含汽车刹车情景）
│   │   ├── 双车追及与相遇 dual-car-chase（available，v1.0.0）
│   │   ├── 竖直运动 vertical-motion（available，v1.0.0）
│   │   ├── 小船渡河模型 motion-composition（available，v1.0.0）
│   │   └── 抛体运动模型 projectile-motion（available，v1.0.0）
│   ├── 力学 mechanics（planned）
│   ├── 电学 electricity（planned）
│   ├── 电磁学 electromagnetism（testing）
│   │   └── 匀强磁场中的带电粒子三维运动（测试版） charged-particle-3d（testing，v0.1.0）
│   ├── 光学 optics（planned）
│   ├── 热学与热力学 thermal（planned）
│   └── 实验探究 inquiry（available）→ 打点计时器实验 ticker-timer（testing，v1.0.0）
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

## 并行的两套学习入口（V4.0.0）

平台在三层注册之外新增独立的**教材知识视图** `src/textbook/`，与 `src/registry/` 完全分离：

- 第一层 `/`：只负责学科选择，教材不与学生物化等学科并列。
- 第二层 `/physics`：物理学科内部以**按教材学习（主要入口）**为主体，六册 2019 年人教版高中物理教材大卡片；分隔线下方为**按知识领域学习（次要入口）**，保留原有七大分类。
- 第三层 `/textbooks?volume=<id>`：册次直达该册去重模型卡片，不再逐级展示章节与知识主题目录；`/<categoryId>` 保持原有领域模型列表。
- 第四层：点击模型卡片进入原有模型页面；从教材进入时显示「← 返回必修第 X 册模型列表」，从知识领域进入时沿用原面包屑。

教材目录登记 **1 个版本、6 册、27 章、96 项 K/E 主题**（已核 36、已核·非独立节 2、已核·待教参 1、待核 57），以多对多映射关联现有 8 个模块，不复制模型、不新增平台注册层级、不修改教材既定概念关系。详见 [docs/中学科学互动实验室平台知识体系与模型组织规范 V1.0.md](./docs/中学科学互动实验室平台知识体系与模型组织规范 V1.0.md)。

## 路由规则

采用两级模块路径，URL 不含学科前缀，学科归属由注册层级决定：

| 路径 | 页面 |
|---|---|
| `/` | 主页（五个学科及状态） |
| `/physics` | 物理学科页（六册教材主入口 + 七大分类次入口） |
| `/textbooks` | 按教材学习（六册目录） |
| `/textbooks?volume=b1` | 必修第一册已有模型卡片列表（b1～b3、s1～s3 同理） |
| `/kinematics` | 运动学分类页（模块列表） |
| `/kinematics/uniform-acceleration` | 匀变速直线运动模块 |
| `/kinematics/piecewise-acceleration` | 分阶段变加速直线运动模块（含汽车刹车情景） |
| `/kinematics/dual-car-chase` | 双车追及与相遇模块 |
| `/kinematics/vertical-motion` | 竖直运动模块 |
| `/inquiry/ticker-timer` | 打点计时器实验模块（测试中，入口开放） |
| `/electromagnetism/charged-particle-3d` | 匀强磁场中的带电粒子三维运动（测试中，入口开放） |
| `/chemistry` 等 | 未开放学科说明页 |
| 其他 | 404 页面 |

因此未来化学模块可采用 `/chemistry/molecular-structure`、生物模块可采用 `/biology/cell-structure`。部署服务需支持 SPA History API fallback（见 [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md)）。

## 已开放模块

### 匀变速直线运动（v2.0.0）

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

### 其他已开放运动学模块

| 模块 | 版本 | 主要内容 |
|---|---|---|
| 分阶段变加速直线运动 | v1.0.0 | 三段恒加速度通用情景与「汽车刹车」情景（反应距离、制动距离、停车时间与总距离），三图联动 |
| 双车追及与相遇 | v1.0.0 | 两车独立初速度/加速度、追及与相遇关键时刻、临界接触与持续重合，三图联动 |
| 竖直运动 | v1.0.0 | 自由落体、竖直上抛、竖直下抛统一向上为正模型；观察区与 s-t / v-t / a-t 三图同步，展示最高点与落地时刻；iPad 横屏/竖屏与桌面响应式布局已通过实际体验测试 |

所有已接入模块均保持开放，不因正式归档锁定参数调节、播放动画或查看图像。两个 `testing` 模块——打点计时器实验（`inquiry / ticker-timer`，v1.0.0）与匀强磁场中的带电粒子三维运动（`electromagnetism / charged-particle-3d`，v0.1.0，基于 Three.js 0.188.0 与 `src/core/three/` 三维基础框架）——入口与实际操作开放，但在教材视图中均明确标注「测试中」，不计入正式可用模型统计。

尚未实现的具体实验模块见 [docs/PRODUCT_ROADMAP.md](./docs/PRODUCT_ROADMAP.md)。

## 技术栈

| 层 | 选型 | 版本 |
|---|---|---|
| 框架 | React | 19.3.1 |
| 路由 | React Router | 7.18.8 |
| 语言 | TypeScript | 7.1.2 |
| 构建 | Vite | 8.4.6 |
| 渲染 | Canvas 2D（无第三方图表库）；三维测试模块使用 Three.js | Three.js 0.188.0 |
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
│   ├── core/                 平台共享 UI、标签、Hook 与 three/ 三维基础框架
│   ├── textbook/             独立教材目录与多对多映射（data / mappings / validate / index / types）
│   └── modules/
│       ├── kinematics/        六个正式开放运动学模块（含原 V2.0 uniform-acceleration）
│       ├── electromagnetism/charged-particle-3d/  三维测试模块（testing）
│       └── inquiry/ticker-timer/  打点计时器实验（testing）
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
| [docs/中学科学互动实验室平台知识体系与模型组织规范 V1.0.md](./docs/中学科学互动实验室平台知识体系与模型组织规范 V1.0.md) | 教材知识主题、探究模式、模型准入与组织规范（V4.0.0 教材视图依据） |
| [docs/中学科学互动实验室现有运动学模型覆盖情况与后续建设建议 V1.0.md](./docs/中学科学互动实验室现有运动学模型覆盖情况与后续建设建议 V1.0.md) | 六模型教材覆盖审查与后续建设建议 |

## 验收状态（V3.6.0）

- 仓库全量自动化测试：**460 / 460 通过**（27 个测试脚本，含抛体运动物理核心 22 项、交互 15 项、多角度对比 10 项、布局与冻结 5 项、正式集成 9 项及全部既有模块专项）；`check:registry`、`tsc -b`、`vite build` 通过；lint 0 error、1 条既有历史警告（`uniform-acceleration/components/PresetBar.tsx:10`，未新增警告）。
- 浏览器回归（线上正式入口，模拟视口）：抛体运动正式入口 Chromium / WebKit 各 **42 / 42 通过**，阶段 B.1 原型回归各 **32 / 32**，阶段 B 原型回归各 **49 / 49**，覆盖 DPR 2 无残影、三角度对比与各自落地、五视口横竖屏布局及返回平台后其他模块回归。
- 真实设备体验：用户已在 iPad 上完成竖直运动、小船渡河模型与抛体运动模型正式入口实际体验测试，确认无问题；其他模块的完整真机验收尚未逐项完成，模拟视口结果不替代真机硬件验收。
- 明细见 [docs/ACCEPTANCE_TESTS.md](./docs/ACCEPTANCE_TESTS.md) 与 [CHANGELOG.md](./CHANGELOG.md)。

## 许可

暂未指定开源许可协议（LICENSE 文件待补充）。
