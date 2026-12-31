# force2d公共二维力矢量绘图层——阶段2D最终接口冻结报告 V1.2

> 增量版：V1.0 与 V1.1 全部未改内容一律引用原报告对应章节，本文只列本次 F1–F3 修订及同步调整的导出、依赖图与测试要求。
> 标注：`[事实]` 源码/状态实测；`[修订]` 相对 V1.1 的冻结修订；`[沿用]` V1.1 已确认不变；`[待决定]` 仍需用户裁定。
> 本任务**仅修订设计文档**，不修改源码与测试，不进入阶段2D开发。

## 0. 基线与只读核查 `[事实]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 为空。`src/core/force2d/` 仍为 5 个已验收文件（`types.ts`/`surface.ts`/`viewport.ts`/`primitives.ts`/`labels.ts`），无 `geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts`。只读复核：`types.ts:9–84` 仅 `import type { Vec2 } from '../vector2d/types'`，已定义 `ScreenPoint` 等纯几何类型，当前无 `HitRect`/`HitTarget`；`primitives.ts:164–173` `withContext` 成对 `save/restore` + 显式清空虚线；`primitives.ts:209–254` `drawArrow` 公式。

> **承接确认 `[沿用]`**：V1.1 §5.1 的角度方向更正已由本任务书 §五.9 正式确认冻结，即 `startAngleScreen = -startAngle`、`endAngleScreen = -endAngle`、`anticlockwiseScreen = anticlockwise`；V1.1 §12.1 不再列为待审查项。

## 1. 修订总览 `[修订]`

| 编号 | 问题 | 修订落点（V1.1 → V1.2） |
|---|---|---|
| F1 | `HitRect`/`HitTarget` 归属与 `geometry.ts` 依赖冲突 | V1.1 §3、§9、§10、§11 → 本文 §2、§5、§6、§7 |
| F2 | `measureLabel` 异常恢复边界未闭合 | V1.1 §2 → 本文 §3 |
| F3 | `drawArrowGeometry` 非法几何处理策略未闭合 | V1.1 §4 → 本文 §4 |

## 2. F1：`HitRect`/`HitTarget` 统一归属 `types.ts` `[修订]`

替换 V1.1 §3 中「`hitTest.ts` 定义 `HitRect`/`HitTarget`」及 V1.1 §9/§10 对应依赖描述。**阶段2D 实施时仅追加至 `src/core/force2d/types.ts`**（不改动已验收的既有类型）：

```ts
// src/core/force2d/types.ts（追加；ScreenPoint 使用本文件已有定义）
export interface HitRect {
  x: number
  y: number
  width: number
  height: number
}

export type HitTarget =
  | {
      id: string
      part: 'endpoint' | 'handle'
      center: ScreenPoint
      priority?: number
      hitRadius?: number
    }
  | {
      id: string
      part: 'segment'
      start: ScreenPoint
      end: ScreenPoint
      priority?: number
      hitRadius?: number
    }
  | {
      id: string
      part: 'label'
      rect: HitRect
      priority?: number
    }
```

**归属与引用规则 `[修订]`**
1. `HitRect` 与 `HitTarget` 是纯几何数据类型，**不属于命中算法模块**，统一定义于 `types.ts`；`types.ts` 不依赖 `geometry.ts`/`hitTest.ts`/`render.ts`/`labels.ts`，也不新增 import（仅沿用既有 `Vec2` 类型重导出与 `ScreenPoint`）。
2. `geometry.ts` 从 `./types` 引入 `HitTarget`、`HitRect` 等纯类型；`buildHitTargets(view, labels, options?)` 返回 `readonly HitTarget[]`，**仍不得依赖 `hitTest.ts`**。`LabelPlacement` 的四数值复制为 `HitRect`：`{ x: placement.x, y: placement.y, width: placement.width, height: placement.height }`，`id = placement.id`，`priority = options?.labelPriority ?? 0`；只复制数值，不重新计算位置或尺寸，绘制与命中共用同一份 `LabelPlacement`。
3. `hitTest.ts` 从 `./types` 引入 `HitTarget`、`HitRect`、`ScreenPoint` 等纯类型，**不再自行定义 `HitRect` 和 `HitTarget`**；`HitTestInput`/`HitResult` 仍定义于 `hitTest.ts`（算法入口与结果类型，未要求迁移）。`hitTest.ts` 不依赖 `labels.ts`、`geometry.ts`、`render.ts`。
4. `HitTarget` 的判定、优先级排序（`priority` 降序 → `handle > endpoint > label > segment` → `distance` 升序 → `id` code-unit 字典序）、默认 `hitRadius = 22 CSS px`（半径，直径 44）、视觉尺寸分离与非法目标跳过规则**全部沿用 V1.1 §3/§11，不变**。

## 3. F2：`measureLabel` 异常恢复边界 `[修订]`

接口签名、`LabelSize`、字体回退、`TextMetrics` 高度规则与非法输入规则**全部沿用 V1.1 §2**；本轮仅闭合异常与状态恢复契约。

**最终行为二分 `[修订]`**：只有 `save → font 设置 → measureText → restore` 全部成功且尺寸校验通过，才返回有限且符合 V1.1 规则的 `LabelSize`；**任意环节失败（含 `restore` 抛异常）一律返回 `{ width: 0, height: 0 }`**，不得让 Canvas 状态恢复异常逃逸到调用方，不得因 `finally` 执行成功而把先前的失败翻转为有效尺寸。

**异常状态与测量结果分离（建议实现结构 `[建议]`）**

```ts
export function measureLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  font?: string,
): LabelSize {
  const zero: LabelSize = { width: 0, height: 0 }
  if (!ctx || typeof text !== 'string' || text === '' ||
      typeof ctx.save !== 'function' || typeof ctx.restore !== 'function' ||
      typeof ctx.measureText !== 'function') return zero

  const fontToUse = typeof font === 'string' && font.trim() !== '' ? font : DEFAULT_FONT
  let saved = false
  let failed = false
  let metrics: TextMetrics | null = null

  try {
    ctx.save()
    saved = true
    try {
      ctx.font = fontToUse
      metrics = ctx.measureText(text)
    } catch {
      failed = true
    }
  } catch {
    failed = true // save 失败：不执行后续测量，也不调用 restore
  } finally {
    if (saved) {
      try {
        ctx.restore()
      } catch {
        failed = true // 恢复异常被吞掉并标记为失败，不逃逸
      }
    }
  }

  if (failed || !metrics) return zero
  // 以下按 V1.1 §2 规则计算 width/height；width 非有限/负数或高度计算失败均返回 zero
}
```

| 异常点 | 处理 | 返回值 |
|---|---|---|
| `ctx.save()` 抛异常 | 不执行 font 设置与 `measureText`，不调用 `restore`，`failed=true` | `{0,0}` |
| `ctx.font = fontToUse` 抛异常 | 标记 `failed=true`，`finally` 仍尝试 `restore` 恢复状态 | `{0,0}` |
| `ctx.measureText()` 抛异常 | 标记 `failed=true`，`finally` 仍执行 `restore` | `{0,0}` |
| `ctx.restore()` 抛异常 | `catch` 吞掉并标记 `failed=true`，不向调用方抛出 | `{0,0}` |
| 全部成功且尺寸合法 | `save`/`restore` 严格配对，Canvas 状态无污染 | 有效 `LabelSize` |

`labels.ts` 保持纯数值布局不变，不调用 `measureLabel`/`measureText`/DOM；调用方仍须按 `width > 0 && height > 0` 校验，失败跳过该标签。

## 4. F3：`drawArrowGeometry` 非法几何处理策略 `[修订]`

V1.1 §4 的接口定义、`projectScene` 唯一计算规则、`renderScene` 调用 `drawArrowGeometry`、原 `drawArrow` 兼容规则**全部沿用不变**；本轮明确四态行为与 `renderScene` 对齐策略。

| 状态 | 条件 | `drawArrowGeometry` 行为 |
|---|---|---|
| **正常箭头** | `tail/tip/shaftEnd` 均有限；`wings` 为两个有限坐标；`head` 为有限正数 | 绘制 `tail → shaftEnd` 轴线；填充 `tip → wings[0] → wings[1] → closePath` 三角；**不重算**翼、基线或长度 |
| **零长度矢量** | `tail === tip` | 不绘制轴线、不绘制三角，不产 NaN/Infinity，不抛异常（优先于其他几何校验） |
| **非零矢量、`wings === null`** | `tail ≠ tip` 且所有坐标有限、`wings === null` | 采用**无箭头策略**：只绘制 `tail → tip` 普通线段；不补算 `shaftEnd`/`wings`，不画三角（不重算几何） |
| **非法几何** | `tail/tip/shaftEnd` 含非有限坐标；`wings` 非 `null` 但含非有限坐标或结构不完整；`wings` 非 `null` 但 `head` 非有限或 `≤ 0`；`geometry` 结构不完整 | **不绘制、不修复、不重算**，不产 NaN/Infinity，不向调用方抛异常 |

**绘图状态 `[沿用]`**：继续由 `primitives.ts` 现有 `withContext` 成对 `save/restore` 保护；三角填充前显式 `ctx.setLineDash([])`，不污染调用方 Canvas 状态，不修改变换矩阵。

**`renderScene` 对齐策略 `[修订]`**：对每个有 `arrowStyle` 的 `VectorSegmentView` 逐项校验其箭头几何，并调用 `drawArrowGeometry(ctx, toArrowGeometry(view), mappedArrowStyle)`；遇到**非法箭头几何时直接跳过该矢量绘制**，不退化调用 `drawArrow`、不尝试修复、不以 `drawLine` 替代、不抛异常、不产 NaN，其余场景成员继续绘制。`buildHitTargets` 对同一非法矢量同样跳过对应命中目标，保持绘制与命中一致。零长度矢量不绘制箭头且不产 NaN；`wings === null` 的非零矢量按 §4「无箭头策略」只绘制 `tail → tip` 线段，命中仍取 `tail/tip`。

## 5. 修订后 `index.ts` 公共导出清单 `[修订]`

V1.1 §9 其余导出**见上**，本轮仅以下变化（显式导出，不使用 `export *`）：

```ts
// 类型导出：HitRect、HitTarget 统一从 types.ts 导出，不再从 hitTest.ts 导出
export type { Vec2, ScreenPoint, Insets, PlaneBounds, SurfaceMetrics, SurfaceFrame,
  ViewportMode, ViewportSpec, Viewport, ViewportFailureReason, ViewportResult,
  HitRect, HitTarget } from './types'
export type { HitTestInput, HitResult } from './hitTest'
```
其余运行时导出（含 `drawArrowGeometry`、`measureLabel`）与 V1.1 §9 一致，不变。

## 6. 修订后完整依赖图 `[修订]`

替换 V1.1 §10 依赖段；无环，V1.1 §10 实施顺序（Step 1–6）不变，其中 Step 1 追加「在 `types.ts` 仅追加 `HitRect`/`HitTarget` 公共类型」。

```text
types.ts
  ↑
  ├── surface.ts
  ├── viewport.ts
  ├── labels.ts
  ├── primitives.ts
  ├── geometry.ts
  ├── hitTest.ts
  └── render.ts

geometry.ts  → ./types（纯类型，含 HitTarget/HitRect）、./labels（LabelPlacement 纯类型）
               不依赖 primitives.ts、hitTest.ts、render.ts
hitTest.ts   → 仅 ./types（纯类型，含 HitTarget/HitRect/ScreenPoint）
               不依赖 labels.ts、geometry.ts、render.ts
render.ts    → ./types、./surface、./geometry（Scene2DView 纯类型）、
               ./labels（RenderLabel 相关类型）、./primitives（绘图函数）
               不依赖 hitTest.ts
index.ts     → 最上层，仅显式汇总公共类型与函数，不用 export *，无循环依赖
```
全部模块禁止依赖 `kinematics2d/**`、`src/modules/**`、React、Three.js 与新增第三方依赖。

## 7. 修订后阶段2D专项测试要求 `[修订]`

V1.1 §11 全部测试要求**继续保留**；本轮新增以下测试项：

| 项 | 测试要求 |
|---|---|
| F1 类型归属 | ① `HitRect`/`HitTarget` 只在 `types.ts` 定义；② `geometry.ts` 使用 `HitTarget[]` 且不依赖 `hitTest.ts`；③ `hitTest.ts` 使用 `HitTarget` 且不依赖 `geometry.ts`；④ `hitTest.ts` 不存在对 `labels.ts` 的依赖；⑤ `index.ts` 从 `types.ts` 显式导出 `HitRect`/`HitTarget`；⑥ 静态依赖检查无循环依赖 |
| F2 异常恢复 | ① `ctx.save()` 抛异常返回 `{0,0}`；② `ctx.font` 设置抛异常返回 `{0,0}`；③ `ctx.measureText()` 抛异常返回 `{0,0}`；④ `ctx.restore()` 抛异常返回 `{0,0}` 且不逃逸；⑤ 正常路径 `save/restore` 严格配对；⑥ 测量失败不因 `finally` 成功而返回有效尺寸；⑦ Canvas 状态无可观察污染 |
| F3 箭头几何 | ① 正常预计算箭头按原 `tail/shaftEnd/wings` 绘制；② `drawArrowGeometry` 不重新计算几何；③ 零长度矢量不绘制；④ `wings===null` 只绘制普通 `tail→tip` 线段；⑤ 非法坐标或非法 `head` 不绘制非法箭头；⑥ 所有异常不产 NaN/Infinity、不抛异常；⑦ `renderScene` 遇非法箭头几何跳过该矢量且与命中一致；⑧ 原 `drawArrow` 行为不变；⑨ 原 `drawArrow` 与 `projectScene` 生成几何交 `drawArrowGeometry` 的结果一致 |

## 8. 保持不变的 V1.1 设计 `[沿用]`

本任务书 §五所列 22 项全部不变，不重新讨论。要点索引：V1.0 §1/§3/§4/§6/§10/§11/§12/§15；V1.1 §2/§4/§5/§6/§7/§8/§9/§10/§11/§12。其中 `AngleArc` 方向转换与跨 ±π 扫掠、`hitPolyline` 与 Canvas 弧线一致、`AxesView` 隐藏语义、`renderScene` 对象参数与原语映射表、`showAux` 合并控制、`arcSegmentCount` 默认 12/上限 32/非法回退 12、`hitEndpoints` 默认 `'none'`、`hitRadius` 默认 22（半径）均已冻结。

## 9. 剩余待决定事项 `[待决定]`

1. **阶段2D 实施授权**：需用户明确授权后方可开始编码，并确认对已验收 `primitives.ts` 仅追加 `measureLabel`/`LabelSize`/`ArrowGeometry`/`drawArrowGeometry`、对已验收 `types.ts` 仅追加 `HitRect`/`HitTarget`。
2. **继承 V1.0 §16 / V1.1 §12 未决项**：`arcSegmentCount` 实机精度验证、哪些模型显式开启 `hitEndpoints`、`ScaleBarSpec.text` 单位文案、阶段2D 测试脚本组织方式。
3. **`[冻结/待执行]` 阶段2E** 由用户在 iPad Safari 真机验收，ChatGPT 制定项目并审查；自动化与模拟视口不可替代。
4. **`[事实]` 历史基线** `ticker-f2b.test.mjs:321`、`ticker-f2c.test.mjs:320` 两项全量测试失败保持不变，不得为消除失败修改既有测试。

## 10. 源码未修改、Git状态与只读核查证明 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改；HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- `src/core/force2d/` 仍仅为 5 个已验收文件；`geometry.ts`/`hitTest.ts`/`render.ts`/`index.ts` 均未创建；`types.ts`/`primitives.ts`/`labels.ts`/`surface.ts`/`viewport.ts` 与两份阶段测试脚本均未改动。
- 只读证据：`types.ts:9–84`（仅 `Vec2` import，无 `HitRect`/`HitTarget`）、`primitives.ts:164–173`（`withContext`）、`primitives.ts:209–254`（`drawArrow`）、V1.0 §2/§7/§11/§12/§13/§15、V1.1 §2/§3/§4/§5/§9/§10/§11/§12。
- 无 Git commit/push/tag/Release、无部署、无新增依赖；本次仅新增本报告文档。

**V1.2 最终接口冻结完成即停止**，不得进入阶段2D代码开发，等待将本报告交 ChatGPT 独立审查，确认接口、类型归属和依赖边界全部闭合后，再由用户明确授权阶段2D实施。
