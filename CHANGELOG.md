# 版本变更记录（CHANGELOG）

本文件记录**真实发生**的版本历史。尚未完成的功能不得写入。

版本号与 Git 标签对应关系：

| 版本 | 标签 | 提交 | 日期 |
|---|---|---|---|
| 1.0.0 | `v1.0.0` | `ea2bc97` | 2026-12-25 |
| 1.1.0 | `v1.1.0` | `8668c2b` | 2026-12-25 |
| 2.0.0 | `v2.0.0` | `bcd549f` + 归档文档提交 | 2026-12-25 |
| 3.0.0 | `v3.0.0` | `faa32db`（线上部署与最终验收） | 2026-12-26 |
| 3.1.0 | `v3.1.0` | `3afc2cf` | 2026-12-26 |
| 3.2.0 | `v3.2.0` | `cfc4dd3` | 2026-12-27 |
| 3.3.0 | `v3.3.0` | `ba75b96` | 2026-12-27 |
| 3.4.0 | `v3.4.0` | `git rev-parse v3.4.0`（本版本归档提交） | 2026-12-27 |
| 3.5.0 | `v3.5.0` | `5132ea5`（小船渡河模型正式归档） | 2026-12-27 |
| 3.6.0 | `v3.6.0` | `git rev-parse v3.6.0`（本版本归档提交） | 2026-12-27 |
| 4.0.0 | `v4.0.0` | `git rev-parse v4.0.0`（本版本归档提交） | 2026-12-30 |

> **标签命名说明（历史遗留）**：仓库中另有一个标签 `v1.0-stable`，它是在 V2.0 开发前为备份稳定版本而创建的，实际指向 `8668c2b`（即 **v1.1.0** 内容，已包含连续动画修复），并非 v1.0.0。为避免混淆，本项目正式版本标签为 `v1.0.0` / `v1.1.0` / `v2.0.0`；`v1.0-stable` 保留作为历史备份标记，不再使用。

---

## [4.0.0] - 2026-12-30（教材导航体系、物理学科层级修正与三维技术基础正式归档）

平台版本 V4.0.0。本次将此前工作区保留的三维技术基础与测试模型、教材知识体系与教材学习入口、以及 V1.1/V1.2 导航层级调整全部正式纳入版本。**未开发新模型，未改变任何已有模型的物理核心、教学交互、ID、路由、版本或 available/testing 状态；不创建 GitHub Release，不进行正式生产部署。**

### 变更

- **教材知识体系（独立视图）**：新增 `src/textbook/`（`types.ts`、`data.ts`、`mappings.ts`、`validate.ts`、`index.ts`），按《平台知识体系与模型组织规范 V1.0》§2–§3 登记 2019 年人教版高中物理 **1 版本、6 册、27 章、96 项 K/E 主题**（已核 36、已核·非独立节 2、已核·待教参 1、待核 57），保留全部核实状态与非独立节备注；与 `src/registry/` 三层注册完全分离，不新增平台注册层，不改 `validateRegistry`。
- **多对多映射**：现有 8 个模块全部纳入教材映射。6 个 `available` 运动学模型作为正式入口；`ticker-timer`（E1-01 S1 完整支持、E1-04 S2 部分支持）独立归为实验专题（测试中）；`charged-particle-3d`（S2-02 部分支持、S2-03 最小验证级）为测试中互动模型，均不计入正式可用模型统计。
- **学生端双入口与层级修正（V1.0→V1.1→V1.2 最终态）**：`/` 首页只负责学科选择；`/physics` 物理学科内部以「按教材学习 · 主要入口」六册大卡片为主体，分隔线下为「按知识领域学习 · 次要入口」原有七大分类；`/textbooks?volume=<id>` 册次直达该册去重模型卡片，不展示章节与知识主题目录；`ModulePage.tsx` 通过安全站内 `location.state` 显示教材返回上下文，领域来源与直接访问沿用原面包屑。`TopLevelPage.tsx` 接入保留路径 `/textbooks`，`PlatformApp.tsx`、`PlatformLayout.tsx`、`Breadcrumbs.tsx` 与 28 项冻结文件未改。
- **三维技术基础与测试模型（此前工作区保留成果正式入库）**：`src/core/three/`（Scene3D、Stage、OrbitControl、primitives、resource-tracker、types）、`src/modules/electromagnetism/charged-particle-3d/`（Three.js 0.188.0，`F=q(v×B)`）、`src/registry/modules.ts` 新增 `charged-particle-3d`（`testing / 0.1.0`）、`src/registry/categories.ts` 电磁学分类 `planned→testing`、`package.json` / `pnpm-lock.yaml` 新增 `three@0.188.0` 与 `@types/three@0.188.0`；同步测试断言 7→8 模块。
- **文档与证据**：新增规范、覆盖审查、教材导航 V1.0/V1.1 实施、V1.2 层级修正与本次正式归档报告，以及 `docs/screenshots/` 页面截图；同步更新 `README.md`、`CHANGELOG.md`、`DEVELOPMENT_STATUS.md`。

### 验收

- 全量自动化测试 **519 / 519 通过**（31 个测试脚本，含教材 22 项、三维基础与三维模型、打点计时器、全部运动学模型、28 项冻结 SHA256）；`check:registry`、TypeScript（`tsconfig.app.json` / `tsconfig.node.json`）、生产构建通过；`oxlint` 0 error、1 条既有历史警告（`PresetBar.tsx:10`）。
- 正式入口浏览器回归：Chromium 与 WebKit 各 **14 条路径 × 2 种 iPad 视口 + 教材主链路**全通过，无横向溢出与页面错误；真机 iPad Safari 仍需用户实机验收，模拟视口结果不替代真机验收。
- 开放状态：运动学 6 个模块 `available`；打点计时器实验 `testing / 1.0.0` 与带电粒子三维运动 `testing / 0.1.0` 入口开放并明确标注「测试中」。

---

## [3.6.0] - 2026-12-27（抛体运动模型正式归档）

平台版本 V3.6.0。用户在 iPad 上完成抛体运动模型阶段 C 正式平台入口实机验收并确认无问题后，批准将模块由 `testing` 转为 `available` 并完成正式归档。**本次仅归档抛体运动模型，不创建 GitHub Release，不启动下一模型，不修改其他模块状态、功能与视觉设计。**

> 衔接说明：V3.5.0（标签 `v3.5.0`，提交 `5132ea5`）已归档「小船渡河模型」`available / 1.0.0` 与 `src/core/kinematics2d/` 公共二维运动核心；该版本归档提交仅含源码与测试，本次同步补齐版本记录与归档文档。

### 变更

- `src/registry/modules.ts`：`projectile-motion` 由 `testing / 1.0.0` 升级为 `available / 1.0.0`；模块名称「抛体运动模型」、ID、分类 `kinematics`、路由 `/kinematics/projectile-motion`、简介与懒加载入口保持不变；其他模块状态、版本、路由与功能不变。
- 正式纳入仓库的抛体运动模块源码：`src/modules/kinematics/projectile-motion/` 下 9 个文件（物理核心 `physics.ts`、交互控制器 `controller.ts`、`App.tsx`、`App.css`、`preview.tsx`、绘图 `draw/{stage,components,chart}.ts` 与 `components/ParamField.tsx`），以及独立开发原型入口 `projectile-prototype.html`。正式页面 eyebrow 为「中学科学互动实验室 · 运动学 · 抛体运动模型」，不含 prototype / 原型 / 开发测试用语。
- 纳入 5 个专项测试脚本：`scripts/projectile-motion.test.mjs`（阶段 A 物理核心 22 项）、`scripts/projectile-motion-ui.test.mjs`（阶段 B 交互 15 项）、`scripts/projectile-motion-compare.test.mjs`（阶段 B.1 多角度对比 10 项）、`scripts/projectile-motion-layout.test.mjs`（布局与冻结保护 5 项）、`scripts/projectile-motion-integration.test.mjs`（阶段 C 正式集成 9 项）。
- 同步测试断言：`scripts/registry.test.mjs`、`scripts/ticker-f4.test.mjs`、`scripts/projectile-motion-layout.test.mjs`、`scripts/projectile-motion-integration.test.mjs` 中抛体运动状态断言由 `testing` 同步为 `available`；模块数量断言（运动学 6、全局 7）与阶段 C 保持一致，无删除测试或降低断言标准。
- 版本与归档文档同步：`README.md`、`CHANGELOG.md`、`DEVELOPMENT_STATUS.md`。

### 验收

- 全量自动化测试 **460 / 460 通过**（27 个测试脚本）；`check:registry`、`tsc -b`、`vite build` 通过；lint 0 error、1 条既有历史警告（`uniform-acceleration/components/PresetBar.tsx:10`，`react(only-export-components)`，未新增警告）。
- 物理核心 `physics.ts` 与阶段 A 专项测试 SHA256 完全冻结；阶段 B/B.1 控制器、绘制与样式逐字节保持不变。
- 线上正式入口 Chromium / WebKit **模拟视口**回归各 **42 / 42** 通过，阶段 B.1 原型回归各 **32 / 32**、阶段 B 原型回归各 **49 / 49** 通过；真实 iPad 实机验收由用户完成并确认无问题（模拟视口结果不替代真机验收）。
- 开放状态：运动学 6 个模块（匀变速直线运动、分阶段变加速直线运动、双车追及与相遇、竖直运动、小船渡河模型、抛体运动模型）均为 `available`；打点计时器实验维持 `testing`，入口与实验交互均开放。

---

## [3.4.0] - 2026-12-27（竖直运动模块正式归档）

平台版本 V3.4.0。用户在 iPad 上完成竖直运动模块实际体验测试、确认未发现问题后，批准该模块正式归档。**本次仅归档竖直运动，不启动二维运动开发，不锁定任何模块。**

### 变更

- `src/registry/modules.ts`：`vertical-motion` 由 `testing / 0.1.0` 升级为 `available / 1.0.0`；其余模块状态、版本、路由与功能保持不变。
- 竖直运动模块正式纳入仓库：`physics.ts`、`simulation.ts`、`App.tsx`、`App.css`、`draw/stage.ts`、`draw/charts.ts`、`components/ParamField.tsx` 及专项测试 `scripts/vertical-motion.test.mjs`。
- 保持已通过实际测试的布局：左侧竖向观察区、右侧 s-t / v-t / a-t 三图纵排、下方读数与控制/参数区，以及小屏响应式适配；未改动物理模型与界面结构。
- 同步测试断言：`scripts/registry.test.mjs` 新增竖直运动正式可用断言；`scripts/ticker-f4.test.mjs` 更新运动学模块状态与版本断言（全部 `available`、保留匀变速 `2.0.0`）。
- 同步说明文档：`README.md`、`CHANGELOG.md`、`DEVELOPMENT_STATUS.md`、`docs/PHYSICS_MODELS.md`。

### 验收

- 全量自动化测试 **345 / 345 通过**（20 个脚本）；`check:registry`、`tsc -b`、`vite build` 通过；lint 0 error、1 条既有警告。
- 线上地址 Chromium 模拟视口 **61 / 61 通过**，WebKit 27.2 模拟视口 **22 / 22 通过**；真实 iPad 体验由用户完成并确认无问题（仅限竖直运动模块）。
- 全部模块保持开放：匀变速直线运动、分阶段变加速直线运动（含汽车刹车）、双车追及与相遇、竖直运动为 `available`；打点计时器维持 `testing`，入口与实验交互均开放。

---

## [3.0.0] - 2026-12-26（实现完成，标签待最终验收后创建）

平台化 V3.0.0：从单页单模块升级为**中学科学互动实验室（Interactive Science Lab）**。物理为第一个接入学科；化学、生物、地理、天文登记为 `planned`，不开发具体功能。V2.0 匀变速直线运动模型未重写、物理计算与交互行为未改动。

### 新增

- **三层注册中心**：`src/registry/` 下学科（`disciplines.ts`）→ 分类（`categories.ts`，`disciplineId`）→ 模块（`modules.ts`，`categoryId`）独立注册；`validate.ts` 在启动期与构建期校验引用完整、id 唯一、顶层命名空间互斥、路径归属一致与状态一致。
- **平台外壳与两级路由**：`react-router-dom` 7.18.8；`/` 主页、`/:id` 学科页或分类页、`/:categoryId/:moduleId` 模块页、`*` 404。URL 不含学科前缀，学科归属由注册层级反查。
- **注册驱动页面**：`src/pages/`（主页、学科页、分类页、模块宿主、未开放说明页、404）与 `src/core/`（面包屑、状态徽标、入口卡片、文档标题 Hook），全部从注册数据生成，无硬编码。
- **构建前校验与自动化测试**：`scripts/check-registry.mjs`（接入 `pnpm build` 前置）、`scripts/registry.test.mjs`（`node --test`，零新增测试依赖）与 `docs/REGISTRY_GUIDE.md`。
- **分层样式**：平台样式 `src/app/platform.css` 统一 `pl-` 前缀。

### 变更

- 平台名称统一为「中学科学互动实验室 / Interactive Science Lab」，`index.html` 标题与全部文档同步。
- `git mv` 将 V2.0 模型 9 个文件整体迁移至 `src/modules/kinematics/uniform-acceleration/`，保留文件历史；模块 loader 指向新入口并生成独立懒加载分包。
- `App.css` 两处裸 `h1` 选择器收敛为 `.app h1`（含 820px 媒体查询内规则），避免污染平台页面；视觉与 DOM 零变化。
- `package.json` 版本设为 `3.0.0`；新增 `check:registry`、`test:registry` 脚本。

### 验收

- 注册中心自动化测试 30 / 30；平台冒烟 21 / 21；V2.0 全量回归 32 / 32；新增学科接入能力（testing / available）各 15 / 15；变异拦截 8 / 8；三视口模块 DOM 哈希与尺寸与改造前一致，像素差 ≤ 48、最大通道差值 1/255；lint 0 error、1 条既有警告；生产构建通过。
- 线上生产环境最终验收：平台层 26 / 26、V2.0 模型 32 / 32 全部通过；线上服务采用 `vite preview` 提供 SPA History API fallback，沿用原分享链接。
- 明细见 `docs/ACCEPTANCE_TESTS.md` 与 `docs/DEPLOYMENT_GUIDE.md`。

### 明确不做

不新增物理模型、不开发化学/生物/地理/天文具体功能、不包含学生账号 / 学习进度 / 题库 / 在线测评 / 教学管理；暂不创建 `v3.0.0` 标签。

---

## [未发布] - 2026-12-25

仅文档同步，**未改动任何源代码**，不影响已验收功能。发布 GitHub 后据实测结果更新过期描述。

### 变更

- `README.md`：补充仓库地址与克隆命令。
- `AI_HANDOVER.md`：补充仓库地址与默认分支 `main`；移除「GitHub 上传」待办。
- `DEVELOPMENT_STATUS.md`：GitHub 仓库状态由「尚未上传」改为已上传；已知问题与下一阶段计划同步更新。
- `docs/ACCEPTANCE_TESTS.md`：新增「GitHub 克隆后重新构建」与「克隆版浏览器冒烟」两项实测结果（均通过），并从「未测试项」中移除。

> 说明：`v2.0.0` 标签指向 `5c63168`；本次文档同步提交在其之后，仓库 `main` 分支比该标签领先 1 个仅含文档的提交。

---

## [2.0.0] - 2026-12-25

V2.0 核心交互与三图联动优化。在 v1.1.0 基础上渐进扩展，未更换技术架构，未破坏已验收的连续动画能力。

### 新增

- **自适应标尺**：显示范围按参数与运动预测自动确定（含零点与折返点），刻度间隔自动取 1/2/5×10ⁿ；支持正方向与负方向；参数变化时平滑过渡，运动过程中不抖动。
- **统一比例映射**：标尺、轨道、小车尺寸、位移箭头、速度箭头共用同一 `scale`（`screenX = originX + physicalX × scale`）；小车尺寸随标尺缩放并夹取 [56, 160] px。
- **速度箭头**：实时显示当前速度方向与大小（按统一比例），此前版本未实现。
- **参数数值输入框**：v₀、a、T 三个参数均为「滑块 + 数值输入框」双向同步；支持负数与小数；输入校验；暂存值与已应用值分离（输入过程中不重启动画）。
- **s-t / v-t / a-t 三图联动**：三张图共用同一份采样数据与同一仿真时间；含当前时刻指示线与追踪点；纵轴始终包含零轴，负值正确显示；v-t 保留有向面积填充。
- **统一实时物理量**：仿真时间 t、初速度 v₀、当前速度 v、当前位移 s、当前加速度 a、累计路程（与位移分开显示）。
- **单步控制**：后退 / 前进 0.1 s。
- **指定时间跳转**：输入时间后跳转并暂停，带范围与格式校验。
- **仿真倍速**：0.5× / 1× / 2×。
- **典型实验预设**：匀速直线运动、从静止开始匀加速、有初速度的匀加速、匀减速直线运动、减速至零后反向。
- **运动状态提示**：按参数说明当前运动性质（含折返时刻）与末速度、总位移。
- **iPad 适配**：响应式布局与触屏尺寸（控件 ≥ 44 px、输入框 16 px）。

### 变更

- 物理计算集中到 `src/physics.ts`（唯一公式来源），新增累计路程、折返点、采样序列、刻度工具。
- 仿真时钟独立为 `src/simulation.ts`。
- 标尺范围与坐标映射独立为 `src/view.ts`。
- 绘制层拆分为 `src/draw/stage.ts`（轨道）与 `src/draw/charts.ts`（三图）。
- 参数控件抽为 `src/components/ParamControl.tsx`，预设抽为 `src/components/PresetBar.tsx`。
- 轨道改为整行布局，像素比例提升。
- 布局改为单列纵向堆叠（运动轨道 → 实验参数 → 图像联动）。
- `package.json` 版本号由 `0.0.0` 设为 `2.0.0`。
- 删除 `src/draw.ts`（已被 `draw/stage.ts` 与 `draw/charts.ts` 替代）与 `src/counter.ts`（模板遗留，无引用）。

### 修复

- 参数输入框失焦提交时，错误提示被同步 effect 清除（`ParamControl.tsx` 改用 `appliedRef` 比对，仅在已应用值真正变化时同步显示）。
- 轨道上「起点 x=0」文字被路面覆盖（调整绘制顺序）。

### 验收

归档前全量回归 **32 / 32 通过**（真实 Chromium），明细见 `docs/ACCEPTANCE_TESTS.md`。

---

## [1.1.0] - 2026-12-25

连续动画修复。

### 问题

点击播放后，时间、速度、位移数值持续变化，但小车不连续移动；点击暂停后小车才突然跳到当前位移位置。

### 根因

1. 小车位置写成 CSS `left` 并挂了 `transition: left 40ms linear`。每帧 React 重设目标值，transition 每帧被重启，屏幕实际位置始终落后于物理状态；暂停后不再有新目标，transition 才走完，于是出现「暂停才跳到位」。
2. 仿真时间存放在 React state，每帧触发整棵树重渲染（含 SVG 图像全量重算）。
3. 轨道像素比例过小（约 1.0 px/m），起步阶段位移不明显。

### 变更

- 渲染层由 DOM + CSS transition 改为 **Canvas 绘制**。
- 改为**单一 `requestAnimationFrame` 循环**；仿真时间放入 `useRef`；暂停时冻结仿真时间，继续时从冻结值累加。
- 实时读数通过 ref 直接写 DOM，避免每帧 React 重渲染。
- 轨道占满整行，提升像素比例。
- 新增速度箭头。

### 验收

A–I 共 14 项在真实 Chromium 中通过（连续运动、暂停不跳变、继续、重置、a=0 匀速、正加速度、负加速度反向、快速连点无多循环、改参数重开）。

---

## [1.0.0] - 2026-12-25

初始版本：匀变速直线运动交互实验。

### 新增

- React + TypeScript + Vite 项目骨架。
- 初速度、加速度、时间三个参数滑块。
- 小车动画（DOM 元素 + CSS 定位）。
- 播放 / 暂停 / 重置、0.5×/1×/2× 倍速。
- 实时读数（时间、速度、位移）与 v-t 图像。

### 已知缺陷（已在 v1.1.0 修复）

- 小车不连续移动，暂停后才跳到当前位置。
