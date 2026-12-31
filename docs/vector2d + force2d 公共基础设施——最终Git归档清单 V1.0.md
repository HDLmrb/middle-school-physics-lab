# vector2d + force2d 公共基础设施——最终Git归档清单 V1.0

> 归档对象：`vector2d + force2d 二维向量与力矢量公共基础设施 V1.0.0`
> 本任务为**最终归档准备（只读）**，不执行任何 Git 写操作、不修改任何文件、不停止开发服务器、不重新发布预览。
> 标注：`[事实]` 本次实测/只读核实；`[建议]` 归档方案；`[待裁定]` 需用户确认。

## 1. 当前 Git 基线 `[事实]`

| 项目 | 核实结果 |
|---|---|
| 当前分支 | `main` |
| HEAD 完整 SHA | `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3` |
| `origin/main` HEAD | `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`（与本地一致） |
| `v4.0.0` 指向 | `52e54acda9f10299957f05f5bb4c99325235316a`（未变动） |
| 已有标签 | `v1.0-stable`、`v1.0.0`…`v3.6.0`、`v4.0.0`；无 `vector2d-force2d-v1.0.0` |
| `git diff --stat` / `git diff --cached --stat` | 均为空（已跟踪文件零修改、零暂存） |
| `git status --short` | 47 条，全部为 `??` 未跟踪文件；无已修改文件、无其他开发任务遗留的已跟踪改动 |
| 开发服务器 | 仅 1 个 Vite 实例：`0.0.0.0:3001`（PID 3712/3735/3736，`vite --host 0.0.0.0 --port 3001 --strictPort`），用途为公网临时开发预览上游；3000 端口未监听 |

## 2. 拟归档文件完整路径（47 个，全部当前未跟踪）`[事实]`

### A. vector2d 公共数学层（4 个）
- `src/core/vector2d/types.ts`
- `src/core/vector2d/tolerance.ts`
- `src/core/vector2d/vector.ts`
- `src/core/vector2d/index.ts`

### B. force2d 公共绘图层（9 个）
- `src/core/force2d/types.ts`
- `src/core/force2d/surface.ts`
- `src/core/force2d/viewport.ts`
- `src/core/force2d/primitives.ts`
- `src/core/force2d/labels.ts`
- `src/core/force2d/geometry.ts`
- `src/core/force2d/hitTest.ts`
- `src/core/force2d/render.ts`
- `src/core/force2d/index.ts`

### C. 专项测试（5 个）
- `scripts/vector2d.test.mjs`
- `scripts/force2d-stage2b.test.mjs`
- `scripts/force2d-stage2c.test.mjs`
- `scripts/force2d-stage2d.test.mjs`
- `scripts/force2d-stage2e-dev-entry.test.mjs`

### D. 阶段2E 独立开发测试入口（5 个）
- `dev-force2d-test.html`
- `src/dev/force2d-test/main.tsx`
- `src/dev/force2d-test/App.tsx`
- `src/dev/force2d-test/scenarios.ts`
- `src/dev/force2d-test/styles.css`

### E. 阶段1 / 2A–2E 正式报告（18 个）
- `docs/阶段1 vector2d 公共二维向量数学基础建设实施报告.md`
- `docs/阶段1数学边界专项复核报告 V1.0.md`
- `docs/阶段1最后边界核查与验收报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2A源码现状核查报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2A.1架构边界与API修订报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2A.2最终设计冻结报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2B实施报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2C实施报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D接口设计与集成边界核查报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.1.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.2.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.3.md`
- `docs/force2d公共二维力矢量绘图层——阶段2D实施报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2E真机验收准备报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2E测试入口访问能力核查报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2E iPad Safari真机验收报告 V1.0.md`
- `docs/force2d公共二维力矢量绘图层——阶段2E最终验收与关闭报告 V1.0.md`

### F. 关联前置设计文档（6 个，`[待裁定]` 是否一并纳入）
- `docs/中学科学互动实验室物理学科内部教材导航层级修正 V1.0.md`
- `docs/力的合成与分解模型详细设计方案 V1.0.md`
- `docs/力的合成与分解模型详细设计方案 V1.1.md`
- `docs/力的合成与分解模型详细设计方案 V1.2.md`
- `docs/力的合成与分解模型详细设计方案 V1.2.1 最小范围修订方案.md`
- `docs/力的合成与分解模型详细设计方案 V1.2.1 局部数学补充说明.md`

> A–E 合计 **41 个**为本次公共基础设施的直接成果；F 组 6 个为 K1-13「力的合成与分解」前置设计与早期教材导航修正文档，是 force2d 的需求来源，但不属于公共基础设施实现本身。`[建议]` 若希望保持设计链完整可一并纳入（共 47 个）；若严格限定范围则排除 F 组（41 个），归档后 F 组 6 个仍为未跟踪。

### 已跟踪文件与未跟踪文件区分 `[事实]`
- **已修改/待提交的已跟踪文件：0 个**。本次无重复提交既有文件的风险，v4.0.0 已跟踪内容不被覆盖。
- **未跟踪文件：47 个**，即上述 A–F 全部。

### 明确排除的无关文件 `[事实]`
- 仓库既有已跟踪文件（全部，含 `package.json`、`vite.config.ts`、`tsconfig*.json`、模块注册、教材数据、既有模型与既有报告）：零修改、不纳入本次提交。
- 两个历史失败测试 `scripts/ticker-f2b.test.mjs`、`scripts/ticker-f2c.test.mjs` 属于既有已跟踪文件，不修改、不混入。
- `dist/`、`node_modules/`、`.codebuddy/` 等已被忽略，不纳入。

## 3. 敏感信息与临时文件检查 `[事实]`

- 源码、测试、测试入口 HTML/TSX/CSS 中：**未发现**密钥、Token、密码、分享码（`grep -rniE` 全量扫描 A–E 源码与脚本为零命中）。
- **发现需裁定的敏感信息**：以下 3 份拟归档报告含临时预览链接的完整 `sharecode=IJTCBJ2HCR` 明文：
  - `docs/force2d公共二维力矢量绘图层——阶段2E测试入口访问能力核查报告 V1.0.md`（第 22、34、35、37、38、47 行）
  - `docs/force2d公共二维力矢量绘图层——阶段2E最终验收与关闭报告 V1.0.md`（第 38–40 行）
  - `docs/force2d公共二维力矢量绘图层——阶段2E iPad Safari真机验收报告 V1.0.md`（第 22–23 行）
- 背景事实：同一分享码也已存在于仓库**已跟踪**文档中（`docs/DEPLOYMENT_GUIDE.md` 第 11、18、45 行，`docs/ACCEPTANCE_TESTS.md` 第 44、50、52 行，以及 V1.1/V1.2 教材导航报告），且 `DEPLOYMENT_GUIDE.md` 明确说明该 `sharecode` 是平台公开访问分享码而非账号密钥。
- `[待裁定]` 按任务书「不把临时分享链接中的 sharecode 写入代码或正式文档」，归档执行前建议对上述 3 份报告做**仅脱敏替换**（把具体码替换为 `<sharecode>` 占位符，保留链接结构与验证结论），需单独授权后执行；或由用户裁定沿用仓库既有公开分享码惯例直接归档。本次**未修改**任何文件。
- 临时文件：未发现 `.env`、私钥、临时缓存或调试残留文件进入 47 个拟归档清单。

## 4. 最新工程验证结果 `[事实]`

| 检查项 | 结果 |
|---|---|
| 专项回归（vector2d + 2B + 2C + 2D + 2E 入口） | **129/129 通过** |
| TypeScript `npx tsc -b` | 0 error |
| `npm run lint`（oxlint） | 1 warning / 0 errors；唯一警告为既有 `src/modules/kinematics/uniform-acceleration/components/PresetBar.tsx:10`，与此前报告一致，本次新增文件零 warning |
| `npm run build` | 成功（既有 chunk >500 kB 提示） |
| 正式构建产物测试入口隔离 | `dist/` 检索 `force2d公共绘图层测试页`/`dev-force2d-test` 为空（`NO_DEV_TEST_IN_DIST`） |
| 专项测试独立性 | 5 个脚本均无 `localhost`/端口/`sharecode`/HTTP 引用（零开发服务器依赖），可独立运行 |
| 全量 `node --test scripts/*.test.mjs` | 648 项，646 通过，2 失败（与阶段2E基线一致） |

**两项历史失败单独隔离，不属本次归档范围、未修改**：
- `scripts/ticker-f2b.test.mjs:321`（`dependencies 仅新增 three` 断言）
- `scripts/ticker-f2c.test.mjs:320`（联动调用上述失败）

## 5. 归档执行方案 `[建议]`

**归档名称**：`vector2d + force2d 二维向量与力矢量公共基础设施 V1.0.0`

**建议提交说明**：
```
feat(core): archive vector2d and force2d foundations
```

**建议 tag**：`vector2d-force2d-v1.0.0`（独立轻量标签，不修改、不移动 `v4.0.0` 或任何已有标签）

**归档执行时准确文件清单（按裁定范围二选一）**：
- **方案一（推荐，41 个，A–E）**：`git add --` 后接 A–E 全部 41 个路径（含中文路径需加引号）。
- **方案二（完整设计链，47 个，A–F）**：在方案一基础上追加 F 组 6 个前置设计文档。

**执行顺序建议（需用户另行明确授权后才可执行）**：
1. 先裁定 3 份报告中的 `sharecode` 脱敏与 F 组纳入与否；如需脱敏，单独授权一次仅改这 3 份 `.md` 的处理。
2. `git add -- <选定清单>` → `git commit -m "feat(core): archive vector2d and force2d foundations"`（单独提交，不与其他开发任务混合）。
3. `git tag vector2d-force2d-v1.0.0`。
4. `git push origin main` 与 `git push origin vector2d-force2d-v1.0.0`。
5. 归档后工作区：方案一剩余 F 组 6 个未跟踪；方案二为完全干净（`git status --short` 空）；已跟踪文件与 v4.0.0 内容零变动。

**版本建议**：vector2d V1.0.0、force2d V1.0.0、公共基础设施整体 V1.0.0；不写入正式注册或发布配置（当前未要求新增公共层 README 或更新项目总版本/变更日志）。

## 6. 当前阻塞项及需用户裁定事项 `[待裁定]`

1. **sharecode 脱敏**：归档前是否允许对 3 份阶段2E报告中的分享码做占位符替换（或裁定豁免沿用仓库既有公开分享码惯例）。
2. **F 组 6 个前置设计文档**：是否一并纳入本次提交（41 个 vs 47 个）。
3. **推送授权**：GitHub 推送需用户提供/确认 PAT 凭据（历史推送方式为使用用户 PAT），并明确确认推送 `main` 与新 tag 到 `origin`。
4. **是否创建 GitHub Release**：任务书未授权，默认不创建，如需另行指示。
5. **本报告自身**：`docs/vector2d + force2d 公共基础设施——最终Git归档清单 V1.0.md` 为本次新增未跟踪文件（使当前未跟踪总数由 47 增至 48），未计入上述 A–F 清单；请裁定是否随归档一并提交（建议纳入，以保持归档依据可追溯）。

**本任务完成即停止，未执行任何 Git 写操作、未修改任何文件、未停止开发服务器或重新发布预览。** 等待将本清单交 ChatGPT 确认，并由用户明确批准后再进入归档执行。
