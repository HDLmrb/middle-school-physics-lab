# force2d公共二维力矢量绘图层——阶段2D实施报告 V1.0

> 依据：《阶段2D最终接口冻结报告 V1.3》为唯一最终接口冻结基线（V1.0–V1.2 未改事项见上）。
> 标注：`[已实现并通过测试]` / `[已实现但尚未验证]` / `[尚未实现]` / `[需要用户实际验收]`。
> 本阶段完成即停止，未进入阶段2E，未开发模型 UI，未执行 Git 归档或部署。

## 0. 实施前基线核对 `[已实现并通过测试]`

HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`，`git diff --stat` 空。实施前 `force2d` 仅 5 个已验收文件；`vector2d` 导出 `Vec2`、7 容差常量与向量纯函数不变；阶段2B/2C/vector2d 专项 **111/111** 通过；V1.3 与目录、接口一致。历史两项失败记录为 `scripts/ticker-f2b.test.mjs:321`、`scripts/ticker-f2c.test.mjs:320`。

## 1. 实际新增和修改文件清单

| 类别 | 文件 | 规模 | 说明 |
|---|---|---|---|
| 新增 | `src/core/force2d/geometry.ts` | 642 行 / 22,097 B | 场景类型、投影、共享箭头校验、命中派生 |
| 新增 | `src/core/force2d/hitTest.ts` | 124 行 / 4,306 B | 纯函数命中检测 |
| 新增 | `src/core/force2d/render.ts` | 250 行 / 8,688 B | 统一 Canvas 场景渲染 |
| 新增 | `src/core/force2d/index.ts` | 38 行 / 1,834 B | V1.3 §2 显式公共导出 |
| 仅追加 | `src/core/force2d/types.ts` | 84→116 行 / 1,669→2,751 B | 追加 `HitRect`、`HitTarget` |
| 仅追加 | `src/core/force2d/primitives.ts` | 424→540 行 / 14,415→17,918 B | 追加 `LabelSize`、`measureLabel`、`ArrowGeometry`、`drawArrowGeometry` 与共享校验引用 |
| 新增测试 | `scripts/force2d-stage2d.test.mjs` | 511 行 / 27,143 B | A–F 六组专项测试，13/13 通过 |

未修改 `surface.ts`、`viewport.ts`、`labels.ts`、`vector2d/**`、`kinematics2d/**`、`src/modules/**`、注册、教材、路由与页面；未新增第三方依赖。

## 2. 各文件职责与关键接口

- **`types.ts`**：仅追加 `HitRect`、`HitTarget` 判别联合，沿用本文件 `ScreenPoint` 与 `Vec2` 重导出；不含算法。
- **`geometry.ts`**：`SceneLineStyle`/`SceneArrowStyle`/`SceneHandleStyle`/`SceneAxesSpec`、`VectorSegment`/`AuxLine`/`AngleArc`/`Handle`/`ScaleBarSpec`/`Scene2D`、`VectorSegmentView`/`AuxLineView`/`AngleArcView`（含 `sweepAngle`/`arcEndAngle`）/`HandleView`/`AxesView`/`ScaleBarView`/`Scene2DView`、`BuildHitTargetsOptions`、`ArrowGeometryValidation`；函数 `validateArrowGeometry(geometry: unknown)`、`projectScene(scene, viewport)`、`buildHitTargets(view, labels, options?)`。
- **`primitives.ts` 增量**：`LabelSize`、`measureLabel(ctx, text, font?)`、`ArrowGeometry`、`drawArrowGeometry(ctx, geometry, style?)`；既有 `drawArrow` 等函数零改动。
- **`hitTest.ts`**：`HitTestInput`、`HitResult`、`hitTest(input)`；`HitRect`/`HitTarget` 从 `types.ts` 导入。
- **`render.ts`**：`RenderLabel`、`RenderOptions`、`RenderSceneInput`、`renderScene(input)`；私有纯值映射 `mapLineStyle`/`mapArrowStyle`/`mapHandleStyle`/`mapAxesSpec`/`toArrowGeometry`。
- **`index.ts`**：V1.3 §2 完整显式导出清单（56 个类型 + 34 个运行时名）。

## 3. 与 V1.3 冻结接口逐项符合情况 `[已实现并通过测试]`

| 冻结项 | 实现情况 |
|---|---|
| HitRect/HitTarget 归属 `types.ts`；`hitTest.ts` 仅依赖 `types.ts`；`geometry.ts` 不依赖 `hitTest.ts` | 符合（F01–F10 静态检查通过） |
| `measureLabel` 成功/零尺寸二分、`try/finally`、失败不保证状态恢复 | 符合（C01–C07） |
| 角度 `startAngleScreen=-startAngle`、`endAngleScreen=-endAngle`、`anticlockwiseScreen=anticlockwise`、`sweepAngle`/`arcEndAngle`/`hitPolyline` | 符合（A06–A09 八类案例） |
| `axes.show===false` → `view.axes=undefined`；`showAux` 合并控制 | 符合（A10、E01–E05） |
| `renderScene({ctx,surface,view,labels,options})` 与 §7.2 参数映射表 | 符合（E01–E14） |
| `validateArrowGeometry` 四态与严格校验顺序、三方共用 | 符合（B01–B10、E06–E14） |
| `index.ts` 完整显式导出、无 `export *`、无环 | 符合（F01–F10） |

## 4. `validateArrowGeometry` 四种状态实现与测试 `[已实现并通过测试]`

严格按「tail/tip 有限性 → 零长度 → shaftEnd/wings/head 完整结构 → 分类」执行；`Infinity === Infinity` 先在第一阶段被判 `invalid`，不会误判 `zero-length`。`valid-arrow` 返回输入引用（零复制、零重算）；`valid-no-arrow` 仅返回 `tail/tip`；`zero-length`/`invalid` 不携带几何。B01–B10 覆盖 `Infinity`、`NaN`、字段缺失、有限重合、非法 `shaftEnd`、非法 `wings`、非法 `head`、结构残缺与确定性稳定，全部通过。

## 5. `measureLabel` 异常路径测试 `[已实现并通过测试]`

C01–C07 验证：正常 `TextMetrics.width` 与 `ascent+descent`；字体尺寸回退与 12px 兜底；`save` 抛异常 → `{0,0}` 且不调用 `restore`；`font` 设置异常 → 尝试 `restore` 并返回 `{0,0}`；`measureText` 异常 → 尝试 `restore` 并返回 `{0,0}`；`restore` 异常 → 捕获不逃逸、返回 `{0,0}`（不声称状态已恢复）；`width` 非有限、空 `ctx`/非字符串/空串均返回零尺寸；正常路径 `save/restore` 严格配对且状态无污染。

## 6. 箭头绘制与命中一致性 `[已实现并通过测试]`

`projectScene` 是箭头几何唯一计算来源（`head=min(configuredHead, len*0.45)`，`shaftEnd=tip-u*head`，`wing=head*0.45`）。`drawArrowGeometry` 与 `renderScene`、`buildHitTargets` 均调用同一个 `validateArrowGeometry`：`valid-arrow` 按 `tail→shaftEnd` 与 `tip/wings[0]/wings[1]` 绘三角并按 `tail/tip` 生成命中；`valid-no-arrow` 只画 `tail→tip` 普通线段并按 `tail/tip` 命中；`zero-length`/`invalid` 既不绘制也不生成命中目标。C08–C14 断言绘制路径与预计算 `shaftEnd`/`wings` 逐项相等、故意提供非标准预计算几何时不被重算、原 `drawArrow` 与 `projectScene→drawArrowGeometry` 路径一致；E06–E14 验证渲染层四态与局部跳过。

## 7. 一次投影与共享 `Scene2DView` `[已实现并通过测试]`

`projectScene(scene, viewport)` 唯一调用 `viewport.toScreen`，生成 `Scene2DView`；`renderScene` 只接收 `Scene2DView`（不接收 `Scene2D`、不调用 `projectScene`），`buildHitTargets` 只接收 `Scene2DView` 与 `LabelPlacement[]`（无 `viewport` 参数）。A01–A15 与 E12–E14 验证投影结果、输入对象不被修改、命中端点/线段直接取 `VectorSegmentView.tail/tip`，无二次投影。

## 8. 标签布局只执行一次 `[已实现并通过测试]`

`render.ts` 与 `geometry.ts` 均不调用 `layoutLabels`/`measureLabel`；调用方先 `measureLabel`→`layoutLabels` 得到唯一 `LabelPlacement[]`，再以 `RenderLabel{placement,text,style?}` 绘字（`x=placement.x`、`y=placement.y+height/2`）、以 `buildHitTargets` 复制 `placement` 四数值为 `HitRect`。A10–A15 断言 `HitRect` 数值逐项相等，E01–E05 断言文字定位一致。

## 9. index.ts 导出清单核对 `[已实现并通过测试]`

F01–F04 逐项核对 V1.3 §2 全部类型与运行时导出均有真实来源、无重复导出、无命名冲突、无 `export *`；`HitRect`/`HitTarget` 统一来自 `types.ts`，`HitTestInput`/`HitResult` 来自 `hitTest.ts`，`ArrowGeometryValidation`/`validateArrowGeometry` 来自 `geometry.ts`；内部私有函数未导出。

## 10. 模块依赖图与循环依赖检查 `[已实现并通过测试]`

```text
types.ts ← surface, viewport, labels, geometry, hitTest, primitives, render
primitives.ts → types(类型), geometry(仅 validateArrowGeometry)
geometry.ts  → types(纯类型), labels(LabelPlacement 纯类型)
hitTest.ts   → types(纯类型)
render.ts    → types, surface, geometry, labels(类型), primitives
index.ts     → 最上层显式汇总
```
F05–F10 静态检查全部通过：无循环依赖；`geometry.ts` 不依赖 `primitives.ts`/`hitTest.ts`/`render.ts`；`hitTest.ts` 仅依赖 `types.ts`；`render.ts` 不依赖 `hitTest.ts`；`force2d` 零 `kinematics2d`/`src/modules`/React/Three.js 依赖。

## 11. 阶段2B、2C 冻结文件核对 `[已实现并通过测试]`

- 禁止修改的 `surface.ts`（1,669 B）、`viewport.ts`（5,778 B）、`labels.ts`（9,941 B）、`scripts/force2d-stage2b.test.mjs`（16,000 B）、`scripts/force2d-stage2c.test.mjs`（27,312 B）大小与修改时间均与实施前一致，SHA256：`surface=79addcaf…`、`viewport=ed43ad51…`、`labels=a6d30bf3…`、`2B测试=d1c9f4da…`、`2C测试=c0e120c1…`。
- `types.ts` 与 `primitives.ts` 仅末尾追加（既有类型与原 424 行绘图原语未改），专项 111/111 通过。
- `node --test scripts/ticker-f4.test.mjs`：10/10，28 项 `FROZEN_SHA256` 零变化。

## 12. 工程验证结果 `[已实现并通过测试]`

| 项目 | 结果 |
|---|---|
| 阶段2D专项 `force2d-stage2d.test.mjs` | **13/13 通过**（A–F 六组逐项断言） |
| 阶段2B / 2C / vector2d 专项 | **111/111 通过** |
| 全量 `node --test scripts/*.test.mjs` | 643 项，641 通过，2 失败（均为历史基线） |
| `npx tsc -b` | 0 error |
| `npm run lint` | 1 warning / 0 errors（既有 `PresetBar.tsx:10`，新增文件零 warning） |
| `npm run build` | 成功（既有 chunk >500 kB 提示） |
| 静态依赖与循环依赖 | 无越界、无环 |
| 28 项 `FROZEN_SHA256` | 10/10 通过，零变化 |

## 13. 历史失败与新增失败分别列出 `[事实]`

- **历史基线失败（2 项，未修改）**：`scripts/ticker-f2b.test.mjs:321`（`dependencies 仅新增 three`）、`scripts/ticker-f2c.test.mjs:320`（联动调用）。与阶段2C 报告基线完全一致。
- **本阶段新增失败**：**0 项**。

## 14. 尚未解决的问题与风险

- `[已实现但尚未验证]` `renderScene` 外层 `save/restore` 置于 `clearSurface` 之后以保证 F5 的绝对 dpr 变换；WebKit 高 DPR 真机残影与图层合成表现待阶段2E 实机确认。
- `[需要用户实际验收]` 阶段2E 由用户在 iPad Safari 执行，ChatGPT 制定与审查验收项目；自动化与模拟视口测试不可替代。
- `[尚未实现]` `force-composition` 模型 UI、物理计算、模块注册、教材映射与触控事件坐标换算（模型层职责，本阶段禁止）。
- `[建议]` `AngleArc.hitPolyline` 以默认 12 段（上限 32）折线近似弧线，实机交互精度待验证；`hitEndpoints` 开启范围与 `ScaleBarSpec.text` 单位文案由各模型显式给出。

## 15. Git 状态与 HEAD `[事实]`

`git diff --stat` 为空，HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`，`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。新增文件均为未跟踪工作区产物，已跟踪文件零修改。

## 16. 范围声明 `[事实]`

明确声明：未执行 Git commit/push/tag/GitHub Release，未执行生产部署，未开发 `force-composition` 模型或力的合成/分解物理计算，未创建模型页面或交互控件，未修改 `mechanics` 注册状态、教材映射或任何其他既有模型，未新增第三方依赖，未自动进入阶段2E。

**阶段2D 实施完成即停止**，等待将本报告交 ChatGPT 审查；审查通过后，再制定阶段2E 的 iPad Safari 真机验收任务。
