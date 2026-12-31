# force2d公共二维力矢量绘图层——阶段2B实施报告 V1.0

## 1. 实际新增文件及职责 `[事实]`

| 文件 | 行数/字节 | 职责 |
|---|---|---|
| `src/core/force2d/types.ts` | 84 行 / 2,106 B | 阶段2B纯类型：`ScreenPoint`、`Insets`、`PlaneBounds`、`SurfaceMetrics`、`SurfaceFrame`、`ViewportMode`、`ViewportSpec`、`Viewport`、`ViewportFailureReason`、`ViewportResult`；复用并重导出 `vector2d/Vec2` |
| `src/core/force2d/surface.ts` | 45 行 / 1,669 B | 唯一 Canvas DOM 适配层：`prepareSurface`、`clearSurface`（F5 清屏状态契约） |
| `src/core/force2d/viewport.ts` | 159 行 / 5,778 B | 纯数值视口：`DEFAULT_POINT_SCALE`、`createViewport`、`withPan`（F1 模式切换语义） |
| `scripts/force2d-stage2b.test.mjs` | 395 行 / 16,000 B | 阶段2B专项测试 A01–A11、B01–B25 共 36 项 |
| 本报告 | — | 实施与验收结论 |

未创建 `primitives.ts`、`labels.ts`、`hitTest.ts`、`render.ts`、`index.ts` 或任何模型/页面文件。

## 2. types.ts 最终类型与关键设计 `[事实]/[建议]`

- `[事实]` `import type { Vec2 } from '../vector2d/types'` 并 `export type { Vec2 }`，未重复定义同义物理向量类型。
- `[事实]` `ScreenPoint` 注释明确 CSS px（x 右正、y 下正）；`SurfaceMetrics = { width, height, dpr, deviceWidth, deviceHeight }`；`SurfaceFrame = { ctx: CanvasRenderingContext2D, metrics }`。
- `[事实]` `ViewportSpec = { mode:'fit'|'fixed', fixedScale?, pan?, insets?: Partial<Insets>, minScale?, maxScale? }`；`Viewport` 暴露 `mode/scale/origin/pan/bounds/insets/metrics/toScreen/toPhysical`。
- `[事实]` 判别返回 `ViewportResult = {ok:true, viewport} | {ok:false, reason:ViewportFailureReason}`，`reason` 枚举 `invalid-surface | invalid-bounds | invalid-fixed-scale | invalid-spec | non-finite-viewport`。
- `[建议]` 未提前定义阶段2C/2D 的场景绘制与命中类型，符合阶段边界。

## 3. surface.ts 实现与 F5 状态恢复 `[事实]`

- `prepareSurface(canvas)`：读 `canvas.clientWidth/clientHeight`、`window.devicePixelRatio`；canvas 为 null、CSS 宽高或 DPR 非有限/≤0、`round(css*dpr)` 非有限/≤0 均返回 `null` 不抛异常；**仅当** `canvas.width/height` 与目标设备像素不同时赋值；随后 `ctx.setTransform(dpr,0,0,dpr,0,0)`；返回 `{ctx, metrics}`，其中 `width/height` 恒为 CSS px，`deviceWidth/deviceHeight` 为设备像素。不建立 `ResizeObserver`、事件监听或动画循环。
- `clearSurface(ctx, metrics)` 严格按 F5 三步：`setTransform(1,0,0,1,0,0)` → `clearRect(0,0,metrics.deviceWidth,metrics.deviceHeight)` → `setTransform(metrics.dpr,0,0,metrics.dpr,0,0)`。不使用 `save/restore`，不读历史 DPR，不改画布尺寸；连续清屏为绝对赋值，无累计误差；清屏后绘图仍以 CSS px 为基准。
- 未修改、未导入 `kinematics2d/canvas.ts`。

## 4. viewport.ts 实现与 F1 切换语义 `[事实]`

- 坐标映射：`toScreen(p)={x:origin.x+p.x*scale, y:origin.y-p.y*scale}`、`toPhysical(s)={x:(s.x-origin.x)/scale, y:(origin.y-s.y)/scale}`，横纵唯一 `scale`，物理 y 向上、屏幕 y 向下。
- `fit`：`scale=min(usableW/spanX, usableH/spanY)`，零范围方向不参与 `min`；双零范围取合法 `fixedScale`，否则 `DEFAULT_POINT_SCALE=1`（显示常量，非物理容差）；`minScale/maxScale` 仅 fit 生效。
- `fixed`：`scale=spec.fixedScale`，不因内容越界自动缩放；非有限或 ≤0 返回 `invalid-fixed-scale`。
- 统一原点：`origin.x=left+usableW/2-centerX*scale+pan.x`、`origin.y=top+usableH/2+centerY*scale+pan.y`。fit/fixed 共用中心定位，pan 不变时场景中心屏幕坐标与 scale 无关，但视觉尺寸按 `scale_new/scale_old` 改变（F1）。
- `withPan(viewport, deltaCssPx)`：仅更新 CSS px `pan` 与 `origin`，不改 `scale`、不重算 fit、不修改输入；通过 `makeViewport` 重建 `toScreen`/`toPhysical` 闭包绑定新 origin；delta 或结果非有限时保守返回原 viewport（不产 NaN）。
- 异常返回：非法 metrics/insets/usable≤0→`invalid-surface`；非法 bounds→`invalid-bounds`；非法 mode/pan/min/max→`invalid-spec`；非法 fixedScale→`invalid-fixed-scale`；scale 或 origin 非有限→`non-finite-viewport`。未新增物理容差常量，未修改 `vector2d` 七常量。

## 5. 阶段2B专项测试 `[事实]`

`node --test scripts/force2d-stage2b.test.mjs`：**36/36 通过**（2 套件，0 失败）。
- A 组 11 项：A01 null、A02 非法 CSS 尺寸、A03 DPR=1/2/3、A04 尺寸未变不重复赋值、A05 尺寸变化更新、A06 非法 DPR、A07 清屏三步顺序、A08 非默认 transform 后恢复 `metrics.dpr`、A09 连续三次清屏无累计、A10 清屏不改画布尺寸、A11 DPR=1/2/3 CSS px 基准一致。
- B 组 25 项：B01–B03 fit 主导与非对称 insets、B04 y 轴方向、B05 双向回代、B06 与 `mapping.ts:39–45` 公式等价（脚本内联复算，**不 import** 该模块）、B07–B08 fixed 不缩放、B09–B10 pan 与 withPan、B11–B13 三类零范围、B14–B19 六类异常返回、B20–B23 模式切换四项（F1）、B24 全有限性、B25 withPan 闭包绑定回归。

## 6. 全量测试与历史失败区分 `[事实]`

`node --test scripts/*.test.mjs`（33 脚本）：**601 项，599 通过，2 失败**。失败仍为历史基线两项，与阶段2B无关、未修改其断言：
1. `scripts/ticker-f2b.test.mjs:321`「D3 registry 检查、lint、production build 与配置只读状态」：`package.json.dependencies` 相对 HEAD 的增量断言（HEAD 已含 `three`）。
2. `scripts/ticker-f2c.test.mjs:320`「D1 全量回归」：子进程联动调用 `ticker-f2b.test.mjs` 失败。

阶段2B新增 36 项全部通过，**新增失败 0 项**。

## 7. 类型、lint、构建 `[事实]`

- `npx tsc -b --pretty false`：0 error。
- `npm run lint`（oxlint）：1 warning / 0 errors，唯一 warning 为既有 `src/modules/kinematics/uniform-acceleration/components/PresetBar.tsx:10`，阶段2B文件零 warning。
- `npm run build`：成功（`✓ built in 192ms`；既有 chunk >500 kB 提示，无失败）。

## 8. 28项冻结 SHA256 `[事实]`

`node --test scripts/ticker-f4.test.mjs`：10/10 通过，内含 28 项 `FROZEN_SHA256` 校验零变化。

## 9. 依赖边界检查 `[事实]`

`grep -rn "^import\|^export" src/core/force2d/` 结果仅含 `../vector2d/types` 与本地 `./types`；无 `kinematics2d/**`、`src/modules/**`、React、Three.js 或新依赖。`window.devicePixelRatio` 与 `HTMLCanvasElement` 仅出现在 `surface.ts`；`viewport.ts` 无任何 DOM/window/Canvas 运行时访问。

## 10. Git 状态与基线 `[事实]`

- `git diff --stat`：**空**，已跟踪文件零修改。
- HEAD：`c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`；`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- 本次新增未跟踪文件仅上述 3 个源码 + 1 个测试脚本 + 本报告；无 commit/push/tag/Release/部署。

## 11. 未解决问题与风险 `[建议]/[待讨论]`

- `[待讨论]` 继承 U1（方案 B 批准）与 U4（阶段2E 真机 iPad 验收执行方）；阶段2B 授权已按任务书执行，2C 需另行授权。
- `[建议]` `withPan` 对非有限 delta/结果采用恒等返回，保证不产 NaN；调用方应在事件层过滤非有限触控差量。
- `[建议]` WebKit 高 DPR 残影与真机触控表现只能在阶段2E 通过浏览器/iPad Safari 实测确认，假 ctx 单测仅覆盖变换与清屏契约。

## 12. 范围外修改核查 `[事实]`

**无任何范围外修改**：未改 `vector2d`、`kinematics2d`、6 个既有运动学模型、注册系统、教材数据与映射、路由、页面、`src/index.css`、配置、现有测试或 `package.json`；未创建阶段2C/2D 文件；未执行 Git 写操作或部署。

**阶段2B 完成即停止**，等待 ChatGPT 审查本报告并由用户明确决定是否进入阶段2C。
