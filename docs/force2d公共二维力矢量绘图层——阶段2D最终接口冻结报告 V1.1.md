# force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.1

> 增量版：V1.0 全部未改章节（§1 U-D1～U-D4 决策、§3 RenderLabel、§4 Scene2D 样式类型、§6 五类场景成员、§9 projectScene 通用契约、§10 buildHitTargets 通用契约、§11 hitTest 排序与判定、§13 index.ts 未改导出、§15 实施顺序）**见《阶段2D最终接口冻结报告 V1.0》对应章节**，本文不重复。本文只列 F1–F9 修订与有变化接口的完整修订定义。
> 标注：`[事实]` 源码/状态实测；`[修订]` 相对 V1.0 的冻结修订；`[证据]` 只读推导；`[待审查]` 需 ChatGPT 独立审查确认的敏感更正；`[待决定]` 仍需用户裁定。
> 本任务**仅修订设计文档**，不修改源码与测试，不进入阶段2D开发。

## 0. 基线与只读核查 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 为空。`src/core/force2d/` 仍为 5 个已验收文件（`types.ts`/`surface.ts`/`viewport.ts`/`primitives.ts`/`labels.ts`），无 `geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts`。只读复核点：`primitives.ts:19` `DEFAULT_FONT`、`primitives.ts:209–254` `drawArrow` 几何公式、`primitives.ts:257–273` `drawArc`、`primitives.ts:317–340` `drawAxes`、`labels.ts:14–62` `LabelRect`/`LabelPlacement`、`viewport.ts:78–84` 唯一 `toScreen`/`toPhysical`。

## 1. 修订总览 `[修订]`

| 编号 | 问题 | 修订落点（V1.0 → V1.1） |
|---|---|---|
| F1 | `measureLabel` 异常返回矛盾、状态保护 | §2 → 本文 §2（完整修订定义） |
| F2 | `hitTest.ts` 误依赖 `LabelRect` | §10/§11/§13/§15 → 本文 §3、§9、§10 |
| F3 | 箭头几何计算与绘制双源 | §5/§7/§12/§13/§14/§15 → 本文 §4、§7、§9 |
| F4 | `AngleArc` 扫掠与跨 ±π 采样未闭合 | §5/§8/§12 → 本文 §5、§7 |
| F5 | `AxesView` 缺 `show` 语义 | §5/§9/§12 → 本文 §6、§7 |
| F6 | `renderScene` 调用形式不统一、缺原语映射 | §12/§14 → 本文 §7 |
| F7 | `showAux` 保持合并控制 | §12/§16 → 本文 §8 |
| F8 | 采样精度与非法值规则 | §6.3/§8/§16 → 本文 §5、§8 |
| F9 | 默认端点命中与极短箭头 | §6.1/§7/§10 → 本文 §4、§8 |

## 2. F1：measureLabel 异常返回与状态恢复 `[修订]`

替换 V1.0 §2 全部行为契约第 4–6 条；接口签名与 `LabelSize` 类型**不变**，阶段2D 仅追加至 `primitives.ts`：

```ts
export interface LabelSize { width: number; height: number }
export function measureLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  font?: string,
): LabelSize
```

**成功/失败二分契约 `[修订]`**
| 情形 | 返回值 | 调用方处理 |
|---|---|---|
| 正常测量 | `{ width, height }`：`width` 有限**非负**，`height` 有限**正数** | 仅当 `width > 0 && height > 0` 视为有效尺寸 |
| 非法输入或无法测量 | `{ width: 0, height: 0 }` | **视为测量失败，跳过该标签**；不得作为 `LabelSpec.size` 传入 `layoutLabels` |

1. `ctx` 为空、`typeof text !== 'string'`、`text === ''`、`ctx.save`/`ctx.restore` 或 `ctx.measureText` 不可用、`measureText` 抛出异常 → `{ width: 0, height: 0 }`。
2. `font === undefined` 使用 `DEFAULT_FONT`（`primitives.ts:19`），与 `drawText` 同一字体字符串；调用方自定义字体时须在 `RenderLabel.style.font` 保持同值。`font` 非字符串或空串时回退 `DEFAULT_FONT`；`ctx.font = fontToUse` 抛异常 → `{ width: 0, height: 0 }`。
3. `width = metrics.width`；非有限或 `< 0` → `{ width: 0, height: 0 }`，绝不产生 NaN/Infinity。
4. `height` 优先取 `actualBoundingBoxAscent + actualBoundingBoxDescent`，仅当二者均有限且和 `> 0` 时采用。
5. 字形高度无效时采用 V1.0 字体尺寸回退：从实际使用的 `font` 字符串解析首个 `<正数>px`（`/(?:^|\s)(\d+(?:\.\d+)?)px(?:\s|$)/`），解析成功且有限 `>0` 则 `height = 解析值`；否则 `height = 12`（`DEFAULT_FONT` 字号）。
6. **`try/finally` 状态保护 `[修订]`**：仅在通过前置可用性检查后执行 `ctx.save()` → `ctx.font = fontToUse` → `ctx.measureText(text)` → `finally { ctx.restore() }`。无论成功或异常都恢复 `font` 等绘图状态；本函数不绘制，无需 `setLineDash([])`；绝不读 DOM/window 或布局信息，绝不修改 Canvas 变换矩阵。
7. `labels.ts` 保持纯数值布局，不调用 `measureLabel`、`measureText`、DOM；只接收调用方提供的有效 `size`。调用方须逐个检查 `width > 0 && height > 0`，失败跳过该标签，不得让零尺寸标签进入布局。

## 3. F2：HitRect 与 hitTest.ts 依赖边界 `[修订]`

替换 V1.0 §11 的 `HitTarget` 定义与 §13/§15 中 `hitTest.ts` 的依赖描述；**排序规则、hitRadius 语义、判定规则全部见 V1.0 §11，不变**。

```ts
// src/core/force2d/hitTest.ts（仅依赖 ./types 的 ScreenPoint 纯类型）
export interface HitRect {
  x: number
  y: number
  width: number
  height: number
}

export type HitTarget =
  | { id: string; part: 'endpoint' | 'handle'; center: ScreenPoint; priority?: number; hitRadius?: number }
  | { id: string; part: 'segment'; start: ScreenPoint; end: ScreenPoint; priority?: number; hitRadius?: number }
  | { id: string; part: 'label'; rect: HitRect; priority?: number }

export interface HitTestInput { targets: readonly HitTarget[]; point: ScreenPoint }
export interface HitResult { id: string; part: HitTarget['part']; distance: number; priority: number }
export function hitTest(input: HitTestInput): HitResult | null
```

- `hitTest.ts` **不依赖 `labels.ts`**，也不依赖 `geometry.ts`/`render.ts`；`HitRect` 作为 `hitTest.ts` 公共类型在 `index.ts` 显式导出（见 §9）。
- `buildHitTargets`（`geometry.ts`）负责把 `LabelPlacement` 映射为 `HitRect`：`{ x: placement.x, y: placement.y, width: placement.width, height: placement.height }`，`id = placement.id`，`priority = options?.labelPriority ?? 0`。**只复制四个数值，不重新计算位置或尺寸**。
- 标签命中矩形与实际绘制共用同一份 `LabelPlacement`（V1.0 §3、§10 不变量保持）。

## 4. F3：ArrowGeometry 与 drawArrowGeometry——箭头几何唯一来源 `[修订]`

替换 V1.0 §7 全部内容，并同步修订 §5 `VectorSegmentView` 的消费规则；既有 `drawArrow(ctx, from, to, style)` **保留签名与几何公式不变**，不破坏阶段2C 调用方。

### 4.1 仅追加至 primitives.ts 的接口 `[修订]`

```ts
export interface ArrowGeometry {
  tail: ScreenPoint
  tip: ScreenPoint
  shaftEnd: ScreenPoint
  wings: readonly [ScreenPoint, ScreenPoint] | null
  head: number | null
}

export function drawArrowGeometry(
  ctx: CanvasRenderingContext2D,
  geometry: ArrowGeometry,
  style?: ArrowStyle,
): void
```

**行为契约 `[修订]`**
1. `drawArrowGeometry` **不得重新计算箭头基线、箭头翼或箭头长度**；直接使用 `geometry.tail`、`geometry.shaftEnd`、`geometry.tip`、`geometry.wings` 绘制：轴线 `tail → shaftEnd`（`drawLine` 语义，零长度不画），三角 `tip → wings[0] → wings[1] → closePath` 填充；`head` 仅为元信息，不参与任何算术。
2. 前置校验：`geometry` 为空、`tail/tip/shaftEnd` 非有限、`tip === tail`（零长度）、`wings` 为 `null` 但期望绘制箭头头、`wings` 含非有限点或 `head` 为非 `null` 且非有限/≤0 → 不绘制箭头、不产 NaN/Infinity。轴线与三角颜色、线宽、虚线、alpha 通过 `ArrowStyle` 应用并沿用 `withContext` 状态保护（虚线在填充三角前显式清空，同 `drawArrow`）。
3. `projectScene` 是阶段2D 渲染链路中**箭头几何的唯一计算来源**；`renderScene` 对有 `arrowStyle` 的 `VectorSegmentView` **只调用 `drawArrowGeometry`，不再调用 `drawArrow` 重新计算**。
4. `VectorSegmentView` 已包含与 `ArrowGeometry` 同名同类型的 5 个字段（`tail/tip/shaftEnd/wings/head`），结构上可直接传入 `drawArrowGeometry`；为接口清晰，`render.ts` 内允许私有纯字段选择器 `toArrowGeometry(view)` 仅筛选这 5 个字段，**零算术、零重算**，不额外暴露公共 API。
5. `buildHitTargets` 仍使用 `tail/tip` 生成 `segment` 与可选 `endpoint` 目标，不使用 `shaftEnd`/`wings`。

### 4.2 projectScene 唯一箭头公式 `[冻结，见 V1.0 §7]`

```text
dx = tip.x - tail.x ; dy = tip.y - tail.y ; len = hypot(dx, dy)
若 len 非有限或 <= 0：shaftEnd = tip, wings = null, head = null（不绘制箭头）
ux = dx/len ; uy = dy/len ; nx = -uy ; ny = ux
head = min(positiveOr(arrowStyle.head, 10), len * 0.45)   // CSS px，翼长上限 45%
shaftEnd = { x: tip.x - ux*head, y: tip.y - uy*head }
wing = head * 0.45
wings = [
  { x: shaftEnd.x + nx*wing, y: shaftEnd.y + ny*wing },
  { x: shaftEnd.x - nx*wing, y: shaftEnd.y - ny*wing }
]
```

兼容不变量：`drawArrow(ctx, tail, tip, style)` 在相同输入下必须与 `drawArrowGeometry(ctx, projectArrow(tail, tip, style), style)` 产生逐项一致的 `shaftEnd`/`wings`；阶段2D 专项测试须同时验证两条路径一致性及 `renderScene` 实际绘制消费的是 `VectorSegmentView` 的 `shaftEnd`/`wings`。

## 5. F4：AngleArc 扫掠方向、跨 ±π 归一化与采样 `[修订]`

### 5.1 方向翻转的数学更正 `[修订/待审查]`

`[证据]` 物理坐标 y 向上、屏幕坐标 y 向下，`toScreen(p) = { x: origin.x + p.x*scale, y: origin.y - p.y*scale }`；物理角 `θ` 的点 `(r cosθ, r sinθ)` 投影后为屏幕角 `-θ`。**角度数值取负已经把物理扫掠方向映射为屏幕角度增减方向**：物理逆时针（角度增加）对应屏幕角度减小（Canvas `anticlockwise = true`）；物理顺时针（角度减小）对应屏幕角度增加（Canvas `anticlockwise = false`）。若再对布尔取反，即构成二次翻转，会把 0°→90° 物理逆时针短弧渲染成 270° 屏幕长弧。

因此 V1.1 冻结：
```text
startAngleScreen    = -startAngle
endAngleScreen      = -endAngle                 // 保留原始屏幕终点，供追溯
anticlockwiseScreen = anticlockwise             // 沿用，不得再取反（V1.0 §8 的 !anticlockwise 在此更正）
```
`[待审查]` 任务书 F4 引述「V1.0 已正确规定 `anticlockwiseScreen = !anticlockwise`」并要求「扫掠方向同步翻转」。本修订把「同步翻转」落实在角度符号 `-θ` 上，布尔沿用。若审查倾向保留 `!anticlockwise`，则必须先另行修订 `AngleArc.anticlockwise` 的字段语义（例如改定义为屏幕系方向），两者只能取其一，否则视觉方向必然反转；本更正交 ChatGPT 独立裁定。

### 5.2 扫掠归一化与最少字段修订 `[修订]`

为消除 Canvas `arc` 角度归一化与采样之间的歧义，对 V1.0 §5 `AngleArcView` 做**最小必要字段追加**（不改名、不改既有字段语义）：

```ts
export interface AngleArcView {
  id: string
  center: ScreenPoint                  // = viewport.toScreen(center)
  radius: number                       // CSS px = 物理 radius * viewport.scale
  startAngle: number                   // 屏幕起点角（rad）= -startAngle
  endAngle: number                     // 屏幕原始终点角（rad）= -endAngle，仅追溯
  arcEndAngle: number                  // 新增：= startAngle + sweepAngle，Canvas 绘制终点角
  sweepAngle: number                   // 新增：屏幕系有符号扫掠角（rad），|sweepAngle| < 2π
  anticlockwise: boolean               // = sweepAngle < 0（屏幕系方向）
  style?: SceneLineStyle
  hit?: boolean
  hitPolyline: readonly ScreenPoint[]  // arcSegmentCount + 1 个采样点
  priority?: number
  hitRadius?: number
}
```

**归一化规则 `[修订]`**（`norm2π(x) = ((x % 2π) + 2π) % 2π`）：
```text
delta = endAngle - startAngle                        // 物理角差（rad）
sweepPhysical = anticlockwise ? norm2π(delta) : -norm2π(-delta)
sweepAngle    = -sweepPhysical                       // 屏幕有符号扫掠；正=屏幕角增加，负=屏幕角减小
arcEndAngle   = startAngle + sweepAngle              // 屏幕终点角，已落在本次实际扫掠终点
anticlockwiseScreen = sweepAngle < 0
```
- `sweepPhysical = 0`（起止角相同）→ 零弧，不产生可见圆弧；`|sweepAngle| < 2π`，接近整圆由 `|delta|` 接近 `2π` 表达（精确整圆 2π 与起止同角的 0 不可区分，须由模型层以 `359°` 等近似表达）。
- 跨越 `-π/π` 边界由 `norm2π` 自动处理，无需分支特判；短弧、长弧、顺逆时针均由 `anticlockwise` 与 `delta` 唯一确定。
- 非法半径（非有限或 ≤0）、非有限角度 → `projectScene` 跳过该弧（V1.0 §9 不变）；`render.ts` 直接消费 `startAngle`/`arcEndAngle`/`anticlockwise`/`sweepAngle`，**不得重新推导扫掠方向**（见 §7）。

### 5.3 九类测试案例的冻结预期 `[修订]`

| # | 物理 起点→终点 | 物理 anticlockwise | sweepPhysical | 屏幕 start→arcEnd | 屏幕 anticlockwise | 说明 |
|---|---|---|---|---|---|---|
| 1 | 0°→90° | true | +90° | 0°→-90° | true | 短弧，视觉右→上 |
| 2 | 0°→90° | false | -270° | 0°→+270° | false | 长弧，视觉右→下→左→上 |
| 3 | 170°→-170° | true | +20° | -170°→-190° | true | 跨边界短弧，经 180°（左） |
| 4 | -170°→170° | true | +340° | +170°→-170° | true | 跨边界长弧，经右侧 |
| 5 | 170°→-170° | false | -340° | -170°→+170° | false | 顺时针跨边界长弧 |
| 6 | -170°→170° | false | -20° | +170°→+190° | false | 顺时针跨边界短弧，经 180°（左） |
| 7 | 0°→359° | true | +359° | 0°→-359° | true | 接近完整圆周 |
| 8 | 0°→0° | true/false | 0 | 0°→0° | false | 起止相同，零弧、不产 NaN |
| 9 | radius=0 / NaN / Infinity | 任意 | — | — | — | projectScene 跳过该弧 |

## 6. F5：AxesView 隐藏语义 `[修订]`

- `SceneAxesSpec.show` 缺省按 `true` 处理（V1.0 §4 不变）。
- `projectScene` 遇到 `scene.axes.show === false` 时**不生成 `view.axes`**，即 `view.axes = undefined`；`show !== false` 时才投影 `AxesView`（V1.0 §5 结构不变，不新增 `show` 字段）。
- `renderScene` 只绘制存在的 `view.axes`，且仍受 `RenderOptions.showAxes`（默认 true）进一步控制；不得出现 `Scene2D` 声明隐藏坐标轴而 `Scene2DView` 仍生成并绘制的情况。

## 7. F6：renderScene 统一对象参数与原语参数映射 `[修订]`

替换 V1.0 §12 与 §14 中 `renderScene(view, labels)` 写法；**统一为唯一对象调用形式**：

```ts
renderScene({
  ctx,
  surface,
  view,
  labels,
  options
})
```

接口定义沿用 V1.0 §12（`RenderSceneInput = { ctx; surface; view: Scene2DView; labels?: readonly RenderLabel[]; options?: RenderOptions }`、`renderScene(input: RenderSceneInput): void`）不变；V1.0 §12/§14/示例/数据流全部改为上述对象参数。约束不变：只接收 `Scene2DView`，不接收原始 `Scene2D`，不调用 `projectScene`/`layoutLabels`/`measureLabel`，不读 DOM，不修改输入对象。

### 7.1 绘制顺序（修订第 1、3、4 层）`[修订]`

0. `clear`：仅 `options.clear !== false` 时 `clearSurface(ctx, surface)`（F5）
1. `axes`：仅 `view.axes` 存在且 `options.showAxes !== false` 时 `drawAxes(ctx, mapAxesSpec(view.axes))`
2. `auxLines`：`options.showAux !== false` 时逐条 `drawDashedLine`（F7）
3. `arcs`：`options.showAux !== false` 时逐条 `drawArc(ctx, center, radius, startAngle, arcEndAngle, { ...mapLineStyle(style), anticlockwise })`，**不调用 `drawAngleArc`**
4. `vectors`：`options.showVectors !== false` 时，有 `arrowStyle` 调 `drawArrowGeometry(ctx, toArrowGeometry(vector), mapArrowStyle(...))`，否则 `drawLine(ctx, tail, tip, ...)`
5. `handles` 与选中反馈：`options.showHandles !== false` 时 `drawHandle`（选中反馈仅由场景样式注入）
6. `labels`：`options.showLabels !== false` 时逐条 `drawText`
7. `scaleBar` 及视口提示：`options.showScale !== false` 时 `drawLine` + `drawText`

### 7.2 Scene2DView → 现有 primitives 参数映射表 `[修订]`

`render.ts` 内以私有纯值映射函数完成字段适配（不修改既有原语语义，不新增公共 API）；非法成员逐项跳过。

| 层 | View 字段 | 原语调用 | 纯值映射说明 |
|---|---|---|---|
| 0 | `RenderSceneInput.surface` | `clearSurface(ctx, surface)` | `SurfaceMetrics` 直接透传（F5 三步清屏） |
| 1 | `AxesView{left,right,top,bottom,origin,showArrows,arrowHead,style}` | `drawAxes(ctx, AxesSpec)` | **非天然兼容**：`SceneLineStyle`→`LineStyle` 需 `mapLineStyle`（`SceneLineCap`/`SceneLineJoin` 与 DOM 类型同字面量但独立定义）；其余 7 字段同名透传 |
| 2 | `AuxLineView{start,end,style}` | `drawDashedLine(ctx, start, end, LineStyle)` | `start/end` 直接透传；`mapLineStyle(style)`；虚线间隔缺省由 `drawDashedLine` 施加 `DEFAULT_DASH` |
| 3 | `AngleArcView{center,radius,startAngle,arcEndAngle,anticlockwise,style}` | `drawArc(ctx, center, radius, startAngle, arcEndAngle, ArcStyle)` | `anticlockwise` 取 `sweepAngle < 0`；`mapLineStyle`；**不传 `endAngleScreen` 原值、不调用 `drawAngleArc`** |
| 4a | `VectorSegmentView` 有 `arrowStyle` | `drawArrowGeometry(ctx, ArrowGeometry, ArrowStyle)` | `toArrowGeometry(view)` 仅筛选 `tail/tip/shaftEnd/wings/head` 五字段，零算术；`mapArrowStyle` 合并 `style` 与 `arrowStyle`（后者覆盖），`head` 仅透传不参与计算 |
| 4b | `VectorSegmentView` 无 `arrowStyle` | `drawLine(ctx, tail, tip, LineStyle)` | `tail/tip` 与 `mapLineStyle(style)` 透传 |
| 5 | `HandleView{center,style}` | `drawHandle(ctx, center, HandleStyle)` | `mapHandleStyle(style)` 同形纯值映射；视觉半径与 `hitRadius` 无关 |
| 6 | `RenderLabel{placement,text,style?}` | `drawText(ctx, text, placement.x, placement.y + placement.height/2, TextStyle)` | 位置严格取 `placement`；`font = style?.font ?? options?.font ?? DEFAULT_FONT`，`color = style?.color ?? DEFAULT_STROKE_COLOR` |
| 7 | `ScaleBarView{start,end,anchor,text,style}` | `drawLine` + `drawText` | 线段 `start→end`；文本基线点 `(anchor.x, anchor.y - 4)`（CSS px，约定于比例尺上方 4 px）；`mapLineStyle` |

## 8. F7–F9 补充规则 `[修订]`

**F7 `showAux` 维持现有设计**：`RenderOptions.showAux`（默认 true）同时控制 `auxLines`（第 2 层）与 `arcs`（第 3 层）。这是**第一版有意取舍**，不新增独立开关以控制公共 API 规模；若未来确实需要分别控制，另行授权修订 `RenderOptions`。

**F8 AngleArc 采样精度**：`arcSegmentCount` 表示**采样线段数量**，默认 `12`、上限 `32`；`hitPolyline` 点数量恒为 `arcSegmentCount + 1`。采样公式（`i = 0..n`）：
```text
θ_i = startAngle + sweepAngle * (i / n)
p_i = { x: center.x + radius * cos(θ_i), y: center.y + radius * sin(θ_i) }
```
与 Canvas 最终绘制弧线 `(center, radius, startAngle, arcEndAngle, { anticlockwise })` 完全同一条均匀弧。非法 `arcSegmentCount`（非有限、非整数、`< 1` 或 `> 32`）**统一回退默认 12**（不跳过弧线，不产生 NaN）。`buildHitTargets` 按相邻点生成 `${arc.id}:${i}`（`i=0..n-1`）的 `segment` 目标；零扫掠时各点重合，由 `hitTest` 零长度点规则处理，不产 NaN。专项测试覆盖短弧、长弧、接近整圆。

**F9 默认端点命中与极短箭头**：`VectorSegment.hitEndpoints` 默认 `'none'`，模型层需要端点拖动时显式设为 `'both'`/`'start'`/`'end'`；`endpoint` 命中中心直接取 `VectorSegmentView.tail/tip`，派生 id 为 `${id}:start`/`${id}:end`；端点命中半径由 `endpointHitRadius`（缺省取 `hitRadius`，再由 `hitTest` 施加 22）决定，与视觉线宽/箭头尺寸严格分离。箭头翼长上限 `head = min(configuredHead, len * 0.45)`（翼半宽 `head * 0.45`）；极短矢量的绘制与命中规则一致——命中始终以 `tail/tip` 线段为准，不以 `shaftEnd`/`wings` 为准；零长度矢量 `wings = null`、`head = null`、不绘制箭头、不产 NaN。

## 9. 修订后 index.ts 导出变化 `[修订]`

V1.0 §13 其余导出清单**见上**，仅以下三处增量变化（仍为显式导出，无 `export *`）：

```ts
// 类型导出追加/替换
export type { LabelSize, ArrowGeometry } from './primitives'
export type { HitRect, HitTarget, HitTestInput, HitResult } from './hitTest'  // 替换原行，新增 HitRect

// 运行时导出追加
export { ..., drawArrow, drawArrowGeometry, ..., measureLabel } from './primitives'
```
`toArrowGeometry`、`mapLineStyle`、`mapArrowStyle`、`mapHandleStyle` 等为 `render.ts` 私有函数，一律不导出。

## 10. 修订后完整依赖图与实施顺序 `[修订]`

依赖方向（无环，替换 V1.0 §15 依赖段）：

```text
types ← { surface, viewport, labels, primitives, geometry, hitTest, render }
hitTest   → 仅 ./types（ScreenPoint 纯类型）            [F2：不依赖 labels.ts]
geometry  → 仅 ./types、./labels（纯类型）              [不依赖 primitives/hitTest/render]
primitives→ 仅 ./types（纯类型）                        [F1/F3：仅追加 measureLabel、ArrowGeometry/drawArrowGeometry]
render    → ./types、./surface、./geometry(类型)、./labels(类型)、./primitives  [不依赖 hitTest]
index     → 汇总上述全部（最上层）
```
V1.0 §15 Step 1–6 顺序**不变**，其中 Step 3 追加项修订为「新增 `measureLabel` + `LabelSize` + `ArrowGeometry` + `drawArrowGeometry`」，Step 2 依赖保持「仅 `./types`」。全部模块禁止依赖 `kinematics2d/**`、`src/modules/**`、React、Three.js 与新增第三方依赖。

## 11. 阶段2D专项测试要求 `[修订]`

在 V1.0 各步专项测试基础上，阶段2D 必须验证以下新增断言：

| 项 | 测试要求 |
|---|---|
| F1 | 正常测量（`TextMetrics.width`、`actualBoundingBoxAscent+Descent`、字体尺寸回退、12px 兜底）；`ctx=null`/非字符串 text/空串/`measureText` 不可用/抛异常/非有限 width → `{0,0}`；`save/restore` 成对与状态无污染；伪造假 ctx；调用方跳过零尺寸标签、不入 `layoutLabels` |
| F2 | `hitTest.ts` 静态依赖仅 `./types`；`buildHitTargets` 把 `LabelPlacement` 四数值原样复制为 `HitRect`（逐项相等、不重算）；`index.ts` 导出 `HitRect` |
| F3 | `projectScene` 生成的 `shaftEnd`/`wings` 与 `drawArrowGeometry` 实际绘制路径逐项一致；`renderScene` 调用 `drawArrowGeometry` 且未调用 `drawArrow`；`drawArrow` 兼容路径与 `drawArrowGeometry` 几何一致；零长度矢量无绘制、无 NaN；极短矢量 `head ≤ len*0.45`；命中仍取 `tail/tip` |
| F4 | §5.3 九类案例全覆盖；`sweepAngle`/`arcEndAngle`/`anticlockwise` 逐项符合表值；`hitPolyline` 与 Canvas `arc` 扫掠方向/起终点一致；`render.ts` 未重新推导方向；非法半径与角度跳过 |
| F5 | `axes.show === false` → `view.axes === undefined` 且不绘制；`show` 缺省 → 生成并绘制；`showAxes=false` 可进一步隐藏 |
| F6 | 统一 `renderScene({ctx,surface,view,labels,options})` 调用形式；§7.2 映射表逐层断言实际原语入参；`renderScene` 不接收 `Scene2D`、不调用 `projectScene`/`layoutLabels`/`measureLabel` |
| F7/F8 | `showAux=false` 同时隐藏 `auxLines` 与 `arcs`；`arcSegmentCount` 默认 12/上限 32/非法回退 12；点数 `n+1`；短弧、长弧、接近整圆采样与命中段数一致 |
| F9 | `hitEndpoints` 默认 `'none'`，显式开启后中心等于 `tail/tip`；`hitRadius=22` 半径（直径 44）与视觉尺寸分离；零长度 `segment` 命中不产 NaN |

## 12. 仍待决定与待审查的问题 `[待审查]/[待决定]`

1. **`[待审查]` F4 布尔沿用更正**：V1.1 把 `anticlockwiseScreen = anticlockwise`（角度符号 `-θ` 已承担方向翻转）作为数学更正；请 ChatGPT 独立审查并与任务书「`!anticlockwise`」措辞裁定其一。若坚持原布尔取反，须同步重定义 `AngleArc.anticlockwise` 语义，不得两者并存。
2. **`[待决定]` F3 追加接口授权**：阶段2D 实施时是否授权对已验收 `primitives.ts` 仅追加 `measureLabel`、`ArrowGeometry`、`drawArrowGeometry`（均不改既有函数）。
3. **`[待决定]` 继承 V1.0 §16**：`showAux` 合并控制（F7 已冻结第一版取舍）、`arcSegmentCount` 实机精度、`hitEndpoints` 哪些模型开启、`ScaleBarSpec.text` 单位文案、阶段2D 测试脚本组织方式。
4. **`[冻结/待执行]` 阶段2E** 由用户在 iPad Safari 真机验收；ChatGPT 制定项目并审查；自动化与模拟视口不可替代。
5. **`[事实]` 历史基线** `ticker-f2b.test.mjs:321`、`ticker-f2c.test.mjs:320` 两项全量测试失败保持不变，不得为消除失败修改既有测试。

## 13. 源码未修改、Git状态与只读核查证明 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改；HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- `src/core/force2d/` 仍仅为 5 个已验收文件；`geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts` 均未创建；`primitives.ts`/`labels.ts`/`surface.ts`/`viewport.ts`/`types.ts` 与两份阶段测试脚本均未改动。
- 只读证据：`primitives.ts:19,209–254,257–273,317–340`、`labels.ts:14–62`、`viewport.ts:78–84`、`types.ts:9–84`、`surface.ts:41–45`、V1.0 §2/§5/§7/§8/§11/§12/§13/§14/§15。
- 无 Git commit/push/tag/Release、无部署、无新增依赖；本次仅新增本报告文档。

**V1.1 最终接口冻结完成即停止**，不得进入阶段2D代码开发，等待将本报告交 ChatGPT 独立审查、确认接口闭合后，再由用户明确授权阶段2D实施。
