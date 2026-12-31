# force2d公共二维力矢量绘图层——阶段2A.2最终设计冻结报告 V1.0

> 增量版：阶段2A.1已冻结且本次未改的内容一律「见阶段2A.1 §x」。本文只列相对 2A.1 的五项最小修订（F1–F5）、对应测试、阶段2B验收与冻结/待决清单。
> 标注：`[事实]` 源码核实；`[推断]` 依据源码判断；`[建议]` 定案。

## 0. 基线与边界 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`；`git diff --stat` 已跟踪文件为空。本次仅新增本报告；未创建 `src/core/force2d/`，未改源码、配置、注册、教材、路由、页面、测试或 `vector2d`/`kinematics2d`，无 Git 写操作与部署。

## 1. F1：fit / fixed 切换语义修订

**原问题 `[事实]`**：2A.1 §3.2 末句「fixed 与 fit 共用中心基准，切换不跳变」不准确，易被理解为视觉尺寸不变。

**修订后规则 `[建议]`**（替换 2A.1 §3.2 该句）：
1. fit 与 fixed **共用视口中心定位规则**（`centerX=(xMin+xMax)/2`、`centerY=(yMin+yMax)/2` 对齐可用区中心 + pan），公式见 2A.1 §3.2 不变。
2. fit 按 `contentBounds` 与可用空间算 `scale`；fixed 严格使用 `fixedScale`，不因内容越界自动缩放。
3. 切换时**保持场景中心位置的定位规则一致**，即 pan 不变时场景中心的屏幕坐标：
   `toScreen(center) = { x: left + usableW/2 + pan.x, y: top + usableH/2 + pan.y }`，**与 scale 无关**。
4. **不保证切换后物体视觉尺寸不变**（两模式 scale 可能不同，物体视觉尺寸按 `scale_new / scale_old` 比例改变）；**不得将「中心位置保持」描述为「画面完全不跳变」**。
5. 若调用方希望切换后保持当前视觉比例，应显式将当前 `viewport.scale` 作为新的 `fixedScale`。
6. pan 为 CSS px 平移量，模式切换时按同一语义保留原值；不引入物理单位换算。

**补充测试 `[建议]`**（阶段2B）：
- T1 fit→fixed 且 `fixedScale = viewport.scale`：场景中心屏幕坐标一致、视觉尺寸一致。
- T2 fit→fixed 且 `fixedScale ≠ viewport.scale`：中心屏幕坐标一致，矢量视觉长度按 `scale_new/scale_old` 改变。
- T3 fixed→fit：中心定位规则正确，`scale` 重新由 `contentBounds` 计算。
- T4 切换前后 pan 按 CSS px 原值保持，`toScreen(toPhysical(p)) ≈ p` 均成立。

## 2. F2：HitTarget 判别联合类型

**原问题 `[事实]`**：2A.1 §5 的单一 interface 用可选 `a/b/rect` 表达四种 part，允许 `label` 缺 `rect`、`segment` 缺 `end` 等不完整/矛盾输入。

**冻结类型 `[建议]`**（替换 2A.1 §5 的 `HitTarget`）：

```ts
export type HitTarget =
  | {
      id: string
      part: 'endpoint' | 'handle'
      center: ScreenPoint                 // CSS px，命中中心
      priority?: number                   // 默认 0
      hitRadius?: number                  // CSS px 半径，默认 22
    }
  | {
      id: string
      part: 'segment'
      start: ScreenPoint                  // CSS px
      end: ScreenPoint                    // CSS px
      priority?: number
      hitRadius?: number                  // CSS px 半径，默认 22
    }
  | {
      id: string
      part: 'label'
      rect: LabelRect                     // CSS px，完整矩形
      priority?: number
    }

export interface HitTestInput { targets: readonly HitTarget[]; point: ScreenPoint }
export interface HitResult { id: string; part: HitTarget['part']; distance: number; priority: number }
export function hitTest(input: HitTestInput): HitResult | null
```

**判定与非法输入 `[建议]`**：
- `endpoint`/`handle`：`distance = |point - center|`，命中条件 `distance ≤ hitRadius`；`segment`：点到线段最短距离 `≤ hitRadius`；`label`：`point` 在 `rect` 内（`distance = 0`）。
- `point` 非有限 → 直接返回 `null`。逐目标校验：`id` 非非空字符串、未知 `part`、任一几何坐标非有限、线段 `start===end` 按退化点仍可按端点规则处理（不产 NaN）、`label.rect.width/height ≤ 0` 或非有限、`hitRadius` 非有限或 `< 0` → **跳过该目标**，不抛异常、不产生 NaN；全部跳过或 `targets` 为空 → `null`。
- 确定性排序不变（2A.1 §5）：`priority` 降序 → `part` 固定序 `handle > endpoint > label > segment` → `distance` 升序 → `id` 字典序（code-unit 序）；首个命中返回。
- `hitTest` 仍为纯函数，同输入恒同输出，不修改 `targets`，不读 DOM，不管 pointer/touch 事件与拖动生命周期。

## 3. F3：命中热区尺寸语义统一

**原问题 `[事实]`**：2A.1 §5「默认 `hitRadius=22`、重要端点可设 `hitRadius=44`」易混淆半径与直径。

**冻结语义 `[建议]`**（替换 2A.1 §5 半径说明）：

| 概念 | 定义 | 归属 |
|---|---|---|
| `visualSize` | 实际绘制尺寸（手柄视觉半径/直径、线宽），仅由渲染层场景样式决定 | `Scene2D.handles` / `primitives.ts` |
| `hitRadius` | **始终为半径**，单位 CSS px；`endpoint/handle/segment` 默认 **22** | `HitTarget` 字段 |
| `targetDiameter` | `2 × hitRadius`，仅用于说明或测试计算 | **不存储为字段** |

- 普通目标 `hitRadius=22` ⇒ 有效命中直径 `targetDiameter=44 CSS px`（满足 Apple HIG 44 pt 基线）；**不得把 44 px 直径写成 `hitRadius=44`**。
- 重要目标可按实际需要扩大 `hitRadius`（如 30 表示半径 30、直径 60），但必须明确其为半径。
- **视觉手柄尺寸与命中半径完全独立**：扩大 `hitRadius` 不得改变绘制出来的手柄大小；视觉尺寸不随热区自动变化。
- 分部位策略：`endpoint` 用 `|point-center| ≤ hitRadius`；`handle` 同端点规则且 part 优先级更高；`segment` 用点到线段最短距离 `≤ hitRadius`（线段自身视觉线宽仍独立）。

**补充测试 `[建议]`**：默认 22 半径（21.9 命中 / 22.0 边界命中 / 22.1 不命中）与 44 px 有效直径换算；扩大 `hitRadius=30` 的 30.0/30.1 边界；假 ctx 断言调大 `hitRadius` 后手柄绘制尺寸（视觉半径/线宽）不变；端点、手柄、线段三类分别验证。

## 4. F4：标签超出画布边缘的确定性处理

**原问题 `[事实]`**：2A.1 §3.4/§4.2 的 `[margin, width-margin-w]` 在 `w > width-2*margin` 时上界小于下界，未定义结果。

**冻结规则 `[建议]`**（替换 2A.1 §3.4「标签超出画布边缘」行，补入 §4.2）：

令 `availLeft=margin`、`availTop=margin`、`availW=max(0, width-2*margin)`、`availH=max(0, height-2*margin)`；对任一候选产生的原始矩形 `(x,y,w,h)`（`w,h` 为测量尺寸，**保持不变，不裁剪、不缩小文字**）：

```text
x' = (w <= availW) ? clamp(x, availLeft, availLeft + availW - w) : availLeft
y' = (h <= availH) ? clamp(y, availTop,  availTop  + availH - h) : availTop
crowded = overlapCrowded || (w > availW) || (h > availH)
```

| 情形 | 位置 | 尺寸 | crowded |
|---|---|---|---|
| 宽高均正常 | 完整约束在可用区内，按候选搜索 | 原测量尺寸 | 仅看重叠 |
| 仅宽超出 | 左边缘对齐 `availLeft` | 完整 `w,h` | `true` |
| 仅高超出 | 上边缘对齐 `availTop` | 完整 `w,h` | `true` |
| 宽高均超出 | 左上角对齐 `(availLeft, availTop)` | 完整 `w,h` | `true` |

- 边缘调整确定性：同一输入恒得同一 `LabelPlacement`；**不隐藏标签、不截断文本、不改变测量尺寸**；与 `chartLabels.ts:78–79` 的 `cw=min(...)` 截断不同，force2d 明确保留完整尺寸。
- `LabelPlacement.width/height` 始终为完整测量尺寸，`crowded` 如实标记，交由调用方决定是否换用更短文案。

**补充测试 `[建议]`**：正常约束；`w>availW` 仅宽超；`h>availH` 仅高超；双超；`availW=0`；边缘 clamp 后 `text/size` 未变且结果确定；无标签隐藏。

## 5. F5：surface 清屏后的 Canvas 状态恢复契约

**原问题 `[事实]`**：2A.1 §2.1 仅写「恢复变换」，未规定恢复目标与非默认 transform 的处理，可能恢复过期 DPR。

**冻结契约 `[建议]`**（细化 2A.1 §2.1、§2.2）：

```ts
export interface SurfaceMetrics {
  width: number; height: number        // CSS px
  dpr: number
  deviceWidth: number; deviceHeight: number  // 设备像素
}
export interface SurfaceFrame { ctx: CanvasRenderingContext2D; metrics: SurfaceMetrics }
export function prepareSurface(canvas: HTMLCanvasElement | null): SurfaceFrame | null
export function clearSurface(ctx: CanvasRenderingContext2D, metrics: SurfaceMetrics): void
```

1. **初始化**：`prepareSurface` 读 `clientWidth/clientHeight` 与 `window.devicePixelRatio`（非有限或 ≤0 → 返回 `null`），`deviceWidth=round(cssW*dpr)`、`deviceHeight=round(cssH*dpr)`，仅当 `canvas.width/height` 不同时赋值，随后 `ctx.setTransform(dpr,0,0,dpr,0,0)`。此后绘图坐标以 **CSS 像素**为基准。
2. **清屏**：
   ```ts
   ctx.setTransform(1, 0, 0, 1, 0, 0)
   ctx.clearRect(0, 0, metrics.deviceWidth, metrics.deviceHeight)
   ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0)
   ```
   清屏临时使用设备像素坐标；**结束后显式恢复为传入 `metrics.dpr` 对应的变换矩阵**，不使用 `save/restore` 恢复可能已过期或非默认的旧变换，不读历史 DPR。
3. **不变量**：清屏不改变 Canvas 实际尺寸（`canvas.width/height` 不变）；清屏后后续绘图仍为 CSS px 基准；`setTransform` 为绝对赋值，连续多次清屏**不累计变换误差**（幂等）。

**专项测试 `[建议]`**（假 ctx 记录 `setTransform`/`clearRect` 调用与尺寸）：
- DPR=1、2、3 三组初始化尺寸与变换；
- 清屏前预设非默认 transform（如 `(2,0,0,2,10,20)` 或 `scale(3,3)`），清屏后矩阵仍为 `(metrics.dpr,0,0,metrics.dpr,0,0)`；
- 连续 3 次清屏，矩阵与清屏范围逐次一致、无累计变化；
- 清屏后箭头与标签的绘制坐标/线宽/字号按 CSS px 基准，比例不随 DPR 或重复清屏改变。

**三层验证区分 `[建议]`**：
- **单元测试**（阶段2B/2D，假 ctx）：验证变换序列、设备像素清屏范围、画布尺寸不变、连续幂等；
- **浏览器验证**（阶段2E）：WebKit 高 DPR 连续重绘的实际像素无残影（不新增依赖）；
- **iPad Safari 实机**（阶段2E，用户确认）：真机高 DPR 连续重绘、横竖屏切换无残影且触控位置准确。单元测试不能替代后两者。

## 6. 保持不变的架构与 API `[建议]`

除 F1–F5 外，阶段2A.1 全部沿用：方案 B 与依赖边界（§1）、surface/纯核心分层与 `SurfaceMetrics` 区分（§2）、物理与 CSS 坐标定义及 pan=CSS px（§3.1）、fit/fixed 原点与比例尺公式及拖动冻结（§3.2、§3.3）、异常返回策略（§3.4，标签边缘行以 F4 替换）、`LabelSpec`/`LabelLayoutInput`/`LabelPlacement` 与优先级/有限候选/`crowded`（§4.1、§4.2 除 F4）、`RenderSceneInput` 与标签外置、绘制顺序与 `RenderOptions`（§6）、目录结构（§7）、阶段2B–2E 划分（§8）。14 条已确认架构决策（任务书 §二）全部冻结，不再讨论。

## 7. 阶段2B–2E 实施边界与阶段2B 验收 `[建议]`

| 子阶段 | 边界（与 2A.1 §8 一致） |
|---|---|
| 2B | `types.ts`、`surface.ts`、`viewport.ts`；不含绘制、标签布局、命中检测 |
| 2C | `primitives.ts`、`labels.ts` |
| 2D | `hitTest.ts`、`render.ts`、`index.ts` |
| 2E | 全量回归、WebKit 高 DPR、真机 iPad 验收 |

**阶段2B 明确验收标准 `[建议]`**：
1. **零依赖越界**：`src/core/force2d/` 不 import `kinematics2d/**`、React、`src/modules/**`、`three`；已跟踪文件 `git diff` 为空。
2. **surface（F5）**：DPR=1/2/3 尺寸与变换正确；清屏前非默认 transform 后恢复 `metrics.dpr` 矩阵；不改画布尺寸；连续清屏无累计误差；CSS px 绘图尺寸不随 DPR/重复清屏变化。
3. **viewport（F1）**：fit 公式与 `mapping.ts:39–45` 等价；fixed 严格保持 `fixedScale`；T1–T4 四项切换测试通过（中心保持、视觉尺寸按比例、pan CSS px 语义、双向转换回代）。
4. **边界**：2A.1 §3.4 全表（标签边缘以 F4 为准）不产 NaN/Infinity、失败带明确 `reason`。
5. **闸门**：新增专项测试全绿；32 既有脚本回归（历史 2 项基线失败如实区分）；`tsc -b`、`oxlint`、`npm run build` 通过；28 项冻结 SHA256 不变；不注册模型、不部署。

## 8. 已冻结与待用户决定

- **已冻结 `[建议]`**：14 条架构决策；F1–F5 五项修订；`SurfaceMetrics`/`SurfaceFrame`、`createViewport`/`withPan`、`LabelSpec`/`LabelLayoutInput`/`LabelPlacement`、`HitTarget` 判别联合、`HitTestInput`/`HitResult`、`RenderSceneInput` 公共 API 契约；阶段2B 验收标准。
- **仍需用户决定 `[待讨论]`**：U1 是否批准方案 B（接受约 100 行稳定原语重复、不抽取中性层）；U4 阶段2E 真机 iPad 验收执行方；以及**阶段2B 本身的开发授权**（本报告提交审阅不代表自动批准）。2A.1 的 U2（pan=CSS px）、U3（renderScene 标签外置）随本冻结报告沿用，如无异议即视为确认。

## 9. 阶段2A.2完成结论

**[事实]** 五项最小修订完成，最终设计冻结。仅新增本报告；`git diff --stat` 已跟踪文件为空；未创建 `force2d` 目录、未编写任何 `types.ts`/`surface.ts`/`viewport.ts`、未改任何现有源码与配置；HEAD 仍为 `c4ff46d`、`v4.0.0`→`52e54ac`；无 Git 写操作或部署。

**阶段2A.2 立即停止**，等待你与 ChatGPT 审阅及明确授权后再决定是否进入阶段2B。
