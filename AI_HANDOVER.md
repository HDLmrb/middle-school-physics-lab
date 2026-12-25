# AI 接力开发交接说明（AI_HANDOVER）

> 本文件专门写给**未来接手本项目的 AI 开发工具**（ChatGPT、Gemini、Claude、Codebuddy 等）。
> 目标：让你仅凭本仓库就能理解项目、跑起来、找到下一阶段任务，并且不破坏已验收功能。

## 一、接手流程（请严格按顺序）

1. 阅读 `README.md` —— 了解项目是什么、怎么跑、当前版本。
2. 阅读 `docs/PROJECT_OVERVIEW.md` —— 了解产品定位、教学目标、功能结构。
3. 阅读 `docs/TECHNICAL_ARCHITECTURE.md` —— 了解技术架构、数据流、动画机制、**各模块如何共享同一份仿真状态**。
4. 阅读 `docs/PHYSICS_MODELS.md` —— 了解已实现的物理公式、单位、正负方向约定、精度。
5. 阅读 `DEVELOPMENT_STATUS.md` —— 了解已完成并验收的功能、已知问题、尚未开发的内容、下一阶段计划。
6. 阅读 `docs/ACCEPTANCE_TESTS.md` —— 了解实际跑过哪些测试、结果如何、**哪些还没测**。
7. **核对代码与文档是否一致**：打开 `src/` 实际阅读关键文件（`physics.ts`、`simulation.ts`、`view.ts`、`App.tsx`、`draw/`），确认文档描述与代码相符。
8. **确认 Git 状态**（仓库：https://github.com/HDLmrb/middle-school-physics-lab ，公开，默认分支 `main`）：
   ```bash
   git status          # 是否有未提交修改
   git log --oneline | head -20
   git tag -l
   ```
9. 理解「已完成的功能」与「已知问题」后，再开始下一阶段任务。
10. 开发前阅读 `docs/DEVELOPMENT_GUIDE.md` 与 `docs/MODULE_GUIDE.md` 的开发规范。

## 二、必须遵守的原则

| 原则 | 说明 |
|---|---|
| **不要仅凭旧聊天记录推断项目状态** | 以 GitHub 最新代码与最新文档为准 |
| **文档与代码不一致时** | 先核实，再更新文档（或报告），不要假装一致 |
| **不得重复开发已经完成的功能** | 先看 `DEVELOPMENT_STATUS.md` 的「已完成并验收」 |
| **不得破坏已经验收的模块** | 任何改动后都要重跑回归（见第四节） |
| **不得重建项目、不得更换技术架构** | 保持 React + TypeScript + Vite |
| **不得擅自大规模重构** | 发现结构性问题先报告并给出方案 |
| **不得伪造测试结果** | 未测的写「未测试」，不写通过 |
| **不得绕过认证上传代码** | 需要用户授权 |

## 三、本项目的关键设计（改代码前务必理解）

1. **唯一物理源**：`src/physics.ts` 是全项目唯一允许出现物理公式的地方。动画、读数、标尺、三张图都从 `stateAt(params, t)` 与 `sampleSeries(params)` 取数。**不要在绘制代码或组件里再写一遍公式**。
2. **唯一仿真时钟**：`src/simulation.ts`。整个应用只有**一个** `requestAnimationFrame` 循环（在 `App.tsx` 的 `useEffect` 中，依赖数组为空）。播放/暂停只改 `sim.playing`，不新建循环。
3. **暂停冻结**：`advance()` 在 `playing=false` 时把 `lastTs` 置空，仿真时间不再增长；继续时从冻结值累加。
4. **高频状态用 ref**：仿真时钟、标尺范围、采样序列、读数 DOM 引用都在 `useRef`；实时读数直接写 DOM 的 `textContent`，避免每帧触发 React 重渲染。
5. **坐标映射统一**：`src/view.ts` 的 `screenX = originX + physicalX × scale`；标尺、小车尺寸、箭头共用同一 `scale`。
6. **参数应用策略**：参数变更后统一暂停并回到 t = 0（`applyParams`），以避免小车中途跳变。**这是刻意设计，不要改成「保持当前时间」**。
7. **不要给小车位置加 CSS transition** —— 这是 V1 故障的根因（见 `CHANGELOG.md` v1.1.0）。

## 四、回归验证清单（改动后必做）

```bash
pnpm install --frozen-lockfile
pnpm build          # 必须通过（含 tsc 类型检查）
pnpm lint           # 应为 0 error
pnpm dev            # 然后用真实浏览器测试
```

用浏览器（自动化或手动）至少确认：

- [ ] 点击播放后小车**连续移动**（不是暂停后才跳位置）
- [ ] 暂停后位置不变、不跳变；继续从原位置恢复；重置回到初始
- [ ] 物理数值正确（用例 A/B/C/D 见 `docs/ACCEPTANCE_TESTS.md`）
- [ ] 三张图像的指示线与追踪点同步；负值正确显示
- [ ] 小车位移与标尺读数对应；标尺不抖动
- [ ] 控制台无 error
- [ ] iPad 横屏 / 竖屏视口无横向溢出

## 五、当前可接手的工作

见 `DEVELOPMENT_STATUS.md` 的「下一阶段计划」。概要：

- **下一阶段（建议 v2.1.0）**：打点计时器虚拟实验（规划见 `docs/PRODUCT_ROADMAP.md`）。
- **待清理项**：`src/assets/` 与 `public/icons.svg` 为模板遗留、未被引用的资源（详见 `DEVELOPMENT_STATUS.md` 已知问题），需确认后再决定是否删除。
- **待办**：LICENSE 文件、验收脚本纳入仓库。

## 六、遇到问题怎么办

- 发现代码、文档或版本记录之间存在冲突 → **先报告，再处理**。
- 发现已验收功能被破坏 → 立即回滚到最近的稳定标签（`git checkout v2.0.0`）并报告。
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
| `docs/MODULE_GUIDE.md` | 新增模块的使用方法与代码入口 |
| `docs/TECHNICAL_ARCHITECTURE.md` | 架构或数据流变化 |
| `AI_HANDOVER.md` | 交接要点变化时 |
