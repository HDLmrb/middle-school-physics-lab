# force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.3

> 增量版：V1.0/V1.1/V1.2 未改内容一律引用原报告对应章节，本文只列本次 F1–F3 修订及同步更新的导出清单、依赖图与测试要求。
> 标注：`[事实]` 源码/状态实测；`[修订]` 相对 V1.2 的冻结修订；`[沿用]` V1.2 已确认不变；`[待决定]` 仍需用户裁定。
> 本任务**仅修订设计文档**，不修改源码与测试，**阶段2D 仍未获开发授权**。

## 0. 基线与只读核查 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 为空。`src/core/force2d/` 仍为 5 个已验收文件，无 `geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts`。

**F1 核实结果：情况 A**。`src/core/force2d/types.ts:9–10` 已显式重新导出 `Vec2`：
```ts
import type { Vec2 } from '../vector2d/types'
export type { Vec2 }
```
`Vec2` 权威定义仍在 `src/core/vector2d/types.ts:9`。因此无需从 `../vector2d/types` 追加转导，`index.ts` 继续从 `./types` 导出 `Vec2` 即可，符合「权威定义归 vector2d、不给 types.ts 增加不必要转导职责」原则。

## 1. 修订总览 `[修订]`

| 编号 | 问题 | 修订落点（V1.2 → V1.3） |
|---|---|---|
| F1 | `Vec2` 导出来源未源码核实、缺完整可编译清单 | V1.2 §0/§5 → 本文 §2 |
| F2 | `measureLabel` restore 失败时「状态无污染」表述过强 | V1.2 §3/§7 → 本文 §3、§6 |
| F3 | `Infinity` 误判零长度、绘制与命中校验不统一 | V1.2 §4/§6/§7 → 本文 §4、§5、§6 |

## 2. F1：`Vec2` 公共导出来源与完整 `index.ts` 清单 `[修订]`

`[事实]` `Vec2` 已在 `types.ts` 显式重导出（见 §0），故 `index.ts` 全部类型从 force2d 内部模块汇总，无 `../vector2d/types` 直连、无重复导出、无命名冲突、无循环依赖。以下为**完整、可编译的公共导出清单**（显式导出，不使用 `export *`）：

```ts
// src/core/force2d/index.ts —— 类型导出（export type）
export type {
  Vec2, ScreenPoint, Insets, PlaneBounds, SurfaceMetrics, SurfaceFrame,
  ViewportMode, ViewportSpec, Viewport, ViewportFailureReason, ViewportResult,
  HitRect, HitTarget
} from './types'
export type { LabelOffset, LabelRect, LabelSpec, LabelPlacement, LabelLayoutInput } from './labels'
export type {
  LineStyle, ArrowStyle, ArcStyle, AngleArcGeometry, AngleArcOptions,
  AxesSpec, ProjectionSpec, CircleStyle, HandleStyle, TextStyle,
  LabelSize, ArrowGeometry
} from './primitives'
export type {
  SceneLineCap, SceneLineJoin, SceneLineStyle, SceneArrowStyle, SceneHandleStyle,
  SceneAxesSpec, VectorSegment, AuxLine, AngleArc, Handle, ScaleBarSpec, Scene2D,
  VectorSegmentView, AuxLineView, AngleArcView, HandleView, AxesView, ScaleBarView,
  Scene2DView, BuildHitTargetsOptions, ArrowGeometryValidation
} from './geometry'
export type { HitTestInput, HitResult } from './hitTest'
export type { RenderLabel, RenderOptions, RenderSceneInput } from './render'

// 运行时导出（export）
export { prepareSurface, clearSurface } from './surface'
export { DEFAULT_POINT_SCALE, createViewport, withPan } from './viewport'
export { DEFAULT_LABEL_MARGIN, MAX_LABEL_CANDIDATES, layoutLabels } from './labels'
export {
  SANS, MONO, DEFAULT_STROKE_COLOR, DEFAULT_FONT, DEFAULT_LINE_WIDTH,
  DEFAULT_ARROW_HEAD, DEFAULT_DASH, DEFAULT_HANDLE_RADIUS,
  drawLine, drawDashedLine, drawArrow, drawArrowGeometry,
  drawArc, drawAngleArc, drawAxes, drawProjection, drawCircle, drawHandle, drawText,
  measureLabel
} from './primitives'
export { projectScene, buildHitTargets, validateArrowGeometry } from './geometry'
export { hitTest } from './hitTest'
export { renderScene } from './render'
```

内部私有函数（`withContext`、`applyLineStyle`、`toArrowGeometry`、`mapLineStyle` 等）一律不导出。

## 3. F2：`measureLabel` 最终异常契约与 Canvas 状态保证边界 `[修订]`

接口签名、`LabelSize`、字体回退、`TextMetrics` 高度计算与非法输入规则**沿用 V1.1 §2 / V1.2 §3 不变**；删除 V1.2 中「Canvas 状态无可观察污染」的无条件表述，改为以下分层契约：

| 情形 | 行为 | Canvas 状态保证 |
|---|---|---|
| **A. 正常路径** | `save`、字体设置、`measureText`、`restore` 全部成功且尺寸合法 → 返回有效 `LabelSize` | `save/restore` 严格配对，状态恢复正常 |
| **B. 中间环节失败** | `save` 失败则不测量、不调用 `restore`；`font` 设置或 `measureText` 失败且 `save` 已成功 → **必须尝试 `restore`**；最终一律返回 `{ width: 0, height: 0 }` | 若 `restore` 成功则状态恢复；若 `restore` 失败不保证恢复 |
| **C. `restore` 失败** | 捕获异常、不向调用方传播，返回 `{ width: 0, height: 0 }`；不因 `finally` 正常结束而翻转为有效尺寸 | **不保证 Canvas 状态已恢复，不得声称状态无污染** |
| **D. 调用方** | 收到零尺寸视为测量失败，跳过该标签，不送入 `layoutLabels` 与绘制流程 | — |

保留全部既有异常规则：`save` 抛异常不测量不 restore；`font` 设置失败尝试 restore 返回零尺寸；`measureText` 抛异常尝试 restore 返回零尺寸；`restore` 抛异常捕获不逃逸；正常路径严格配对；测量失败不得因 `finally` 成功转为有效结果。`labels.ts` 仍保持纯数值布局，不调用 `measureText`、DOM 或 `measureLabel`。

## 4. F3：箭头几何校验顺序、状态分类与共享校验函数 `[修订]`

### 4.1 最小必要调整说明 `[修订]`

V1.2 中零长度判断先于有限性检查，`Infinity === Infinity` 会被误判为 `zero-length`；且绘制与命中各自判断合法性，存在分叉风险。为统一为**一套共享校验规则**，在 `geometry.ts` 新增纯数值函数 `validateArrowGeometry`，由 `drawArrowGeometry`、`renderScene`、`buildHitTargets` 共同调用。

为保持无环且不改动 `ArrowGeometry` 结构：校验函数入参取 `unknown`（天然支持「必需字段缺失/结构不完整」判定），因此 `geometry.ts` **无需导入 `primitives.ts` 的 `ArrowGeometry` 类型**；最小依赖调整仅为 `primitives.ts` 引入 `geometry.ts` 的这一个纯数值校验函数与结果类型（见 §5）。原 `drawArrow` 不依赖 `geometry.ts`，行为不变。

### 4.2 共享校验函数接口 `[修订]`

```ts
// src/core/force2d/geometry.ts（纯数值，不访问 Canvas、DOM 或 React）
export type ArrowGeometryValidation =
  | { status: 'valid-arrow'; tail: ScreenPoint; tip: ScreenPoint; shaftEnd: ScreenPoint; wings: readonly [ScreenPoint, ScreenPoint]; head: number }
  | { status: 'valid-no-arrow'; tail: ScreenPoint; tip: ScreenPoint }
  | { status: 'zero-length' }
  | { status: 'invalid' }

export function validateArrowGeometry(geometry: unknown): ArrowGeometryValidation
```
`VectorSegmentView` 与 `ArrowGeometry` 因包含同名几何字段，可直接作为 `unknown` 传入；返回的 `tail/tip/shaftEnd/wings/head` 为输入对象引用，**零数值复制、零重算**。

### 4.3 严格校验顺序 `[修订]`

1. **第一步：tail / tip 有限性（优先于零长度判断）**：`tail`、`tip` 必须存在且 `x`、`y` 均为有限数值；任一坐标为 `NaN`/`Infinity`/`-Infinity` 或字段缺失 → 直接 `invalid`，**不得进入零长度判断**。
2. **第二步：零长度判断**：仅当 `tail`、`tip` 均通过第一步后，才判断 `tail.x === tip.x && tail.y === tip.y`；成立 → `zero-length`。该判断优先于 `shaftEnd`/`wings`/`head` 校验，但**不得优先于第一步**。
3. **第三步：完整几何结构（非零矢量）**：
   - `shaftEnd` 必须存在且 `x`/`y` 有限（即使 `wings === null` 也必须满足）；
   - `wings` 与 `head` 字段必须存在（不允许残缺 `ArrowGeometry` 进入绘制流程）；
   - `wings === null` 为合法无箭头状态，此时**不使用 `head` 计算或补算箭头几何**（`head` 允许为 `null` 或有限正数；缺失或非有限非 `null` → `invalid`）；
   - `wings !== null` 时必须是含两个有限坐标的完整结构，且 `head` 必须为有限正数；
   - 任一不满足 → `invalid`。
4. **第四步：状态分类**：仅产生 `valid-arrow`、`valid-no-arrow`、`zero-length`、`invalid` 四类，确定性输出。

### 4.4 绘制分支与三方统一行为 `[修订]`

| 状态 | `drawArrowGeometry` | `renderScene` | `buildHitTargets` |
|---|---|---|---|
| `valid-arrow` | 绘制 `tail → shaftEnd` 轴线 + `tip, wings[0], wings[1]` 三角；不重算几何 | 调用 `drawArrowGeometry(ctx, toArrowGeometry(view), mappedArrowStyle)` | 按 `tail/tip` 生成 `segment` 及按 `hitEndpoints` 生成 `endpoint` 目标 |
| `valid-no-arrow` | 只绘制 `tail → tip` 普通线段；不补算 `shaftEnd`/`wings`、不调用 `drawArrow` | 只绘制普通 `tail → tip` 线段（同一校验结果） | 按 `tail/tip` 生成命中目标 |
| `zero-length` | 不绘制任何几何，不产 NaN/Infinity | 跳过该矢量绘制 | 不生成该矢量的端点或线段命中目标 |
| `invalid` | 不绘制、不修复、不重算，不产 NaN/Infinity，不抛异常 | 跳过该矢量绘制，不退化调用 `drawArrow`、不以 `drawLine` 替代 | 不生成该矢量的命中目标 |

`drawArrowGeometry`、`renderScene`、`buildHitTargets` 均调用同一个 `validateArrowGeometry`，不复制不同判断逻辑；其余场景成员继续正常绘制/派生。绘图状态沿用 V1.2 §4：`withContext` 成对 `save/restore`，三角填充前显式 `ctx.setLineDash([])`。

## 5. 修订后完整依赖图 `[修订]`

更新 V1.2 §6，唯一新增边为 `primitives.ts → geometry.ts`（纯数值校验函数与结果类型）；`geometry.ts` 仍不依赖 `primitives.ts`，故**无循环依赖**：

```text
types.ts
  ↑
  ├── surface.ts
  ├── viewport.ts
  ├── labels.ts
  ├── geometry.ts
  ├── hitTest.ts
  ├── primitives.ts ──→ geometry.ts（仅 validateArrowGeometry 与 ArrowGeometryValidation 类型）
  └── render.ts

geometry.ts  → ./types（纯类型，含 HitRect/HitTarget/ScreenPoint）、./labels（LabelPlacement 纯类型）
              不依赖 primitives.ts、hitTest.ts、render.ts
hitTest.ts   → 仅 ./types（纯类型）
              不依赖 labels.ts、geometry.ts、render.ts
render.ts    → ./types、./surface、./geometry、./labels（RenderLabel 相关类型）、./primitives
              不依赖 hitTest.ts
primitives.ts→ ./types（ScreenPoint 纯类型）、./geometry（纯数值校验）
              不依赖 render.ts、hitTest.ts、labels.ts
index.ts     → 最上层，显式汇总，不用 export *，无循环依赖
```
V1.2 §6 的 Step 1–6 实施顺序不变，Step 1 追加 `validateArrowGeometry` 与 `ArrowGeometryValidation` 的新增设计。全部模块禁止依赖 `kinematics2d/**`、`src/modules/**`、React、Three.js 与新增第三方依赖。

## 6. 修订后阶段2D专项测试要求 `[修订]`

V1.2 §7 全部测试要求保留，并同步修正/新增：

| 项 | 测试要求 |
|---|---|
| F1 | ① 核实 `Vec2` 已在 `types.ts` 显式重导出；② `index.ts` 所有类型导出均有真实来源；③ 无重复导出与命名冲突；④ 静态依赖检查无循环依赖 |
| F2 | ① `save` 抛异常返回零尺寸且不调用 `restore`；② `font` 设置失败尝试 `restore` 并返回零尺寸；③ `measureText` 失败尝试 `restore` 并返回零尺寸；④ `restore` 失败返回零尺寸、异常不逃逸、**不再断言状态必然无污染**；⑤ 正常路径 `save/restore` 严格配对且状态恢复；⑥ 中间失败不因 `finally` 正常执行而返回有效尺寸；⑦ 调用方跳过零尺寸标签 |
| F3 | ① `tail/tip` 为 `Infinity` → `invalid`（非 `zero-length`）；② `tail/tip` 为 `NaN` → `invalid`；③ `tail/tip` 字段缺失 → `invalid`；④ 有限且重合 → `zero-length`；⑤ 非零矢量 `shaftEnd` 缺失 → `invalid`；⑥ `wings===null` 且其余必需字段合法 → `valid-no-arrow`；⑦ `wings===null` 但 `shaftEnd` 非法 → `invalid`；⑧ `wings!==null` 坐标非法 → `invalid`；⑨ `wings!==null` 但 `head` 非有限或非正 → `invalid`；⑩ `drawArrowGeometry`/`renderScene`/`buildHitTargets` 使用同一校验结果；⑪ `valid-no-arrow` 只绘制 `tail→tip` 普通线段；⑫ `zero-length` 不生成绘制几何与命中目标；⑬ `invalid` 不生成绘制几何与命中目标；⑭ 不产 NaN/Infinity、不抛异常；⑮ 原 `drawArrow` 兼容性测试继续通过 |

## 7. 保持不变的设计 `[沿用]`

本任务书 §五所列 27 项全部沿用 V1.2，不重新讨论。要点索引：V1.0 §1/§3/§4/§6/§10/§11/§12/§15；V1.1 §2/§4/§5/§6/§7/§8/§9/§10/§11；V1.2 §2/§3/§4/§5/§6/§7。

## 8. 剩余待决定事项与开发授权状态 `[待决定]`

1. **阶段2D 仍未获开发授权**：需等待 V1.3 交 ChatGPT 独立审查，确认所有接口、类型归属、异常边界与箭头几何校验规则闭合后，由用户明确授权方可实施。
2. **实施时对已验收文件的仅追加授权**：`types.ts` 追加 `HitRect`/`HitTarget`；`primitives.ts` 追加 `measureLabel`/`LabelSize`/`ArrowGeometry`/`drawArrowGeometry` 及对 `geometry.ts` 校验函数的引用。
3. **继承未决项**：`arcSegmentCount` 实机精度验证、哪些模型显式开启 `hitEndpoints`、`ScaleBarSpec.text` 单位文案、阶段2D 测试脚本组织方式。
4. **`[冻结/待执行]` 阶段2E** 由用户在 iPad Safari 真机验收，ChatGPT 制定项目并审查；自动化与模拟视口不可替代。
5. **`[事实]` 历史基线** `ticker-f2b.test.mjs:321`、`ticker-f2c.test.mjs:320` 两项全量测试失败保持不变，不得为消除失败修改既有测试。

## 9. 源码未修改、Git状态与只读核查证明 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改；HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- `src/core/force2d/` 仍仅为 5 个已验收文件；`geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts` 均未创建；`types.ts`/`primitives.ts`/`labels.ts`/`surface.ts`/`viewport.ts` 与两份阶段测试脚本均未改动。
- 只读证据：`types.ts:9–10`（`import type { Vec2 }` + `export type { Vec2 }`）、`src/core/vector2d/types.ts:9`（`Vec2` 权威定义）、`primitives.ts:164–173,209–254`、V1.0 §13/§15、V1.1 §2/§4/§9/§10/§11、V1.2 §2/§3/§4/§5/§6/§7。
- 无 Git commit/push/tag/Release、无部署、无新增依赖；本次仅新增本报告文档。

**V1.3 最终接口冻结完成即停止**，不得进入阶段2D代码开发，不得执行 Git 归档或部署，等待将本报告交 ChatGPT 独立审查与用户明确授权。
