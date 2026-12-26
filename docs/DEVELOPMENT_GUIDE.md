# 开发指南（DEVELOPMENT_GUIDE）

> 面向后续接手本项目的开发者（包括 AI 开发工具）。
> 这些规则来自本项目的真实开发经验，违反其中任何一条都可能导致已验收功能回退。

## 一、开始之前

1. **先读文档，再动代码**。至少读完：`README.md` → `docs/PROJECT_OVERVIEW.md` → `docs/REGISTRY_GUIDE.md` → `docs/TECHNICAL_ARCHITECTURE.md` → `docs/PHYSICS_MODELS.md` → `DEVELOPMENT_STATUS.md` → `docs/ACCEPTANCE_TESTS.md`。接手流程详见 `AI_HANDOVER.md`。
2. **检查 Git 工作区**：先执行 `git status`，确认是否有未提交修改；执行 `git log --oneline | head` 了解最近提交。
3. **以仓库最新代码与文档为准**，不要凭旧聊天记录推断项目状态。
4. **发现文档与代码不一致时**：先核实，再更新文档（或报告），不要假装一致。

## 二、禁止事项

| 禁止 | 原因 |
|---|---|
| 随意重建项目 | 会丢失 Git 历史与已验收行为 |
| 随意更换技术架构（React + TypeScript + Vite） | 项目约束，禁止更换 |
| 破坏已验收功能 | 见 `DEVELOPMENT_STATUS.md` 的「已完成并验收」 |
| 在页面组件中硬编码学科、分类或模块 | 违反三层注册驱动原则，新增学科将出现展示遗漏 |
| 新增内容后不跑 `pnpm check:registry` | 悬空引用或跨学科错误归属会破坏平台 |
| 在动画/图表组件里重复实现物理公式 | 违反「唯一物理源」原则，会导致数值不一致 |
| 引入第二个 `requestAnimationFrame` 循环 | 会造成多重循环、速度成倍加快 |
| 每帧 `setState` 触发整树重渲染 | 会拖慢渲染、造成动画卡顿 |
| 为了「代码整洁」大规模重构稳定代码 | 归档与迭代阶段禁止 |
| 未经授权上传代码或绕过认证 | 涉及安全与权限 |
| 提交密钥、Token、`.env`、证书 | `.gitignore` 已忽略，仍需人工确认 |
| 伪造测试结果 | 违反验收纪律 |

## 三、修改流程

1. **先备份 / 建提交点**：重要修改前先 `git commit` 当前状态，或打标签。
2. **小步修改**：一次只改一个模块，改完立即验证。
3. **每完成一个核心模块就做浏览器实际测试**，不要攒到最后。
4. **修改后必须执行注册校验与生产构建**：`pnpm check:registry && pnpm test:registry && pnpm build`（含 `tsc -b` 类型检查）。
5. **同步更新文档**：`CHANGELOG.md`、`DEVELOPMENT_STATUS.md`、`docs/ACCEPTANCE_TESTS.md`，必要时更新 `AI_HANDOVER.md`、`docs/REGISTRY_GUIDE.md` 与相关技术文档。

## 四、必须测试的内容

任何改动后至少验证：

| 类别 | 必测项 |
|---|---|
| 三层注册 | `pnpm check:registry` 与 `pnpm test:registry` 通过；主页 / 学科页 / 分类页 / 模块页 / 未开放页 / 404 与面包屑正确 |
| 路由与深链接 | 模块页直接访问与刷新正常；浏览器前进 / 后退正常 |
| 物理计算 | 提供可复核的测试数据（参数 → 预期值 → 实测值），至少覆盖正/负/零参数与折返情形 |
| 动画 | 点击播放后小车连续移动；暂停不跳变；继续从原位置；重置回到初始 |
| 同步 | 读数、小车位置、标尺、三张图像使用同一仿真时间 |
| 控制台 | `pageerror` 与 `console.error` 均为空 |
| 构建 | `pnpm build` 通过 |
| 适配 | iPad 横屏与竖屏视口无横向溢出、控件不重叠 |

**不能只凭代码审查或 HTTP 200 宣布功能通过**，必须用真实浏览器操作验证。

## 五、物理计算规范

1. 所有公式集中在模块目录内的 `physics.ts`（如 `src/modules/kinematics/uniform-acceleration/physics.ts`），并在 `docs/PHYSICS_MODELS.md` 登记。
2. 明确记录：物理量定义、单位、正负方向约定、初始条件、精度、位移与路程的区别、负值处理、图像数据来源。
3. 物理量必须由解析公式按当前仿真时间计算，**不要逐帧积分累加**（避免长时间运行漂移）。
4. 显示精度统一（读数 `toFixed(2)`），计算过程不做中间舍入。

## 六、动画与状态规范

1. **单一 rAF 循环**：整个应用只有一个 `requestAnimationFrame` 循环，组件挂载时启动、卸载时 `cancelAnimationFrame`。
2. **仿真时间与动画时间分离**：暂停时必须冻结仿真时间（把 `lastTs` 置空），继续时从冻结值累加。
3. **高频状态用 `useRef`**：仿真时钟、标尺范围、采样序列、读数 DOM 引用。
4. **每帧绘制**：小车位置每一帧都由当前位移重新计算（`screenX = originX + displacement × scale`），禁止只在暂停或结束时更新位置。
5. **不要给小车位置加 CSS transition**：这是 V1 故障的根因（详见 `CHANGELOG.md` v1.1.0）。
6. **坐标映射统一**：标尺、轨道、小车尺寸、箭头使用同一 `scale`；小车尺寸需夹取上下限。

## 七、参数与交互规范

1. 滑块与数值输入框双向同步；输入框支持负数与小数。
2. **暂存值与已应用值分离**：输入过程中不应用参数（不重启动画），确认（失焦 / Enter / 点击应用）后统一应用。
3. 允许输入过程中的临时空值与未完成写法（如 `-`、`3.`），不得在输入时立即重置为默认值。
4. 参数应用后必须统一更新动画、读数、标尺与三张图像，且**不得让小车中途跳变**（当前策略：暂停并回到 t = 0）。
5. 触屏友好：按钮与输入框最小高度 44 px，输入框字号 ≥ 16 px，核心功能不依赖 hover。

## 八、发现问题时

- **先报告，再处理**：说明问题现象、复现步骤、根因分析与修改方案。
- **不要擅自大规模重构**：结构性问题的方案需先得到确认。
- **不要用「暂停时强制刷新」之类手段掩盖问题**，必须找到真正原因。
- 确认后在 `DEVELOPMENT_STATUS.md` 的「已知问题」中登记，修复后更新状态。

## 九、提交与版本

1. 每次开发完成后更新 `CHANGELOG.md` 与 `DEVELOPMENT_STATUS.md`；
2. 创建 Git commit（提交信息说明改了什么、为什么）；
3. 重要稳定版本创建 Git tag；
4. 必要时更新 `AI_HANDOVER.md`；
5. **不得将尚未完成的功能标记为正式版本成果**。

## 十、常用命令

```bash
pnpm install --frozen-lockfile   # 按 lockfile 安装依赖
pnpm dev                         # 启动开发服务器（默认 5173）
pnpm check:registry              # 三层注册引用完整性校验
pnpm test:registry               # 注册中心自动化测试
pnpm build                       # 校验 + 类型检查 + 生产构建
pnpm lint                        # 静态检查
pnpm preview                     # 预览生产构建产物（SPA fallback）

git status
git log --oneline | head
git tag -l
```
