# force2d公共二维力矢量绘图层——阶段2E真机验收准备报告 V1.0

> 标注：`[已实现并通过工程验证]` / `[开发自检，非真机验收]` / `[尚未实现]` / `[待用户决定]`。
> 本任务只准备独立临时测试入口与六个测试场景，**不代表阶段2E验收通过**；未进入 force-composition 正式模型，未执行 Git 归档、部署或 Release。

## 0. 实施前基线核对 `[事实]`

- HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 空。
- `src/core/force2d/` 九个文件完整（阶段2D 新增 `geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts`，仅追加 `types.ts`/`primitives.ts`，2B/2C 其余文件未动）。
- 专项基线：`force2d-stage2d` + `2b` + `2c` + `vector2d` = **124/124** 通过。
- 项目已有开发服务器：`vite --host 0.0.0.0 --port 3000 --strictPort` 正在运行，`vite.config.ts` 配置 `server.host:'0.0.0.0'`、`allowedHosts:true`；正式入口为 `BrowserRouter`（`/`、`/:first`、`/:categoryId/:moduleId`），无独立 dev 页面组织方式。
- 历史两项失败已记录：`scripts/ticker-f2b.test.mjs:321`（D3 → `dependencies 仅新增 three`）与 `scripts/ticker-f2c.test.mjs:320`（联动调用）。

## 1. 测试入口路径及访问方式

**实际入口**：`/dev-force2d-test.html`，对应根目录独立 HTML `dev-force2d-test.html` + React 入口 `src/dev/force2d-test/main.tsx`。

| 访问形式 | 地址 |
|---|---|
| 默认（场景 A） | `http://<开发服务器主机>:3000/dev-force2d-test.html` |
| 直达指定场景 | `http://<开发服务器主机>:3000/dev-force2d-test.html?scenario=A`（A–F） |

**为何未采用建议路径 `/dev/force2d-test` `[待用户决定]`**：初版曾以 `apply:'serve'` 插件在该路径重写到独立 HTML，但实测发现既有测试 `scripts/ticker-f2b.test.mjs` 的 D3 子测试执行 `git diff --exit-code -- vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json`，任何 `vite.config.ts` 改动都会破坏项目配置只读基线。已立即撤销该改动，改用 Vite 原生支持的多页独立 HTML 入口：**零已跟踪文件修改**、零配置变更、生产构建绝对隔离。若必须精确使用 `/dev/force2d-test`，需先由用户裁定是否放宽配置只读约束，本任务不擅自变更。

**真机可达性说明**：开发服务器绑定 `0.0.0.0:3000`，可被同网段或已转发该端口的 iPad Safari 访问；当前沙箱仅有内网地址（如 `169.254.68.6`），无直接公网 IP。本任务**未执行部署或发布**，因此尚未生成可直接从外网 iPad 打开的公网链接。README 中已有的在线演示地址指向生产静态构建，按第 2 节隔离规则不含本测试入口。

## 2. 测试入口是否严格限制在开发/测试环境 `[已实现并通过工程验证]`

- `dev-force2d-test.html` 仅被 Vite dev server 按需服务；`vite build` 默认只以 `index.html` 为入口，`src/dev/**` 未被正式入口引用，因此不会被打包。
- 生产构建产物 `dist/` 仅含 `index.html`、`favicon.svg`、`icons.svg`、`assets/`；对 `dist/` 全文检索 `force2d公共绘图层测试页`、`dev-force2d-test`、`dev/force2d-test` 均**零命中**（`NO_DEV_TEST_IN_DIST`）。
- 正式 SPA 路由 `PlatformApp.tsx`、模块注册 `src/registry/**`、教材数据/映射 `src/textbook/**` 全文未引用测试入口（专项 E05 验证）。
- 生产构建中访问 `/dev-force2d-test.html` 返回正式 SPA fallback（非测试页）；不会意外暴露测试入口。

## 3. 新增和修改文件清单

| 类别 | 文件 | 规模 | 职责 |
|---|---|---|---|
| 新增 | `dev-force2d-test.html` | 12 行 | 独立开发 HTML 入口 |
| 新增 | `src/dev/force2d-test/main.tsx` | 5 行 | 测试页 React 挂载 |
| 新增 | `src/dev/force2d-test/App.tsx` | 约 470 行 | 场景切换、绘制流程、控件、调试与命中可视化 |
| 新增 | `src/dev/force2d-test/scenarios.ts` | 约 310 行 | A–F 六个 `Scene2D` 场景与标签定义 |
| 新增 | `src/dev/force2d-test/styles.css` | 约 95 行 | 测试页专用 iPad 横竖屏样式 |
| 新增 | `scripts/force2d-stage2e-dev-entry.test.mjs` | 约 70 行 | E01–E05 测试入口静态核查 |

**修改已跟踪文件：0 个**（`git diff --stat` 空；实施中曾试改 `vite.config.ts`，已完全恢复）。

## 4. 六个测试场景实现情况 `[已实现并通过工程验证]`

全部场景数据统一为 `Scene2D`，直接调用 `force2d/index.ts` 公共接口：

| 场景 | 内容 | 关键验收点 |
|---|---|---|
| A 基础矢量绘制 | 坐标轴、水平/竖直/斜向/短/反向/近竖直矢量、标签、比例尺 | 箭头方向与长度、坐标轴方向、横竖屏变形 |
| B 平行四边形 | F₁、F₂、合力、两条虚线辅助边、两段角度弧、合力手柄 | 几何闭合、虚线端点、角度弧方向、`showAux` 合并控制 |
| C 力的分解 | 斜向力、Fₓ/Fᵧ 分量、两条投影虚线、夹角弧、手柄与标签 | 物理 y 上→屏幕 y 下转换、分量终点、坐标轴开关 |
| D 多力矢量 | 四个首尾相接矢量、中间合力、最终合力、四个手柄与六组标签 | 层次、标签重叠、切换场景清屏残留 |
| E 特殊边界 | 零长度、极短、超长、近水平、近竖直、近边界、`E-invalid`（NaN 坐标）、无箭头普通线段 | 安全跳过、极短不异常、非法不影响正常图形 |
| F 标签压力 | 中心密集竞争标签 5 个、边界标签 3 个、超宽 `L-F-wide`、高字号 `L-F-tall`，含不同 priority | 候选避让、F4 clamp、`crowded` 标记、表格核对命中矩形 |

**开发自检** `[开发自检，非真机验收]`：Chromium 无头逐场景加载 `?scenario=A..F` 均无运行时错误；每次绘制 `projectScene=1`、`layoutLabels=1`、累计绘制=1；场景 F 的 `L-F-wide` 实测 `x=4.0`（可用区左对齐）、`width=1320.7`（未缩小）、`crowded=true`，`10 / 1`（10 标签、1 crowded）；场景 E 矢量 8 项、标签 7 项、命中目标 15 项，非法矢量被安全跳过。

## 5. viewport 测试控件实现情况 `[已实现]`

- `fit` / `fixed` 模式切换、`fixedScale` 数值输入、pan X / pan Y（CSS px）输入、恢复默认视口按钮。
- 页面尺寸变化监听：`resize`、`orientationchange`、`visibilitychange`（切后台返回重绘）与 `ResizeObserver`（仅在 CSS 尺寸实际变化时重绘，避免初始化多余重绘）。
- 重绘操作：手动重绘、快速重绘 ×20（连续执行 20 次完整绘制而非 React 批处理）、清空后重绘（先 `clearSurface` 再重绘）。
- 未开发正式拖拽交互（模型层职责）。

## 6. DPR 和画布尺寸信息展示 `[已实现]`

调试面板实时显示：Canvas CSS 宽/高、`devicePixelRatio`、Canvas 设备像素宽/高、`viewport.mode`、`viewport.scale`（CSS px / 物理单位）、`viewport.pan`（CSS px）、物理原点屏幕坐标 CSS px；并显示 `projectScene` / `layoutLabels` 每绘制次数、累计绘制次数、可见矢量数、标签数/crowded 数、命中目标数、测量失败跳过数与错误提示。物理坐标、CSS px 坐标、设备像素坐标三类量分栏标注，不混用。

## 7. 命中检测可视化实现情况 `[已实现]`

- 开关“命中可视化”开启后，在 `renderScene` 之后调用公共原语 `drawLine`/`drawCircle` 绘制 `buildHitTargets` 返回的 `HitTarget[]`：handle/endpoint 显示 `hitRadius` 圆（默认 22 CSS px 半径）、segment 显示中心线与端点圆、label 显示 `HitRect` 四边；不另写命中算法。
- 触控/点击画布通过 `hitTest({targets, point})` 显示 `id`、`part`、`kind`、`distance`、`priority`，并支持按 `all`/`endpoint`/`handle`/`segment`/`label` 筛选测试目标。
- **接口说明**：冻结 `HitResult` 字段为 `id/part/distance/priority`，不含 `kind`；面板中的 `kind` 是测试页按 `part` 派生的中文展示文案（如“手柄圆域”“矢量端点”“标签矩形”“线段 / 辅助线 / 弧采样”），不修改公共层。
- 未开发正式拖拽生命周期（模型层职责）。

## 8. projectScene 调用次数与共享 Scene2DView 证据

`src/dev/force2d-test/App.tsx` 的 `drawOnce` 为单次完整绘制唯一入口：`prepareSurface` → `createViewport` → `projectScene(built.scene, viewport)`（1 次）→ `measureLabel` + `layoutLabels`（各 1 次）→ `renderScene({view, labels: renderLabels, ...})` 与 `buildHitTargets(view, placements)` 共享同一 `view` 与 `placements`。静态核查 E03 确认四个函数调用各出现一次且顺序正确；`force2d-stage2e-dev-entry.test.mjs` 与 F01–F10 共同保证无绕过公共入口的内部依赖。

## 9. 标签布局和箭头几何一致性证据

- 调用方先 `measureLabel(ctx, text, font)`，仅当 `width>0 && height>0` 才构造 `LabelSpec`，`layoutLabels` 仅执行一次；`RenderLabel.placement` 与 `buildHitTargets` 的 `HitRect` 来自同一份 `LabelPlacement`（直接复制四数值）。调试面板表格逐条列出 `id/x/y/宽/高/候选/crowded`，供真机核对。
- 测试页不计算箭头几何：场景数据仅含物理 `start/end`，箭头由 `projectScene` 唯一计算，`renderScene` 经 `validateArrowGeometry` 调用 `drawArrowGeometry`。

## 10. 专项测试、全量测试、TS、lint、build 结果 `[已实现并通过工程验证]`

| 项目 | 结果 |
|---|---|
| `force2d-stage2e-dev-entry.test.mjs` | **5/5 通过**（E01–E05） |
| 阶段2D / 2B / 2C / vector2d 专项 | **124/124 通过** |
| 五组专项合计 | **129/129 通过** |
| 全量 `node --test scripts/*.test.mjs` | 648 项，646 通过，2 失败（均为历史基线，新增 0） |
| `npx tsc -b` | 0 error |
| `npm run lint` | 1 warning / 0 errors（既有 `PresetBar.tsx:10`，新增文件零 warning） |
| `npm run build` | 成功（既有 chunk >500 kB 提示） |
| 生产构建隔离 | `dist/` 零测试入口痕迹 |
| 2B/2C 冻结文件 SHA256 | `surface=79addcaf…`、`viewport=ed43ad51…`、`labels=a6d30bf3…`、`2B测试=d1c9f4da…`、`2C测试=c0e120c1…`，与阶段2D 报告一致 |

历史两项失败：`scripts/ticker-f2b.test.mjs:321`（`dependencies 仅新增 three`，与阶段2C/2D 基线完全一致）与 `scripts/ticker-f2c.test.mjs:320`（联动调用）。未修改 ticker 模块或任何既有测试。

## 11. 是否发现阶段2D公共层问题

**未发现**。实施中曾发现测试入口路由方案与既有配置只读基线冲突（`ticker-f2b.test.mjs` D3 检查 `vite.config.ts` diff），已通过撤销配置改动、改用独立 HTML 入口解决，未改动 force2d 公共层任何已验收文件。

## 12. 尚未解决的问题与风险

- `[待用户决定]` **真机网络可达性**：本任务禁止部署/发布，未生成公网链接；沙箱 dev server 为内网 `0.0.0.0:3000`。用户需在 iPad Safari 可访问该开发端口的前提下执行验收（例如已有端口转发/映射），或另行明确授权临时发布开发预览。
- `[待用户决定]` 是否需要精确路径 `/dev/force2d-test`：若需要，必须先裁定是否允许修改 `vite.config.ts`（会改变 `ticker-f2b.test.mjs` D3 的配置只读基线）。
- `[开发自检，非真机验收]` Chromium 无头加载自检仅验证代码可运行、无报错，**不能替代** iPad Safari 真机验收；WebKit 高 DPR 残影、触控命中、横竖屏切换与切后台返回需由用户在真机逐项确认。
- `[说明]` 命中可视化仅绘制 segment 中心线与端点 `hitRadius` 圆，未绘制线段两侧的命中走廊边界多边形；真机主要验证 `hitTest` 计算结果与半径数量级。

## 13. Git 状态与 HEAD `[事实]`

`git diff --stat` 为空；HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。新增文件均为未跟踪工作区产物，已跟踪文件零修改。

## 14. 范围声明 `[事实]`

明确声明：未执行 Git commit/push/tag/GitHub Release，未执行生产部署或应用发布，未开发 `force-composition` 模型或力的合成/分解物理计算，未创建模型页面或正式交互控件，未修改 `mechanics` 注册状态、教材知识体系/映射、正式导航结构或任何既有模型，未新增第三方依赖，未自行认定阶段2E验收通过。

**阶段2E 准备完成即停止**，等待将本报告交 ChatGPT 审查；随后由用户在真实 iPad Safari 执行实际验收，最终通过与否由用户实机体验结果与后续审查共同决定。
