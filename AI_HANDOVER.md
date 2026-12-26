# AI 接力开发交接说明（AI_HANDOVER）

> 本文件专门写给**未来接手本项目的 AI 开发工具**（ChatGPT、Gemini、Claude、Codebuddy 等）。
> 目标：让你仅凭本仓库就能理解项目、跑起来、找到下一阶段任务，并且不破坏已验收功能。

## 一、接手流程（请严格按顺序）

1. 阅读 `README.md` —— 了解平台是什么、怎么跑、当前版本与边界。
2. 阅读 `docs/PROJECT_OVERVIEW.md` —— 了解产品定位、三层结构、教学目标。
3. 阅读 `docs/REGISTRY_GUIDE.md` —— **了解学科 / 分类 / 模块三层注册、路由规则与接入步骤**。
4. 阅读 `docs/TECHNICAL_ARCHITECTURE.md` —— 了解平台架构、数据流、动画机制。
5. 阅读 `docs/PHYSICS_MODELS.md` —— 了解已实现模块的物理公式、单位、正负方向约定、精度。
6. 阅读 `DEVELOPMENT_STATUS.md` —— 了解已完成并验收的功能、已知问题、尚未开发的内容、下一阶段计划。
7. 阅读 `docs/ACCEPTANCE_TESTS.md` —— 了解实际跑过哪些测试、结果如何、**哪些还没测**。
8. **核对代码与文档是否一致**：打开 `src/` 实际阅读关键文件（`src/registry/*`、`src/app/*`、`src/pages/*`、模块目录下的 `physics.ts`、`simulation.ts`、`view.ts`、`App.tsx`、`draw/`）。
9. **确认 Git 状态**（仓库：https://github.com/HDLmrb/middle-school-physics-lab ，公开，默认分支 `main`）：
   ```bash
   git status          # 是否有未提交修改
   git log --oneline | head -20
   git tag -l
   ```
10. 理解「已完成的功能」与「已知问题」后，再开始下一阶段任务。
11. 开发前阅读 `docs/DEVELOPMENT_GUIDE.md`、`docs/MODULE_GUIDE.md` 与 `CONTRIBUTING.md`。

## 二、必须遵守的原则

| 原则 | 说明 |
|---|---|
| **不要仅凭旧聊天记录推断项目状态** | 以 GitHub 最新代码与最新文档为准 |
| **文档与代码不一致时** | 先核实，再更新文档（或报告），不要假装一致 |
| **不得重复开发已经完成的功能** | 先看 `DEVELOPMENT_STATUS.md` 的「已完成并验收」 |
| **不得破坏已经验收的模块** | 任何改动后都要重跑回归（见第四节） |
| **不得重建项目、不得更换技术架构** | 保持 React + TypeScript + Vite |
| **不得擅自大规模重构** | 发现结构性问题先报告并给出方案 |
| **三层注册不得硬编码** | 主页、学科页、分类页、模块页与面包屑全部从 `src/registry/index.ts` 取数 |
| **新增学科不影响现有学科** | 只追加注册数据与新模块代码，不修改物理学科数据与平台页面主体 |
| **模块样式隔离** | 平台样式统一 `pl-` 前缀；模块内裸元素选择器须收敛到模块根容器（如 `.app h1`） |
| **不得伪造测试结果** | 未测的写「未测试」，不写通过 |
| **不得绕过认证上传代码** | 需要用户授权 |

## 三、本项目的关键设计（改代码前务必理解）

### 3.1 平台层（v3.0.0）

1. **三层注册**：`src/registry/disciplines.ts` → `categories.ts`（`disciplineId`）→ `modules.ts`（`categoryId`）；`validate.ts` 在启动期与构建期校验引用完整、id 唯一、顶层命名空间互斥、路径归属一致与状态一致。
2. **两级路由**：`/:id` 解析学科页或分类页（学科与分类 id 互斥），`/:categoryId/:moduleId` 为模块页，其他为 404。URL 不含学科前缀，学科归属由注册层级反查。
3. **模块懒加载**：`ModuleMeta.loader` 指向模块入口，构建时生成独立分包；`available` 必须有 loader，`planned` 不得有 loader。
4. **平台边界**：纯本地、无后端、无账号系统、不存储用户数据；不含学生账号、学习进度、题库、在线测评与教学管理。

### 3.2 匀变速直线运动模块（v2.0.0，位于 `src/modules/kinematics/uniform-acceleration/`）

1. **唯一物理源**：`physics.ts` 是该模块唯一允许出现物理公式的地方。动画、读数、标尺、三张图都从 `stateAt(params, t)` 与 `sampleSeries(params)` 取数。**不要在绘制代码或组件里再写一遍公式**。
2. **唯一仿真时钟**：`simulation.ts`。整个应用只有**一个** `requestAnimationFrame` 循环（在 `App.tsx` 的 `useEffect` 中，依赖数组为空）。播放/暂停只改 `sim.playing`，不新建循环。
3. **暂停冻结**：`advance()` 在 `playing=false` 时把 `lastTs` 置空，仿真时间不再增长；继续时从冻结值累加。
4. **高频状态用 ref**：仿真时钟、标尺范围、采样序列、读数 DOM 引用都在 `useRef`；实时读数直接写 DOM 的 `textContent`，避免每帧触发 React 重渲染。
5. **坐标映射统一**：`view.ts` 的 `screenX = originX + physicalX × scale`；标尺、小车尺寸、箭头共用同一 `scale`。
6. **参数应用策略**：参数变更后统一暂停并回到 t = 0（`applyParams`），以避免小车中途跳变。**这是刻意设计，不要改成「保持当前时间」**。
7. **不要给小车位置加 CSS transition** —— 这是 V1 故障的根因（见 `CHANGELOG.md` v1.1.0）。

## 四、回归验证清单（改动后必做）

```bash
pnpm install --frozen-lockfile
pnpm check:registry    # 三层引用完整性校验（构建前自动执行）
pnpm test:registry     # 30 项注册中心与接入示例测试
pnpm lint              # 应为 0 error
pnpm build             # 校验 + 类型检查 + 生产构建
pnpm preview           # 生产预览（支持 SPA fallback）
```

用浏览器（自动化或手动）至少确认：

- [ ] 主页显示五个学科及状态；点击未开放学科进入统一说明页
- [ ] 物理学科页显示七大分类；运动学分类页显示匀变速直线运动模块
- [ ] 模块页 `/kinematics/uniform-acceleration` 直接访问与刷新正常；面包屑正确
- [ ] 不存在路径进入 404 页面；浏览器前进 / 后退正常
- [ ] 点击播放后小车**连续移动**（不是暂停后才跳位置）
- [ ] 暂停后位置不变、不跳变；继续从原位置恢复；重置回到初始
- [ ] 物理数值正确（用例 A/B/C/D 见 `docs/ACCEPTANCE_TESTS.md`）
- [ ] 三张图像的指示线与追踪点同步；负值正确显示
- [ ] 小车位移与标尺读数对应；标尺不抖动
- [ ] 控制台无 error
- [ ] iPad 横屏 / 竖屏视口无横向溢出

## 五、当前可接手的工作

见 `DEVELOPMENT_STATUS.md` 的「下一阶段计划」。概要：

- **物理学科下一个模块（建议 v2.1.0）**：打点计时器虚拟实验（规划见 `docs/PRODUCT_ROADMAP.md`）。
- **待清理项**：`src/assets/` 与 `public/icons.svg` 为模板遗留、未被引用的资源（详见 `DEVELOPMENT_STATUS.md` 已知问题），需确认后再决定是否删除。
- **待办**：LICENSE 文件；验收脚本纳入仓库。

## 六、遇到问题怎么办

- 发现代码、文档或版本记录之间存在冲突 → **先报告，再处理**。
- 发现已验收功能被破坏 → 立即回滚到最近的稳定标签（`git checkout v2.0.0` 或 `git checkout 8328a00`）并报告。
- 需要新增学科、分类或模块 → 先按 `docs/REGISTRY_GUIDE.md` 登记并运行 `pnpm check:registry && pnpm test:registry`。
- 需要新增物理模型 → 先在 `docs/PHYSICS_MODELS.md` 登记，再写代码。
- 不确定某功能是否已实现 → 查 `DEVELOPMENT_STATUS.md` 与 `docs/ACCEPTANCE_TESTS.md`，再核对代码。

## 七、文档维护责任

每完成一个阶段，必须同步更新：

| 文件 | 更新内容 |
|---|---|
| `CHANGELOG.md` | 本次变更明细与版本号 |
| `DEVELOPMENT_STATUS.md` | 已完成/未验收/已知问题/下一阶段/最近更新 |
| `docs/ACCEPTANCE_TESTS.md` | 新增测试项与实际结果（含未测试项） |
| `docs/PHYSICS_MODELS.md` | 新增或修改的物理模型 |
| `docs/REGISTRY_GUIDE.md` | 三层注册规则或接入流程变化 |
| `docs/MODULE_GUIDE.md` | 新增模块的使用方法与代码入口 |
| `docs/TECHNICAL_ARCHITECTURE.md` | 架构或数据流变化 |
| `docs/DEPLOYMENT_GUIDE.md` | 部署方式与回退变化 |
| `AI_HANDOVER.md` | 交接要点变化时 |
