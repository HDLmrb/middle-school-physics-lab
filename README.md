# 中学物理互动实验室

> Interactive Physics Laboratory for Middle School and High School Students

一个面向中学生的**浏览器端物理交互实验平台**。通过可调参数、实时动画、实时物理量读数与联动图像，帮助学生直观理解物理规律。

**当前版本：v2.0.0**（已验收）

仓库地址：https://github.com/HDLmrb/middle-school-physics-lab （公开，默认分支 `main`）

在线演示：https://a5e41e3fa4a144ebc.app.workbuddy.host/?sharecode=IJTCBJ2HCR

---

## 项目目标

- 让学生通过**动手调节参数**（初速度、加速度、实验时间），直观观察小车运动；
- 同时理解**位移、速度、加速度随时间变化的规律**，并读懂 s-t、v-t、a-t 图像；
- 建立一个**可扩展**的实验平台，后续逐步增加运动学、力学、电学等实验模块。

核心原则：**动画、数值、标尺和图像使用同一套物理计算数据**，不允许各自独立计算。

## 当前已实现的功能

模块：**匀变速直线运动**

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

**尚未实现**：打点计时器、自由落体、竖直上抛、牛顿运动定律、斜面、碰撞与动量、电路、欧姆定律、电磁现象，以及教学解释（切线斜率、有向面积文字说明）与探索/演示模式。详见 `docs/PRODUCT_ROADMAP.md`。

## 技术栈

| 层 | 选型 | 实际版本 |
|---|---|---|
| 框架 | React | 19.3.1 |
| 语言 | TypeScript | 7.1.2 |
| 构建 | Vite | 8.4.6 |
| 渲染 | Canvas 2D（无第三方图表库） | — |
| 动画 | requestAnimationFrame（单一循环） | — |
| 包管理 | pnpm（保留 `pnpm-lock.yaml`） | 12.16.1 |
| 静态检查 | oxlint | 1.98.x |

无后端、无数据库、无账号系统、不存储用户数据。

## 快速开始

环境要求：Node.js `^20.19.0 || >=22.12.0`（Vite 8 的要求），pnpm。

```bash
# 克隆仓库
git clone https://github.com/HDLmrb/middle-school-physics-lab.git
cd middle-school-physics-lab

# 安装依赖（按 lockfile 精确安装）
pnpm install --frozen-lockfile

# 启动开发服务器
pnpm dev            # 默认 http://localhost:5173

# 生产构建（含 TypeScript 类型检查）
pnpm build          # 产物在 dist/

# 预览生产构建
pnpm preview

# 静态检查
pnpm lint
```

## 项目结构

```
├── README.md                 本文件
├── AI_HANDOVER.md            AI 接力开发交接说明
├── DEVELOPMENT_STATUS.md     当前开发状态（动态进度）
├── CHANGELOG.md              版本变更记录
├── CONTRIBUTING.md           贡献与协作说明
├── docs/                     详细技术文档
├── public/                   静态资源
├── src/
│   ├── physics.ts            唯一物理计算来源
│   ├── simulation.ts         统一仿真时钟
│   ├── view.ts               标尺范围与坐标映射
│   ├── draw/stage.ts         轨道 Canvas 绘制
│   ├── draw/charts.ts        s-t / v-t / a-t 绘制
│   ├── components/           参数控件、预设条
│   ├── App.tsx               页面与唯一动画循环
│   └── App.css / index.css   样式
├── index.html
├── package.json
├── pnpm-lock.yaml
└── vite.config.ts
```

## 文档入口

| 文档 | 内容 |
|---|---|
| [AI_HANDOVER.md](./AI_HANDOVER.md) | **接手本项目的 AI 请先读这个** |
| [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) | 当前版本、已验收功能、已知问题、下一阶段计划 |
| [CHANGELOG.md](./CHANGELOG.md) | 版本历史与变更明细 |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | 协作与提交规范 |
| [docs/PROJECT_OVERVIEW.md](./docs/PROJECT_OVERVIEW.md) | 产品定位、教学目标、功能结构 |
| [docs/PRODUCT_ROADMAP.md](./docs/PRODUCT_ROADMAP.md) | 未来模块规划（均未实现） |
| [docs/TECHNICAL_ARCHITECTURE.md](./docs/TECHNICAL_ARCHITECTURE.md) | 技术架构、数据流、动画机制 |
| [docs/PHYSICS_MODELS.md](./docs/PHYSICS_MODELS.md) | 物理公式、单位、正负约定、精度 |
| [docs/MODULE_GUIDE.md](./docs/MODULE_GUIDE.md) | 模块使用方法与代码入口、新模块开发规范 |
| [docs/UI_DESIGN.md](./docs/UI_DESIGN.md) | 界面规范、布局、响应式断点 |
| [docs/DEVELOPMENT_GUIDE.md](./docs/DEVELOPMENT_GUIDE.md) | 开发纪律与测试要求 |
| [docs/ACCEPTANCE_TESTS.md](./docs/ACCEPTANCE_TESTS.md) | 实际执行的测试与结果（含未测试项） |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | 构建、部署、回滚 |

## 验收状态

v2.0.0 归档前在真实 Chromium 中完成全量回归：**32 / 32 项通过**（物理计算 A/B/C/D、连续动画、暂停/继续/重置、标尺与比例、三图联动、参数输入、iPad 适配、控制台错误、生产构建）。

测试明细与未测试项见 [docs/ACCEPTANCE_TESTS.md](./docs/ACCEPTANCE_TESTS.md)。

## 许可

暂未指定开源许可协议（LICENSE 文件待补充）。
