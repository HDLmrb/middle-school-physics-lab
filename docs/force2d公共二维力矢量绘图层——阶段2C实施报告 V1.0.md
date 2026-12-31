# force2d公共二维力矢量绘图层——阶段2C实施报告 V1.0

> 增量版：阶段2A/2A.1/2A.2 冻结契约与阶段2B 已验收的 `types.ts`/`surface.ts`/`viewport.ts` 一律见上，本文只写阶段2C 本次变化与验收结果。
> 标注：`[事实]` 实测/源码核实；`[建议]` 本阶段实现约定；`[待讨论]` 需用户/ChatGPT 裁定。

## 0. 基线与依据说明 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`；`git diff --stat` 为空。
任务书依据1《force2d公共二维力矢量绘图层详细设计方案 V1.1》在 `docs/` 下不存在（同阶段2A §5J-6、2A.1 §9 已记录），本次实施以《阶段2A.1架构边界与API修订报告 V1.0》与《阶段2A.2最终设计冻结报告 V1.0》为有效冻结契约，并严格遵守任务书阶段2C 边界。

## 1. 新增文件及职责 `[事实]`

| 文件 | 行数/字节 | 职责 |
|---|---|---|
| `src/core/force2d/primitives.ts` | 424 / 14,415 B | 通用 Canvas 2D 绘图原语，CSS px 坐标，状态保护，无物理/模型语义 |
| `src/core/force2d/labels.ts` | 296 / 9,941 B | 纯数值标签自动布局与 F4 边界/clamp/crowded 处理 |
| `scripts/force2d-stage2c.test.mjs` | 594 / 27,312 B | 阶段2C 专项测试 A01–A12、B01–B17 共 29 项 |
| 本报告 | — | 实施与验收结论 |

未创建 `hitTest.ts`、`render.ts`、`index.ts`，未改阶段2B 已验收文件与任何范围外文件。

## 2. primitives.ts 完整 API `[事实]/[建议]`

**常量**：`SANS`、`MONO`、`DEFAULT_STROKE_COLOR='#000000'`、`DEFAULT_FONT`、`DEFAULT_LINE_WIDTH=2`、`DEFAULT_ARROW_HEAD=10`、`DEFAULT_DASH=[6,5]`、`DEFAULT_HANDLE_RADIUS=5`（均为显示默认值 CSS px，非物理容差）。

**样式类型**：`LineStyle`（`color/lineWidth/dash/alpha/lineCap/lineJoin`）、`ArrowStyle`（+`head/dashed`）、`ArcStyle`（+`anticlockwise`）、`AngleArcOptions`（+`rays/rayStyle`）、`AxesSpec`、`ProjectionSpec`、`CircleStyle`、`HandleStyle`、`TextStyle`、`AngleArcGeometry`。

| 函数 | 行为与几何约定 |
|---|---|
| `drawLine(ctx, from, to, style?)` | 普通线段；零长度或非有限坐标不绘制；非法颜色不绘制；非法线宽回退默认 |
| `drawDashedLine(ctx, from, to, style?)` | 虚线，默认 `DEFAULT_DASH`；`style.dash` 优先 |
| `drawArrow(ctx, from, to, style?)` | 由 `(to-from)` 计算方向，箭尖精确落在 `to`；`head=min(请求值, len*0.45)`；轴画至箭基，三角翼 `head*0.45`；零长度不画 |
| `drawArc(ctx, center, radius, startAngle, endAngle, style?)` | Canvas 角度约定，`anticlockwise` 可选；`radius<=0` 不画 |
| `drawAngleArc(ctx, center, from, to, options?)` | 由三点计算最短扫掠（归一化至 `(-π,π]`，`π` 取顺时针），返回 `AngleArcGeometry \| null`；`rays:true` 附两条参考射线 |
| `drawAxes(ctx, spec)` | x 轴正向向右、y 轴正向向上，仅在绘图区内绘制，可选正向箭头 |
| `drawProjection(ctx, spec): ScreenPoint \| null` | 点到轴线段的垂足，绘制虚线投影并返回垂足 CSS px；退化轴返回 null |
| `drawCircle` / `drawHandle` | 圆与拖拽手柄（视觉半径默认 5；`radius<=0` 不绘制；与命中半径完全独立，F3） |
| `drawText(ctx, text, x, y, style?)` | 仅绘制，不测量、不布局（对应 2A.1 §1.2 `drawText/SANS/MONO` 等价原语） |

**非法输入安全策略**：`color` 仅 `undefined` 回退默认，`null`/非字符串/空串/含非法字符拒绝绘制；`lineWidth` 非有限或 ≤0 回退默认；`alpha` 非 `[0,1]` 回退 1；`dash` 含非有限/负值视为实线；`radius`、`head` ≤0 分别跳过或收窄。所有输出几何量均为有限 CSS px。

## 3. labels.ts 完整 API `[事实]/[建议]`

`LabelOffset{dx,dy,align?}`、`LabelRect{x,y,width,height}`、`LabelSpec{id,text,anchor,size,priority?,offset?,autoAdjust?,candidates?}`、`LabelPlacement extends LabelRect {id,crowded,candidateIndex,adjusted}`、`LabelLayoutInput{items,surface,margin?,reservedRects?}`；常量 `DEFAULT_LABEL_MARGIN=4`、`MAX_LABEL_CANDIDATES=12`；公开函数 `layoutLabels(input): readonly LabelPlacement[]`。

- 仅依赖 `./types` 的纯类型；**不读取 DOM/window、不调用 measureText、不绘制文字**；文字尺寸由调用方预先测量并写入 `size`。
- 非法 `surface` 返回 `[]`；非法 item、非法 `reservedRect` 跳过；非法 `priority`/`margin` 回退默认 0 / 4；无 NaN/Infinity 输出。

## 4. 候选位置与避让算法 `[建议]`

1. **顺序**：有效 item 按 `priority` 降序 → `id` code-unit 字典序 → 输入下标升序排序，高优先级先占位。
2. **候选生成**（硬上限 12）：
   - `autoAdjust=false`：仅 `anchor+offset`（或 `anchor`）一个固定候选，不搜索。
   - `autoAdjust=true`：`offset` 作首选（若有）；有 `candidates` 则按模型层覆盖候选，否则 8 方向（右上/左上/右下/左下/上中/下中/左侧/右侧，间距 6 CSS px）+ 4 个可用区角点槽位。`align` 决定 `dx` 参考边（`left`/`right`/`center`），`dy` 为相对锚点上边偏移。
3. **占位与避让**：`occupied = 有效 reservedRects + 已放置 placements`；逐候选 clamp 后计算与 `occupied` 的矩形交面积之和；**首个零重叠候选胜出**；全部重叠则取重叠面积最小者（并列取靠前候选）并标 `crowded:true`。绝不隐藏标签。
4. `adjusted = candidateIndex !== 0 || 发生 clamp`；结果按处理顺序返回，相同输入恒同输出，不依赖随机数、时间或外部状态。

## 5. crowded 与边界 clamp 规则 `[事实]`（2A.2 F4）

令 `availLeft=margin`、`availTop=margin`、`availW=max(0,width-2*margin)`、`availH=max(0,height-2*margin)`；对每个原始矩形 `(x,y,w,h)`（**w,h 始终为测量原值**）：

- `w <= availW` 时 `x' = clamp(x, availLeft, availLeft+availW-w)`；否则 `x' = availLeft`（仅宽超出，左对齐）。
- `h <= availH` 时 `y' = clamp(y, availTop, availTop+availH-h)`；否则 `y' = availTop`（仅高超出，上对齐）。
- `crowded = (重叠面积 > 0) || (w > availW) || (h > availH)`。

不缩小、不裁切、不隐藏，`LabelPlacement.width/height` 恒等于输入 `size`；`availW=0` 仍左对齐并标 `crowded:true`。

## 6. 绘图状态保护机制 `[事实]`

每个公开绘制函数以 `withContext` 成对 `save()`/`restore()`（`try/finally` 保证配对），并在 `restore()` 前显式 `setLineDash([])`；绝不调用 `setTransform`/`scale`/`translate`/`rotate`。覆盖保护字段：`strokeStyle`、`fillStyle`、`lineWidth`、`lineCap`、`lineJoin`、`globalAlpha`、`setLineDash`、`font`、`textAlign`、`textBaseline`。A08 与 2B `clearSurface` 联动验证 DPR=1/2/3 清屏后 CSS px 绘制尺寸与几何逐项一致，原语不叠加变换。

## 7. 专项测试用例与结果 `[事实]`

`node --test scripts/force2d-stage2c.test.mjs`：**29/29 通过**（2 套件，0 失败）。假 ctx 记录全部路径、样式与变换调用，断言实际几何坐标、圆弧参数、交面积与状态快照，不仅检查返回值。

- A 组 12 项：A01 线段起终点；A02 虚线参数；A03 水平箭头翼几何；A04 水平左/垂直上下/斜向箭头方向与对称性；A05 零长度与非法端点；A06 圆弧角度与顺逆时针；A07 角度弧最短扫掠与射线；A08 DPR=1/2/3 CSS px 一致；A09 九项状态全量恢复；A10 非法颜色/线宽/坐标/尺寸/alpha/dash；A11 连续多样式无污染；A12 坐标轴/投影/手柄/文本几何。
- B 组 17 项：B01 单标签；B02 无重叠；B03 重叠避让；B04 优先级；B05 有限候选回退；B06 边界冲突；B07 clamp 范围；B08 超宽；B09 超高；B10 双超与 `availW=0`；B11 crowded 区分；B12 不缩小/裁切/隐藏；B13 同输入一致；B14 输入乱序确定性；B15 非法输入；B16 交面积最小化；B17 手动偏移/`autoAdjust=false`/`align`/候选上限 12。

## 8. 全量测试结果及历史失败对比 `[事实]`

`node --test scripts/*.test.mjs`（34 脚本，含新增 stage2c）：**630 项，628 通过，2 失败**，与阶段2B 报告历史基线完全一致，新增失败 0 项：
1. `scripts/ticker-f2b.test.mjs:321`「D3 registry 检查、lint、production build 与配置只读状态」：`dependencies 仅新增 three` 断言（HEAD 已含 `three`）。
2. `scripts/ticker-f2c.test.mjs:320`「D1 全量回归」：联动调用上述 ticker-f2b 失败。

未修改这两项测试，未将其归因于阶段2C。

## 9. TypeScript、Lint、Build `[事实]`

- `npx tsc -b --pretty false`：0 error。
- `npm run lint`（oxlint）：**1 warning / 0 errors**，唯一 warning 仍为既有 `src/modules/kinematics/uniform-acceleration/components/PresetBar.tsx:10`；阶段2C 文件零 warning（初版正则 `\/` 提示已修正）。
- `npm run build`：成功（`✓ built in 190ms`；既有 chunk >500 kB 提示，无失败）。

## 10. 28项冻结文件校验 `[事实]`

`node --test scripts/ticker-f4.test.mjs`：10/10 通过，内含 28 项 `FROZEN_SHA256` 零变化。

## 11. 依赖边界检查 `[事实]`

`src/core/force2d/` 全部 import 仅 `../vector2d/types` 与本地 `./types`；`primitives.ts` 仅 `import type { ScreenPoint } from './types'`，`labels.ts` 仅 `import type { ScreenPoint, SurfaceMetrics } from './types'`。零 `kinematics2d/**`、零 `src/modules/**`、零 React/Three.js/新依赖；`primitives.ts` 与 `labels.ts` 无 `window`/`document`/`measureText` 调用、无事件监听或动画循环。代码中出现 `measureText`/`window`/DOM 字样的地方仅 `labels.ts` 头部注释中的禁止声明。

## 12. Git 状态及范围外修改检查 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改。
- HEAD 仍为 `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- 本次新增仅上述 2 源码 + 1 测试 + 本报告；未改 `vector2d`/`kinematics2d`/既有模型/注册/教材/路由/页面/样式/配置/既有测试/`package.json`；无 Git commit/push/tag/Release 或部署。

## 13. 尚存风险与待解决问题 `[建议]/[待讨论]`

- **[待讨论] `measureLabel` 契约差异**：2A.1 §4.1/§7 冻结 `labels.ts: measureLabel(ctx,text,font)`，但任务书阶段2C §二.6、§四.2 明确要求本阶段不得在 `labels.ts` 内调用 `measureText`/DOM。本阶段优先遵守任务书，**未实现 `measureLabel`**；请审阅确认文本测量归属调用方还是阶段2D 补入。
- **[待讨论]** 继承 U1（方案 B 批准）与 U4（阶段2E 真机 iPad 验收执行方）。
- **[建议]** `drawText` 仅提供绘制能力，不自测文字尺寸；调用方须统一字体字符串以保证测量与绘制一致。
- **[建议]** WebKit 高 DPR 残影与真机触控仍须阶段2E 浏览器/iPad Safari 实测；假 ctx 单测仅覆盖契约与几何数值。
- **[建议]** 拥挤时标签可能互相重叠或超出画布边缘（按 F4 保留完整尺寸并标 `crowded`），调用方应依据 `crowded` 自行决定是否换用更短文案。

**阶段2C 完成即停止**，不进入 2D，等待将本报告交 ChatGPT 审查并由用户明确决定下一步。
