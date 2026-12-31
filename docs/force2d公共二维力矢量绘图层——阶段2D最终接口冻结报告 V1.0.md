# force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.0

> 增量版：阶段2A/2A.1/2A.2 冻结契约、阶段2B/2C 实施报告与《阶段2D接口设计与集成边界核查报告 V1.0》中未改事项见上；本文只写本次正式裁定与**可直接作为阶段2D开发依据的最终接口冻结**。
> 标注：`[事实]` 源码/状态实测；`[冻结]` 冻结契约；`[建议]` 实现细则建议；`[待决定]` 仍未解决的问题。
> 本任务**仅修订设计文档**，不修改源码与测试，不进入阶段2D开发。

## 0. 基线与依据 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 为空。`src/core/force2d/` 仍为 5 个文件（`types.ts`/`surface.ts`/`viewport.ts`/`primitives.ts`/`labels.ts`），无 `geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts`。依据为本任务书所列 5 份报告。

## 1. 本次正式确认的决策 `[冻结]`

| 编号 | 裁定 |
|---|---|
| U-D1 | **采纳方案A**：阶段2D 允许对已验收 `primitives.ts` 做**仅追加**修改，新增 `measureLabel(ctx, text, font?)`；`labels.ts` 保持纯数值、零测量 |
| U-D2 | **采纳 `RenderLabel`**：`{ placement: LabelPlacement; text: string; style?: TextStyle }`；不再额外传 `LabelSpec[]` 按 id 关联；id 由 `placement.id` 提供 |
| U-D3 | **新增 `src/core/force2d/geometry.ts`**：统一几何中间层，负责 `Scene2D`/`Scene2DView` 类型、`projectScene`、`buildHitTargets`；不依赖 Canvas 绘图原语、DOM、`hitTest.ts` 或 `render.ts` |
| U-D4 | **一次投影、共享消费**：`projectScene` 只调用一次生成 `Scene2DView`；`renderScene` 与 `buildHitTargets` 消费同一份 `Scene2DView` 与同一份 `LabelPlacement` |

已确认且不再讨论：方案B（独立实现、不依赖 `kinematics2d`、允许少量稳定原语重复）、阶段2E 由用户 iPad Safari 真机验收、阶段2C 验收通过不返工、禁止依赖 `src/modules`/React/Three.js/新增第三方依赖。

## 2. measureLabel 完整接口与回退策略 `[冻结]`

在阶段2D 仅追加至 `primitives.ts`：

```ts
export interface LabelSize { width: number; height: number }
export function measureLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  font?: string,
): LabelSize
```

**行为契约 `[冻结]`**
1. `font` 缺省时使用 `DEFAULT_FONT`（`primitives.ts:19`），与 `drawText` 同一字体字符串；调用方传自定义字体时须在 `RenderLabel.style.font` 中保持同值。
2. 使用 `ctx.measureText(text)`；`width = metrics.width`，须为有限非负数。
3. `height` 优先取 `actualBoundingBoxAscent + actualBoundingBoxDescent`；仅当二者为有限数且和 `> 0` 时采用。
4. **字体尺寸回退策略**：从实际使用的 `font` 字符串解析首个 `<正数>px` 字体尺寸（`/(?:^|\s)(\d+(?:\.\d+)?)px(?:\s|$)/`）；解析成功且有限 `>0` 时 `height = 解析值`；否则回退 `12`（`DEFAULT_FONT` 字号）。任何情况下 `height` 为有限正数。
5. 非法输入：`text` 非字符串、`ctx` 为空或 `measureText` 不可用 → 返回 `{ width: 0, height: 0 }`；`metrics.width` 或字形高度非有限/负数 → 按 0 或回退值归一，绝不返回 NaN/Infinity。
6. 状态保护：`ctx.save()` → `ctx.font = fontToUse` → `ctx.measureText(text)` → `ctx.restore()`；绝不读 DOM/window 或布局信息，绝不调用 `setTransform/scale/translate/rotate`，不污染 `font` 等绘图状态。
7. `labels.ts` 仍只接收调用方提供的 `size`，不调用本函数。

## 3. RenderLabel 完整类型 `[冻结]`

```ts
// render.ts（或 index.ts 统一汇总导出）
export interface RenderLabel {
  placement: LabelPlacement   // 来自 layoutLabels，唯一标签几何来源
  text: string                // 实际显示文字
  style?: TextStyle           // 可选文字绘制样式（primitives.ts）
}
```

- `id` 由 `placement.id` 提供，**不额外维护第二份 id**。
- `renderScene` 不调用 `layoutLabels`、不调用 `measureLabel`；绘制位置直接使用 `placement`，标签命中矩形也直接使用同一份 `placement`（见 §10、§12）。
- 文字绘制定位约定：基线点 `x = placement.x`、`y = placement.y + placement.height / 2`；默认 `align = style?.align ?? 'left'`、`baseline = style?.baseline ?? 'middle'`、`font = style?.font ?? options?.font ?? DEFAULT_FONT`、`color = style?.color ?? DEFAULT_STROKE_COLOR`；由 `renderScene` 调用 `drawText`。

## 4. Scene2D 完整类型定义 `[冻结]`

`geometry.ts` 定义纯值样式类型，**不引用 `primitives.ts` 的样式类型，不引用 DOM 的 `CanvasLineCap`/`CanvasLineJoin`**，避免任何模块耦合；`render.ts` 负责将其映射为 `primitives.ts` 的 `LineStyle`/`ArrowStyle`/`HandleStyle`（字段同形、兼容透传）。视觉缺省值归属 `primitives.ts`，`geometry.ts` 不填视觉默认常量。

```ts
import type { PlaneBounds, ScreenPoint, Vec2, Viewport } from './types'
import type { LabelPlacement } from './labels'

export type SceneLineCap = 'butt' | 'round' | 'square'
export type SceneLineJoin = 'round' | 'bevel' | 'miter'

export interface SceneLineStyle {
  color?: string
  lineWidth?: number                 // CSS px（视觉）
  dash?: readonly number[] | null    // CSS px（视觉）
  alpha?: number
  lineCap?: SceneLineCap
  lineJoin?: SceneLineJoin
}

export interface SceneArrowStyle extends SceneLineStyle {
  head?: number                      // CSS px（视觉翼长，非物理单位）
  dashed?: boolean
}

export interface SceneHandleStyle {
  fill?: string
  stroke?: string
  radius?: number                    // CSS px（视觉半径，与命中半径独立）
  lineWidth?: number
  alpha?: number
}

export interface SceneAxesSpec {
  show?: boolean                     // 默认 true
  origin: Vec2                       // 物理原点
  bounds: PlaneBounds                // 物理绘图区范围
  showArrows?: boolean               // 默认 true
  arrowHead?: number                 // CSS px，默认 8
  style?: SceneLineStyle
}

export interface Scene2D {
  axes?: SceneAxesSpec
  auxLines?: readonly AuxLine[]
  arcs?: readonly AngleArc[]
  vectors?: readonly VectorSegment[]
  handles?: readonly Handle[]
  scaleBar?: ScaleBarSpec
}
```

所有 `Vec2` 坐标为**物理坐标，单位由模型层决定**，`force2d` 不感知 N/m/s；所有 `ScreenPoint`、`lineWidth`、`dash`、`head`、`radius` 为 **CSS px**。`Scene2D` 不含 React 状态、教学状态或命中半径默认常量。

## 5. Scene2DView 完整类型定义 `[冻结]`

```ts
export interface VectorSegmentView {
  id: string
  tail: ScreenPoint                  // 尾端 = viewport.toScreen(start)
  tip: ScreenPoint                   // 箭尖 = viewport.toScreen(end)
  shaftEnd: ScreenPoint              // 箭头基线（轴绘制终点）
  wings: readonly [ScreenPoint, ScreenPoint] | null  // 两翼几何；无箭头时为 null
  head: number | null                // 实际箭头翼长 CSS px；无箭头时为 null
  style?: SceneLineStyle
  arrowStyle?: SceneArrowStyle
  hit?: boolean
  hitEndpoints?: 'both' | 'start' | 'end' | 'none'
  priority?: number
  hitRadius?: number
  endpointPriority?: number
  endpointHitRadius?: number
}

export interface AuxLineView {
  id: string
  start: ScreenPoint                 // = viewport.toScreen(start)
  end: ScreenPoint                   // = viewport.toScreen(end)
  style?: SceneLineStyle
  hit?: boolean
  priority?: number
  hitRadius?: number
}

export interface AngleArcView {
  id: string
  center: ScreenPoint                // = viewport.toScreen(center)
  radius: number                     // CSS px = 物理 radius * viewport.scale
  startAngle: number                 // 屏幕角（rad）
  endAngle: number                   // 屏幕角（rad）
  anticlockwise: boolean             // 屏幕系方向
  style?: SceneLineStyle
  hit?: boolean
  hitPolyline: readonly ScreenPoint[] // 一次性采样的屏幕折线，供命中派生
  priority?: number
  hitRadius?: number
}

export interface HandleView {
  id: string
  center: ScreenPoint                // = viewport.toScreen(center)
  style?: SceneHandleStyle
  hit?: boolean
  priority?: number
  hitRadius?: number                 // 命中半径 CSS px（默认由 hitTest 施加 22）
}

export interface AxesView {
  left: number; right: number; top: number; bottom: number // CSS px
  origin: ScreenPoint
  showArrows?: boolean
  arrowHead?: number
  style?: SceneLineStyle
}

export interface ScaleBarView {
  anchor: ScreenPoint                // CSS px 屏幕锚点（左上角）
  start: ScreenPoint                 // = anchor
  end: ScreenPoint                   // = { x: anchor.x + screenLength, y: anchor.y }
  physicalLength: number             // 物理长度（来源信息）
  screenLength: number               // CSS px = physicalLength * viewport.scale
  text: string
  style?: SceneLineStyle
}

export interface Scene2DView {
  axes?: AxesView
  auxLines: readonly AuxLineView[]
  arcs: readonly AngleArcView[]
  vectors: readonly VectorSegmentView[]
  handles: readonly HandleView[]
  scaleBar?: ScaleBarView
}
```

- `Scene2DView` 全部坐标为 **CSS px**，`id` 与 `Scene2D` 对应成员一致。
- `renderScene` 与 `buildHitTargets` 不得再访问 `Scene2D` 原始物理字段，也不得重新调用 `viewport.toScreen`。

## 6. 五类场景成员完整定义 `[冻结]`

### 6.1 VectorSegment
```ts
export interface VectorSegment {
  id: string
  start: Vec2                        // 物理坐标
  end: Vec2                          // 物理坐标
  style?: SceneLineStyle             // 普通线段样式
  arrowStyle?: SceneArrowStyle       // 提供则绘制箭头；覆盖线样式
  hit?: boolean                      // 是否参与命中，默认 true
  hitEndpoints?: 'both' | 'start' | 'end' | 'none' // 生成 endpoint 目标，默认 'none'
  priority?: number                  // 命中优先级，默认 0
  hitRadius?: number                 // 命中半径 CSS px，默认 22（半径）
  endpointPriority?: number          // endpoint 目标优先级，默认取 priority
  endpointHitRadius?: number         // endpoint 目标半径，默认取 hitRadius
}
```
`hitEndpoints` 为 `'both'`/`'start'`/`'end'` 时，派生 `endpoint` 目标的 id 分别为 `${id}:start`、`${id}:end`，center 取投影后的 `tail`/`tip`。`segment` 目标取 `start=tail`、`end=tip`（不是基线或翼），避免尖端视觉与命中偏差。

### 6.2 AuxLine
```ts
export interface AuxLine {
  id: string
  start: Vec2; end: Vec2             // 物理坐标
  style?: SceneLineStyle             // 线型/颜色/线宽；dash 缺省由 primitives.drawDashedLine 施加 [6,5]
  hit?: boolean                      // 是否参与命中，默认 false
  priority?: number
  hitRadius?: number
}
```
`hit=true` 时生成 `{id, part:'segment', start, end}`（CSS px），`segment` 退化为零长度时由 `hitTest` 按点规则处理。

### 6.3 AngleArc
```ts
export interface AngleArc {
  id: string
  center: Vec2                       // 物理坐标
  radius: number                     // 物理长度，>0；投影为 CSS px = radius * viewport.scale
  startAngle: number                 // 物理角（rad），0=+x，正角朝物理 +y（数学逆时针）
  endAngle: number                   // 物理角（rad）
  anticlockwise?: boolean            // 物理系扫掠方向，默认 false（物理顺时针）
  style?: SceneLineStyle
  hit?: boolean                      // 是否参与命中，默认 false
  arcSegmentCount?: number           // hit=true 时弧采样段数，默认 12，上限 32
  priority?: number
  hitRadius?: number
}
```
角度转换详见 §8。`hit=true` 时，`projectScene` 一次性采样 `hitPolyline`，`buildHitTargets` 按相邻点登记 `segment` 目标，id 为 `${arc.id}:${i}`（`i=0..n-1`），不新增 `HitTarget.part` 类型。

### 6.4 Handle
```ts
export interface Handle {
  id: string
  center: Vec2                       // 物理坐标
  style?: SceneHandleStyle           // visual radius/fill/stroke，视觉半径默认由 primitives 施加 5
  hit?: boolean                      // 默认 true
  priority?: number                  // 默认 0
  hitRadius?: number                 // 命中半径 CSS px，默认 22（半径；直径 44）
}
```
**视觉半径与命中半径严格分离**：`style.radius` 仅影响 `drawHandle` 的圆大小；`hitRadius` 仅影响 `hitTest` 的命中距离，扩大 `hitRadius` 不得改变绘制尺寸（2A.2 F3）。

### 6.5 ScaleBarSpec
```ts
export interface ScaleBarSpec {
  show?: boolean                     // 默认 false（仅显式 show:true 绘制）
  anchor: ScreenPoint                // CSS px 屏幕锚点（左上角），位置不随视口变化
  physicalLength: number             // 物理长度，>0
  text: string                       // 显示文本（由模型层给出，如 "1 N"）
  style?: SceneLineStyle             // 颜色与线宽
}
```
屏幕长度 = `physicalLength * viewport.scale`（CSS px），由 `projectScene` 写入 `ScaleBarView.screenLength/end`；**位置用屏幕 CSS px，长度由物理长度经 viewport.scale 换算**，不得混用。不参与命中。

## 7. 箭头几何统一计算规则 `[冻结]`

唯一公式同时约束 `geometry.ts:projectScene` 与既有 `primitives.ts:209–254:drawArrow`（实测一致，不得分叉）：

```text
dx = tip.x - tail.x ; dy = tip.y - tail.y ; len = hypot(dx, dy)
若 len 非有限或 <= 0：shaftEnd = tip, wings = null, head = null（不绘制箭头）
ux = dx/len ; uy = dy/len ; nx = -uy ; ny = ux
head = min(positiveOr(arrowStyle.head, 10), len * 0.45)   // CSS px
shaftEnd = { x: tip.x - ux*head, y: tip.y - uy*head }
wing = head * 0.45
wings = [
  { x: shaftEnd.x + nx*wing, y: shaftEnd.y + ny*wing },
  { x: shaftEnd.x - nx*wing, y: shaftEnd.y - ny*wing }
]
```
- `tail` = `viewport.toScreen(start)`，`tip` = `viewport.toScreen(end)`；箭尖精确落在 `tip`。
- `projectScene` 把 `tail/tip/shaftEnd/wings/head` 写入 `VectorSegmentView`；`renderScene` 调用 `drawArrow(ctx, tail, tip, mappedStyle)`（轴画至 `shaftEnd`，三角为 `tip+wings`），**不自行计算三角几何**；`buildHitTargets` 用 `tail/tip` 生成 `segment` 与可选 `endpoint` 目标。
- 阶段2D 专项测试须断言 `drawArrow` 实际绘制的 `shaftEnd`/`wings` 与 `VectorSegmentView` 逐项相等（零长度矢量断言无绘制、无 NaN）。

## 8. 物理角度与屏幕角度转换规则 `[冻结]`

物理系 x 右正、y 上正；屏幕系 x 右正、y 下正；`toScreen(p) = { x: origin.x + p.x*scale, y: origin.y - p.y*scale }`。物理角 `θ` 的点 `(r cosθ, r sinθ)` 投影后为屏幕 `(r_s cosθ, -r_s sinθ)`（其中 `r_s = r * scale`），等价于屏幕角 `-θ`，且**扫掠顺逆时针翻转**：

```text
radiusScreen       = radius * viewport.scale            // CSS px
centerScreen       = viewport.toScreen(center)
startAngleScreen   = -startAngle                        // rad
endAngleScreen     = -endAngle                          // rad
anticlockwiseScreen = !anticlockwise                    // anticlockwise 缺省 false（物理顺时针）
```
示例：物理角 `0 → π/2`、物理逆时针（`anticlockwise:true`）表示从物理 +x 扫到物理 +y；屏幕上为 `0 → -π/2`、`anticlockwiseScreen=false`（屏幕顺时针，视觉从右向上），方向不反转。

`renderScene` 对 `AngleArcView` 调用 `drawArc(ctx, center, radius, startAngle, endAngle, { ...style, anticlockwise })`，**不得调用 `drawAngleArc` 重新按三点求最短扫掠**（那会丢失模型指定的扫掠方向）。`projectScene` 对 `hit=true` 的弧按 `startAngleScreen → endAngleScreen`、`anticlockwiseScreen` 均匀采样 `arcSegmentCount+1` 个点写入 `hitPolyline`；非法半径/角度逐项跳过。

## 9. projectScene 完整输入输出契约 `[冻结]`

```ts
export function projectScene(scene: Scene2D, viewport: Viewport): Scene2DView
```
- **输入**：`scene`（物理坐标 + 显示样式）、`viewport`（`viewport.ts` 已验收产物，提供唯一 `toScreen`/`toPhysical`）。
- **输出**：`Scene2DView`（全 CSS px，成员 id 与输入一致，数组按输入顺序确定）。
- **纯数值**：不读 DOM/window/Canvas，不绘图，不调用 `primitives.ts`/`hitTest.ts`/`render.ts`；不修改输入；**不复制 viewport 坐标映射公式**，所有物理→屏幕换算仅调用 `viewport.toScreen`。
- **异常**：任一成员坐标/半径/角度/样式数值非有限、半径或物理长度 ≤0 → 跳过该成员；`axes` 的物理 `bounds` 投影为 `left=toScreen({x:xMin,y:yMax}).x`、`right=toScreen({x:xMax,y:yMin}).x`、`top=toScreen({x:xMin,y:yMax}).y`、`bottom=toScreen({x:xMax,y:yMin}).y`；不抛异常、不产 NaN。
- **唯一性**：每次渲染/命中只调用一次，产出唯一 `Scene2DView` 供双方消费。

## 10. buildHitTargets 完整输入输出契约 `[冻结]`

```ts
export interface BuildHitTargetsOptions {
  labelPriority?: number   // 标签命中优先级，默认 0
}
export function buildHitTargets(
  view: Scene2DView,
  labels: readonly LabelPlacement[],
  options?: BuildHitTargetsOptions,
): readonly HitTarget[]
```
- **输入**：同一份 `Scene2DView` 与同一份 `LabelPlacement[]`（不得重新投影或重新布局）。
- **输出**：`HitTarget[]`（判别联合见 §11），确定性生成顺序：`handle` → `endpoint`（矢量起止点，按 `hitEndpoints`）→ `label` → `segment`（矢量）→ `segment`（辅助线）→ `segment`（弧采样折线）。
- **坐标来源**：`handle.center` 直接取 `HandleView.center`；`endpoint.center` 直接取 `VectorSegmentView.tail/tip`；`segment.start/end` 直接取 `VectorSegmentView.tail/tip`、`AuxLineView.start/end`、`AngleArcView.hitPolyline` 相邻点；`label.rect` 直接取 `LabelPlacement` 的 `{x,y,width,height}`，`id = placement.id`。
- `hitRadius` 仅透传显式值，缺省由 `hitTest` 施加默认 22（半径）；`priority` 缺省 0。纯数值、不读 DOM、不修改输入、不依赖 `hitTest.ts` 或 `render.ts`。

## 11. hitTest 完整接口和排序规则 `[冻结]`（2A.2 F2/F3）

```ts
export type HitTarget =
  | { id: string; part: 'endpoint' | 'handle'; center: ScreenPoint; priority?: number; hitRadius?: number }
  | { id: string; part: 'segment'; start: ScreenPoint; end: ScreenPoint; priority?: number; hitRadius?: number }
  | { id: string; part: 'label'; rect: LabelRect; priority?: number }

export interface HitTestInput { targets: readonly HitTarget[]; point: ScreenPoint }
export interface HitResult { id: string; part: HitTarget['part']; distance: number; priority: number }
export function hitTest(input: HitTestInput): HitResult | null
```
- 判定：`endpoint`/`handle` `|point-center| ≤ hitRadius`；`segment` 点到线段最短距离 `≤ hitRadius`（`start===end` 按点命中 `|point-start|`，不产 NaN）；`label` 点在 `rect` 内（`distance=0`）。
- 默认 `hitRadius = 22 CSS px`（**半径**，有效直径 `44 CSS px`，Apple HIG 44 pt 基线）；`visualSize` 仅由场景样式与 `primitives.ts` 决定，两者严格分离。
- 排序：`priority` 降序 → `part` 固定序 `handle > endpoint > label > segment` → `distance` 升序 → `id` code-unit 字典序；首个命中返回。
- 非法跳过：`point` 非有限直接 `null`；`id` 非非空字符串、未知 `part`、几何坐标非有限、`label.rect.width/height ≤0` 或非有限、`hitRadius` 非有限或 `<0` → 跳过；全部跳过或空数组 → `null`。
- 纯数值函数；不读 DOM、不处理 pointer/touch 事件与拖动生命周期；触控/鼠标坐标由模型层用 `canvas.getBoundingClientRect()` 换算为 CSS px 后传入。

## 12. renderScene 完整接口和绘制顺序 `[冻结]`

```ts
export interface RenderOptions {
  clear?: boolean        // 默认 true
  showAxes?: boolean     // 默认 true
  showAux?: boolean      // 默认 true；同时控制第 2 层 auxLines 与第 3 层 arcs（沿用 2A.1 §6）
  showVectors?: boolean  // 默认 true
  showHandles?: boolean  // 默认 true
  showLabels?: boolean   // 默认 true
  showScale?: boolean    // 默认 true
  font?: string          // 标签缺省字体，默认 DEFAULT_FONT
}
export interface RenderSceneInput {
  ctx: CanvasRenderingContext2D
  surface: SurfaceMetrics
  view: Scene2DView      // 必须由 projectScene 生成，不得传原始 Scene2D
  labels?: readonly RenderLabel[]
  options?: RenderOptions
}
export function renderScene(input: RenderSceneInput): void
```
- 不接收原始 `Scene2D`，不调用 `projectScene`/`layoutLabels`/`measureLabel`，不读 DOM，不接管物理/教学/React 状态，不修改输入对象。
- **绘制顺序**：
  0. `clear`（`clearSurface(ctx, surface)`，F5 三步，默认 true）
  1. `axes`（`drawAxes(ctx, view.axes)`）
  2. `auxLines`（逐条 `drawDashedLine`）
  3. `arcs`（逐条 `drawArc(ctx, center, radius, startAngle, endAngle, { ...style, anticlockwise })`）
  4. `vectors`（有 `arrowStyle` 调 `drawArrow(ctx, tail, tip, ...)`，否则 `drawLine(ctx, tail, tip, ...)`）
  5. `handles` 与选中反馈（选中反馈仅由场景样式注入；`drawHandle`）
  6. `labels`（逐条 `drawText(ctx, label.text, placement.x, placement.y + placement.height/2, ...)`）
  7. `scaleBar` 及视口提示（`drawLine(ctx, start, end, ...)` + `drawText`）
- 异常场景成员逐项安全跳过（坐标/尺寸非有限、非法颜色），不抛异常、不产 NaN；`renderScene` 外层再包 `save/restore`，`primitives.ts` 已逐函数保护并显式清虚线。
- 坐标唯一性：`view` 中全部为 CSS px，`renderScene` 不做任何物理换算。

## 13. index.ts 公共导出清单 `[冻结]`

显式导出，**不使用 `export *`**；区分 `export type` 与 `export`；不暴露模块内部辅助函数；无循环依赖。

```ts
// 类型导出（export type）
export type { Vec2, ScreenPoint, Insets, PlaneBounds, SurfaceMetrics, SurfaceFrame,
  ViewportMode, ViewportSpec, Viewport, ViewportFailureReason, ViewportResult } from './types'
export type { LabelOffset, LabelRect, LabelSpec, LabelPlacement, LabelLayoutInput } from './labels'
export type { LineStyle, ArrowStyle, ArcStyle, AngleArcGeometry, AngleArcOptions,
  AxesSpec, ProjectionSpec, CircleStyle, HandleStyle, TextStyle,
  LabelSize } from './primitives'
export type { SceneLineCap, SceneLineJoin, SceneLineStyle, SceneArrowStyle, SceneHandleStyle,
  SceneAxesSpec, VectorSegment, AuxLine, AngleArc, Handle, ScaleBarSpec, Scene2D,
  VectorSegmentView, AuxLineView, AngleArcView, HandleView, AxesView, ScaleBarView,
  Scene2DView, BuildHitTargetsOptions } from './geometry'
export type { HitTarget, HitTestInput, HitResult } from './hitTest'
export type { RenderLabel, RenderOptions, RenderSceneInput } from './render'

// 运行时导出（export）
export { prepareSurface, clearSurface } from './surface'
export { DEFAULT_POINT_SCALE, createViewport, withPan } from './viewport'
export { DEFAULT_LABEL_MARGIN, MAX_LABEL_CANDIDATES, layoutLabels } from './labels'
export { SANS, MONO, DEFAULT_STROKE_COLOR, DEFAULT_FONT, DEFAULT_LINE_WIDTH,
  DEFAULT_ARROW_HEAD, DEFAULT_DASH, DEFAULT_HANDLE_RADIUS,
  drawLine, drawDashedLine, drawArrow, drawArc, drawAngleArc,
  drawAxes, drawProjection, drawCircle, drawHandle, drawText,
  measureLabel } from './primitives'
export { projectScene, buildHitTargets } from './geometry'
export { hitTest } from './hitTest'
export { renderScene } from './render'
```
`index.ts` 位于依赖图最上层，仅汇总；内部私有函数（`makeViewport`、`applyLineStyle`、`withContext`、`colorOr`、`safeDash`、`clampByAvailableArea`、`buildCandidates`、`intersectionArea` 等）一律不导出。

## 14. 一次投影、绘制与命中共享几何的完整数据流 `[冻结]`

```text
模型层 buildPlan(input)
  │  Scene2D（物理坐标 + 显示样式）
  ▼
projectScene(scene, viewport)  ← 唯一一次调用，唯一物理→屏幕换算
  │  Scene2DView（全 CSS px）
  ├───────────────────────────────┐
  ▼                               ▼
renderScene(view, labels)       buildHitTargets(view, labels)
  │  draw* 原语                    │  HitTarget[]（全 CSS px）
  ▼                               ▼
实际绘制                        hitTest({targets, point})
                                  │  HitResult | null
                                  ▼
                               模型层交互响应（React 状态由模型层持有）

标签独立流程：
Scene2DView → 生成 LabelSpec[]（anchor 取已投影 CSS px）
  → 调用方 measureLabel（primitives.ts）→ size
  → layoutLabels → LabelPlacement[]（唯一一次布局）
  ├──→ RenderLabel{ placement, text, style? } → renderScene 文字绘制
  └──→ buildHitTargets 直接取 placement → label 命中矩形
```

**不变量 `[冻结]`**：①`projectScene` 只调用一次；②`renderScene` 与 `buildHitTargets` 消费同一份 `Scene2DView`，不得各自计算矢量端点/手柄中心/线段位置/箭头几何；③标签布局只执行一次，绘制与命中使用同一份 `LabelPlacement`；④同一场景对象 id 在 `Scene2D → Scene2DView → LabelPlacement/HitTarget → HitResult` 中可追踪；⑤禁止在 `render.ts`/`hitTest.ts` 重新实现物理→屏幕映射。

## 15. 阶段2D开发文件清单与依赖关系 `[冻结]`

| Step | 文件 | 职责与依赖 |
|---|---|---|
| 1 | **新增** `src/core/force2d/geometry.ts` | `Scene2D`/`Scene2DView` 类型、`projectScene`、`buildHitTargets`；仅依赖 `./types` 与 `./labels` 的纯类型 |
| 2 | **新增** `src/core/force2d/hitTest.ts` + 专项测试 | `HitTarget`/`hitTest`；仅依赖 `./types` 的纯类型 |
| 3 | **仅追加** `src/core/force2d/primitives.ts` | 新增 `measureLabel`、`LabelSize`；不改既有函数 |
| 4 | **新增** `src/core/force2d/render.ts` + 专项测试 | `RenderLabel`/`RenderOptions`/`RenderSceneInput`/`renderScene`；依赖 `surface`、`viewport`(类型)、`geometry`(类型)、`labels`(类型)、`primitives`、`types` |
| 5 | **新增** `src/core/force2d/index.ts` | 显式公共导出清单（§13） |
| 6 | 验证 | 全量测试、依赖边界检查、28 项冻结 SHA256 校验；与 2B/2C 历史基线对比 |

依赖方向（无环）：`types ← {surface, viewport, labels, primitives, geometry, hitTest}`；`geometry` **不依赖** `primitives`/`hitTest`/`render`；`hitTest` 不依赖 `geometry`/`render`；`render` 不依赖 `hitTest`；`index` 处于最上层。全部模块禁止依赖 `kinematics2d/**`、`src/modules/**`、React、Three.js 与新增第三方依赖。

## 16. 所有仍未解决的问题 `[待决定]`

1. `[建议]` `RenderOptions.showAux` 沿用 2A.1 §6 合并控制 `auxLines` 与 `arcs`（第 2/3 层）；若未来需要分别开关，须另行授权修订 `RenderOptions`。
2. `[建议]` `AngleArc.arcSegmentCount` 默认 12、上限 32；弧命中以折线近似，是否需要更高精度待实机交互验证。
3. `[建议]` `VectorSegment.hitEndpoints` 默认 `'none'`；哪些模型需要起止端点作为拖拽目标，由模型层显式开启。
4. `[建议]` `ScaleBarSpec.text` 单位文案由模型层提供；公共层不做单位换算或物理语义推断。
5. `[建议]` 阶段2D 测试脚本组织（单一 `force2d-stage2d.test.mjs` 或按模块拆分）待实施时确定。
6. `[冻结/待执行]` 阶段2E 真机 iPad Safari 验收项目清单由 ChatGPT 制定，验收由用户执行；自动化测试与模拟视口不可替代。
7. `[事实]` 历史两项全量测试失败（`ticker-f2b.test.mjs:321`、`ticker-f2c.test.mjs:320`）继续保留为基线，不得为消除失败修改既有测试。

## 17. 源码未修改、Git状态和只读核查证明 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改；HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- `src/core/force2d/` 仅含 5 个已验收文件；`geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts` 均未创建；`primitives.ts`、`labels.ts`、`surface.ts`、`viewport.ts`、`types.ts` 与两份阶段测试脚本均未改动。
- 只读复核证据：`primitives.ts:209–254`（`drawArrow` 箭头公式：`head=min(head,len*0.45)`、`shaftEnd=to-u*head`、`wing=head*0.45`）、`primitives.ts:19`（`DEFAULT_FONT`）、`labels.ts:14–62`（`LabelPlacement` 字段不含 `text`）、`viewport.ts:78–84`（`toScreen/toPhysical` 唯一映射）、`types.ts:9–84`（纯类型，无场景/命中类型）、`surface.ts:41–45`（F5 清屏三步）。
- 无 Git commit/push/tag/Release、无部署、无新增依赖；本次仅新增本报告文档。

**最终接口冻结完成即停止**，不得进入阶段2D代码开发，等待将本报告交 ChatGPT 独立审查并由用户明确授权阶段2D实施。
