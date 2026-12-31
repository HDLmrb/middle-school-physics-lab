# force2d公共二维力矢量绘图层——阶段2A.1架构边界与API修订报告 V1.0

> 增量版：阶段2A已核实的源码事实、现有能力清单与差距一律见《阶段2A源码现状核查报告 V1.0》§2–§3；本文只写本次架构收敛与**冻结 API 契约**。
> 标注：`[事实]` 源码核实；`[推断]` 依据源码判断；`[建议]` 定案/推荐。

## 0. 基线与边界 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`；`git diff --stat` 已跟踪文件为空。本次仅新增本报告，未创建 `src/core/force2d/`、未改 `vector2d`/`kinematics2d`/现有模型/注册/教材/路由/配置/测试，无 Git 写操作与部署。源码基线同阶段2A §1，依赖见 `package.json`、编译约束见 `tsconfig.app.json`（均不变）。

## 1. kinematics2d 依赖方案比较与最终选择

### 1.1 三方案对照 `[推断]/[建议]`

| 维度 | A. force2d 直接依赖 kinematics2d | B. force2d 独立实现（推荐） | C. 抽取通用层到中性公共目录 |
|---|---|---|---|
| 依赖方向 | `core/force2d → core/kinematics2d`（通用绘图层反向依赖运动学领域）**不合理** | `force2d → vector2d`（可选），与 `kinematics2d` 平级、零耦合 | 中性层 `core/canvas2d`（或类似）← 两者共同依赖，方向最干净 |
| 代码重复 | 零重复 | 约 100 行稳定原语重复（`canvas.ts:14–15,46–121` 与 `mapping.ts:19–61`，见阶段2A §3） | 零重复 |
| 现有模型回归风险 | 零（只读导入） | **零**（纯新增） | **高**：`canvas.ts`/`mapping.ts` 虽不在 28 项冻结集，但其 10 处 import 中 `motion-composition/draw/*`、`controller.ts`、`projectile-motion/controller.ts`、`draw/*` 等多属阶段冻结文件；换 import 即破哈希，违反「不修改现有模型」 |
| 后续扩展 | 电场/圆周等模型被迫引入运动学依赖 | 任意二维模型零领域包袱复用 | 最好，但前置成本是既有绘图系统重构 |
| 开发成本 | 最低 | 低（复制已验证稳定算法，补 WebKit 清屏与视口） | 高（迁移 + 双套回归 + 文档/测试同步） |
| 长期维护 | 领域边界持续污染 | 两份稳定原语各自演进，漂移风险可控（旧层已冻结稳定） | 最优，但需独立授权的重构阶段 |

### 1.2 定案 `[建议]`

**采用方案 B**：
1. `force2d` **不导入** `src/core/kinematics2d/**`，与 `kinematics2d` 平级；仅按需从 `src/core/vector2d` 导入 `Vec2` 类型及纯数学函数（阶段1已验收，见阶段2A §2(七)），**不修改、不复制** `vector2d`。
2. 在 `force2d/primitives.ts` 中独立实现 `drawArrow/drawDashedLine/drawText/SANS/MONO` 等价原语（算法参考 `canvas.ts:46–121`，补设备像素安全清屏）；在 `viewport.ts` 中独立实现与 `createPlaneMapping` 数学等价的双向映射（公式见 §3.2），并叠加 fit/fixed、pan 与边界校验。
3. 理由：**不能为避免约 100 行重复代码引入错误的领域依赖，更不能因此重构既有模型**。方案 C 留作未来多领域复用成熟后的独立授权重构，不在本阶段。

### 1.3 依赖边界冻结 `[建议]`

```text
React 模型 App（useRef<canvas>、单一 rAF、指针事件、React 状态）
   ├─ buildPlan(input)（模型层）→ 组装 Scene2D / ViewportSpec / LabelSpec[]
   ├─ force2d.surface   → prepareSurface / clearSurface（唯一 DOM 适配层）
   ├─ force2d.viewport  → createViewport / withPan / toScreen / toPhysical
   ├─ force2d.labels    → measureLabel / layoutLabels
   ├─ force2d.hitTest   → hitTest（纯函数，仅返回命中结果）
   └─ force2d.render    → renderScene（只消费已算好的 viewport、scene、labels）

force2d ──允许──> core/vector2d（纯数学）、CanvasRenderingContext2D 类型
force2d ──禁止──> React、src/modules/**、force-composition、core/kinematics2d/**、three、新依赖
```

## 2. Canvas 适配层与纯绘图核心边界

### 2.1 分层判定 `[建议]`：任务书分层**合理，予以冻结**，并补一项拆分

- **Canvas 适配层 `surface.ts`**（唯一允许依赖浏览器 DOM 运行时）：`HTMLCanvasElement`、`CanvasRenderingContext2D`、`window.devicePixelRatio`。负责取 ctx、读 CSS 宽高、写设备像素尺寸、设 `ctx.setTransform(dpr,0,0,dpr,0,0)`、设备像素级清屏（`setTransform(1,0,0,1,0,0)` + `clearRect(0,0,deviceWidth,deviceHeight)` + 恢复变换，规避阶段2A §2(一) 的 WebKit 高 DPR 残影）、返回 `SurfaceFrame`。
- **纯绘图核心**（`viewport.ts`、`labels.ts:layoutLabels`、`hitTest.ts`、`primitives.ts`、`render.ts`）：只接收**纯值** `SurfaceMetrics = { width, height, dpr, deviceWidth, deviceHeight }`（CSS 宽高为坐标基准，DPR 仅供清屏/设备像素换算）、`Viewport`、`Scene2D`。**不读 DOM 元素尺寸、不读 `window`、不监听事件、不管理 rAF、不操作 React 状态、不管理拖动生命周期**。
- `[建议]` 增补拆分：`SurfaceFrame = { ctx, metrics: SurfaceMetrics }`，而 `createViewport`、`layoutLabels`、`hitTest` 只接收 `SurfaceMetrics`，因此三者完全可在 Node/Vite SSR 下无 DOM 单测。`renderScene` 接收 `ctx` 与 `SurfaceMetrics` 两个独立字段（**不再重复传 frame 与 ctx**）。

### 2.2 允许依赖类型冻结 `[建议]`

| 模块 | 允许的运行时依赖 | 允许的类型依赖 | 禁止 |
|---|---|---|---|
| `surface.ts` | `HTMLCanvasElement`、`window.devicePixelRatio` | `CanvasRenderingContext2D` | React、事件监听 |
| `viewport.ts` / `hitTest.ts` / `types.ts` | 无（纯数值） | `vector2d/Vec2` | DOM、`window` |
| `labels.ts` | 仅 `measureLabel` 调用 `ctx.measureText`；`layoutLabels` 纯数值 | `CanvasRenderingContext2D` | 直接读 `canvas`/`window` |
| `primitives.ts` / `render.ts` | 仅通过传入的 `ctx` 绘图 | `CanvasRenderingContext2D` | DOM 元素、事件、状态 |

## 3. Viewport 规范（冻结契约）

### 3.1 坐标与单位 `[建议]`

- 物理坐标 `Vec2`：x 右正、y 上正；物理单位由模型层决定，force2d 不感知 N/m/s。
- Canvas CSS 坐标 `ScreenPoint`：x 右正、y 下正；**所有视口几何、场景坐标、标签矩形与命中检测统一 CSS px**。
- DPR **只影响** Canvas 内部设备像素尺寸与 `ctx` 变换，不改变物理↔CSS 映射语义；命中坐标由模型层用 `canvas.getBoundingClientRect()` 换算为 CSS px。
- `pan` 语义冻结为 **CSS 像素平移量**（不是物理单位），直接叠加到屏幕原点；触控 delta（CSS px）可直接累加，杜绝单位混用。
- 双向转换：`toScreen(p) = { x: origin.x + p.x*scale, y: origin.y - p.y*scale }`；`toPhysical(s) = { x: (s.x-origin.x)/scale, y: (origin.y-s.y)/scale }`。横纵唯一 `scale`（CSS px / 物理单位）。

### 3.2 统一原点与比例尺公式 `[建议]`

令 `usableW = width - insets.left - insets.right`、`usableH = height - insets.top - insets.bottom`、`centerX=(xMin+xMax)/2`、`centerY=(yMin+yMax)/2`：

```text
fit   : scale = min(usableW / spanX, usableH / spanY)   // spanX=xMax-xMin, spanY=yMax-yMin
fixed : scale = spec.fixedScale                          // 严格保持，不因内容越界偷偷缩放
origin: { x: left + usableW/2 - centerX*scale + pan.x,
          y: top  + usableH/2 + centerY*scale + pan.y }
```

`[事实]` 该 fit 原点公式与 `core/kinematics2d/mapping.ts:39–45` 数学等价（pan=0 时逐项相同），保证物理 y 向上取负与既有模型一致；fixed 与 fit 共用中心基准，切换不跳变。可选 `minScale/maxScale` 仅在 fit 分支 clamp（fixed 不 clamp）。

### 3.3 拖动冻结与结束重评估 `[建议]`

- 拖动期间：模型层持有已计算的 `Viewport` 值对象，只调用纯函数 `withPan(viewport, deltaCssPx)` 更新 `pan`，`scale` **冻结**；不冻结矢量位置、标签位置与绘图状态。
- 拖动结束：`fit` 模式以新 `contentBounds` 重新调用 `createViewport` 评估比例尺；`fixed` 模式保持 `fixedScale` 不变。不做逐帧自动扩缩，避免手指抖动引起画面跳动。

### 3.4 异常输入与降级策略 `[建议]`（不新增物理容差常量）

| 情形 | 判定与返回 |
|---|---|
| `canvas` 为 null / CSS 宽高 ≤0 / DPR 非有限或 ≤0 | `prepareSurface` 返回 `null`（不抛异常） |
| `metrics.width/height` 非有限或 ≤0、insets 使 usable ≤0、insets 负或非法 | `createViewport` → `{ok:false, reason:'invalid-surface'}` |
| `contentBounds` 非有限、`xMax<xMin`、`yMax<yMin` | `{ok:false, reason:'invalid-bounds'}` |
| 零范围 `contentBounds`（点或线段，spanX=0 或 spanY=0） | 该方向不参与 `min`，由另一非零方向定 scale；两方向皆为 0 时取 `spec.fixedScale`，否则取显示默认值 `1`（`DEFAULT_POINT_SCALE`，**显示常量，非物理容差**） |
| `mode='fixed'` 且 `fixedScale` 非有限或 ≤0 | `{ok:false, reason:'invalid-fixed-scale'}` |
| `pan` 非有限、`minScale/maxScale` 非有限或 min>max | `{ok:false, reason:'invalid-spec'}` |
| 极大/极小物理坐标致 `scale`/`origin` 非有限 | `{ok:false, reason:'non-finite-viewport'}`，不静默截断 |
| 标签超出画布边缘 | `layoutLabels` 逐候选 clamp 至 `[margin, width-margin-w]×[margin, height-margin-h]`；标签大于可用区时贴边并标 `crowded:true`，不隐藏 |
| 横竖屏尺寸变化 | 模型层用新 `SurfaceMetrics` 重建 `Viewport`：pan（CSS px）保持，fit 重算 scale，fixed 不变 |

`[建议]` 失败一律用可辨识 `reason` 返回，不返回 NaN/Infinity，不以 `null` 掩盖所有失败，复用阶段1 `vector2d` 的判别返回风格。

## 4. 标签布局 API（修订，消除错位风险）

### 4.1 冻结接口 `[建议]`

```ts
export interface LabelSpec {
  id: string                       // 唯一 ID，与结果一一对应
  text: string
  anchor: ScreenPoint              // CSS px，由 viewport.toScreen 得到
  size: { width: number; height: number }  // 已测量 CSS px 宽高
  priority?: number                // 默认 0，数值越大越优先
  offset?: ScreenPoint             // 模型层手动偏移（CSS px）
  autoAdjust?: boolean             // 默认 true
  candidates?: readonly LabelOffset[]      // 模型层覆盖候选（相对 anchor 的 CSS px 偏移）
}
export interface LabelOffset { dx: number; dy: number; align?: 'left' | 'right' | 'center' }
export interface LabelRect { x: number; y: number; width: number; height: number }
export interface LabelPlacement extends LabelRect {
  id: string
  crowded: boolean                 // 如实标记，不静默隐藏
  candidateIndex: number
  adjusted: boolean
}
export interface LabelLayoutInput {
  items: readonly LabelSpec[]
  surface: SurfaceMetrics
  margin?: number                  // 默认 4 CSS px
  reservedRects?: readonly LabelRect[]
}
export function measureLabel(ctx: CanvasRenderingContext2D, text: string, font?: string): { width: number; height: number }
export function layoutLabels(input: LabelLayoutInput): readonly LabelPlacement[]
```

### 4.2 规则 `[建议]`

1. **测量归属**：标签文本宽高由调用方用 `measureLabel`（或自有 `ctx.measureText`）在布局前测好并写入 `size`；`layoutLabels` 本身**不依赖 Canvas 测量**，是纯数值函数，可独立单测。
2. **手动偏移与自动布局**：`autoAdjust=false` 时严格用 `anchor+offset` 并 clamp，不参与避让但登记为占用矩形，冲突标 `crowded:true`；`autoAdjust=true` 时 `offset`（若有）作首选候选，再按 `candidates` 或默认 8 方向候选搜索。
3. **处理顺序**：按 `priority` 降序 → `id` 字典序 → 输入序确定性排序，高优先级先占位。
4. **搜索上限与回退**：每个标签候选数硬上限 ≤12（默认 8 方向 + 边缘槽），首个零重叠胜出；全部冲突取重叠面积最小者并标 `crowded:true`，**重要标签绝不静默隐藏**。算法思想参考 `dual-car-chase/draw/chartLabels.ts:34–112`（有限候选、`intersectionArea`、`crowded`），但不 import 该模型文件、不依赖 `CHART_PAD`。
5. **交绘**：`layoutLabels` 输出 `LabelPlacement[]`，模型层传入 `renderScene` 的 `labels` 字段，由 `renderScene` 仅按 `rect` 绘制。

## 5. HitTest API（修订，纯函数）

```ts
export interface HitTarget {
  id: string
  part: 'endpoint' | 'segment' | 'label' | 'handle'
  a: ScreenPoint                   // CSS px；endpoint/handle 中心，segment 起点
  b?: ScreenPoint                  // segment 终点（CSS px）
  rect?: LabelRect                 // part='label' 的矩形（CSS px）
  priority?: number                // 默认 0
  hitRadius?: number               // CSS px，默认 22（直径 44 热区）
}
export interface HitTestInput { targets: readonly HitTarget[]; point: ScreenPoint }
export interface HitResult { id: string; part: HitTarget['part']; distance: number; priority: number }
export function hitTest(input: HitTestInput): HitResult | null
```

`[建议]` 判定与确定性：
- `endpoint`/`handle`：`|point-a| ≤ hitRadius`；`segment`：点到线段最短距离 `≤ hitRadius`；`label`：点在 `rect` 内（`distance=0`）。
- 命中半径默认 **22 CSS px（即 44 CSS px 有效触控热区，满足 Apple HIG 44 pt 基线）**；模型可为重要端点显式给 `hitRadius=44` 扩大容错。视觉手柄尺寸由渲染层单独控制，与热区分离。
- 重叠优先级：`priority` 降序 → `part` 固定序 `handle > endpoint > label > segment` → `distance` 升序 → `id` 字典序；首个命中即返回。同输入恒同输出，纯函数不改 `targets`、不读 DOM、不管 pointer/touch 事件与拖动状态。

## 6. Render API 与绘制顺序（修订）

```ts
export interface Scene2D {
  axes?: AxesSpec
  auxLines?: readonly AuxLine[]
  arcs?: readonly AngleArc[]
  vectors?: readonly VectorSegment[]
  handles?: readonly Handle[]
  scaleBar?: ScaleBarSpec
}
export interface RenderSceneInput {
  ctx: CanvasRenderingContext2D
  surface: SurfaceMetrics           // 纯值，不再与 ctx 重复打包
  viewport: Viewport
  scene: Scene2D
  labels?: readonly LabelPlacement[] // 外部已布局结果；renderScene 不内置布局
  options?: RenderOptions
}
export function renderScene(input: RenderSceneInput): void
```

`[建议]` 规则：
1. `renderScene` 只消费已计算的 `Viewport`、`Scene2D` 与 `labels`；**不测量文本、不执行标签布局、不读 DOM、不管物理求解**。
2. 绘制顺序（每层有独立开关，默认全开）：`0 设备像素清屏(clear，默认 true)` → `1 axes` → `2 auxLines/arcs` → `3 vectors` → `4 handles/选中反馈` → `5 labels` → `6 scaleBar/视口提示`。
3. `RenderOptions = { clear?, showAxes?, showAux?, showVectors?, showHandles?, showLabels?, showScale?, font? }`，全可选。
4. 不做插件/回调系统；模型需额外绘制时可在 `renderScene` 前后直接复用 `primitives.ts` 原语操作同一 `ctx`。颜色、线宽、文案全部由场景数据注入，公共层无力学语义。

## 7. 修订后目录结构与冻结导出清单 `[建议]`

```text
src/core/force2d/
  types.ts       纯几何/视口/场景/标签/命中类型（无 DOM 运行时依赖）
  surface.ts     prepareSurface(canvas): SurfaceFrame | null；clearSurface(ctx, metrics): void
  viewport.ts    createViewport(spec, contentBounds, metrics): ViewportResult
                 withPan(viewport, deltaCssPx): Viewport；toScreen / toPhysical（挂于 Viewport）
  primitives.ts  drawArrow/drawAuxLine/drawAxes/drawProjection/drawAngleArc/drawHandle
  labels.ts      measureLabel；layoutLabels
  hitTest.ts     hitTest
  render.ts      renderScene
  index.ts       仅导出上述已实现 API（阶段2D 定稿）
```

`[建议]` 相对阶段2A §5A–C 的 API 差异：`SurfaceFrame` 拆出 `SurfaceMetrics`；`createViewport`/`layoutLabels`/`hitTest` 改用判别返回或单一结构化输入；`layoutLabels` 合并 `specs+anchors` 为 `LabelLayoutInput`；`renderScene` 去掉重复 `ctx`/`frame` 并改为对象输入、`labels` 外置；`hitTest` 增 `priority` 与 `part` 确定性次序；删除对 `kinematics2d` 的导入。

## 8. 阶段 2B–2E 重新划分与验收 `[建议]`

| 子阶段 | 交付文件 | 专项验收要点 |
|---|---|---|
| **2B** | `types.ts`、`surface.ts`、`viewport.ts` | 零 import `kinematics2d`；null/零尺寸/DPR/设备像素清屏；fit 与 `mapping.ts` 公式等价；fixed 不偷偷缩放；pan 为 CSS px；§3.4 全边界；28 项冻结 SHA256 不变 |
| **2C** | `primitives.ts`、`labels.ts` | 假 ctx 断言全坐标有限；零矢量不画箭头；任意方向箭头头；坐标轴/投影/弧；标签 ≤12 候选、优先级、手动覆盖、`crowded`、边缘 clamp、无 DOM 纯函数单测 |
| **2D** | `hitTest.ts`、`render.ts`、`index.ts` | 点/线段/矩形距离、22 px 默认热区、确定性优先级、纯函数不改 scene；`renderScene` 分层开关与清屏顺序；仅导出已实现 API |
| **2E** | 回归与设备验收 | 32 既有脚本（历史 2 项基线失败如实区分）+ 新增 force2d 脚本全绿；`tsc -b`/`oxlint`/`build`；WebKit 高 DPR 无残影；真实 iPad 端点拖拽、标签避让与横竖屏；既有 6 模型零行为变化 |

## 9. 风险、隔离与待决事项

- **现有模型回归风险 `[推断]`**：方案 B 纯新增，隔离措施同阶段2A §5J（每子阶段跑 28 项冻结哈希闸门，不改既有模型与 `index.css`）。阶段2A §5J-6「设计基线文档缺失」继续沿用，开工前须确认实施契约以本报告为准或另行补齐 V1.1。
- **重复原语漂移 `[推断]`**：`force2d` 与 `kinematics2d` 各有一份箭头/文本原语；旧层已冻结稳定，漂移风险可控，若未来多领域复用再评估方案 C。
- **待用户/ChatGPT 决定 `[待讨论]`**：U1 是否批准方案 B（接受约 100 行稳定原语重复、不抽取中性层）；U2 `pan` 采用 CSS px 语义是否确认；U3 `renderScene` 不内置标签布局、由调用方传入 `LabelPlacement[]` 是否确认；U4 阶段 2E 真机 iPad 验收由谁执行。

## 10. 阶段2A.1完成结论

**[事实]** 已完成三方案比较与最终架构收敛，冻结 `surface`/`viewport`/`labels`/`hitTest`/`render` 公共 API 契约。仅新增本报告；未创建 `force2d` 源码目录，未修改任何源码、配置、注册、教材、路由、测试或 `vector2d`/`kinematics2d`，未执行 Git 写操作或部署；HEAD 仍为 `c4ff46d`、`v4.0.0`→`52e54ac`。

**阶段 2A.1 立即停止**，不进入 2B，等待审阅与明确授权。
