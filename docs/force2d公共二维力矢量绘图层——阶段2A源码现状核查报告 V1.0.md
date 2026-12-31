# force2d 公共二维力矢量绘图层——阶段2A源码现状核查报告 V1.0

## 1. 核查范围与实际源码基线

- **[事实]** HEAD：`c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`；`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`；`git diff --stat` 对已跟踪文件为空。
- **[事实]** 工作区未跟踪：`src/core/vector2d/`、`scripts/vector2d.test.mjs` 及阶段1/设计报告若干份；本次未新增 `src/core/force2d/`，未改任何源码、配置或测试。
- **[事实]** **设计基线差异**：`docs/` 下**不存在**《force2d 公共二维力矢量绘图层详细设计方案 V1.1》；本报告以任务书列出的 10 条已定原则、V1.2 技术原则、`src/core/vector2d/` 已验收实现与实际源码为依据，未假设该文档内容。
- **[事实]** 核查方式：只读目录树枚举、逐文件阅读 `src/core/*`、`src/modules/kinematics/*/{App.tsx,controller.ts,draw/*}`、`src/core/three/*`、`src/index.css`、`package.json`、`tsconfig.app.json`、`vite.config.ts`、`scripts/*.test.mjs`，并做关键词全库检索与 Git 只读查询；未执行 build 或生成产物。

## 2. 八方面源码核查

### （一）现有 Canvas 绘图基础

| 项 | 核查结论与代码位置 | 性质 |
|---|---|---|
| 通用 Canvas 组件 / hook | **不存在**。`src/core/components/` 仅 `Breadcrumbs.tsx`、`EntryCard.tsx`、`StatusBadge.tsx`；`src/core/hooks/` 仅 `useDocumentTitle.ts` | [事实] |
| 公共 2D 绘图工具 | `src/core/kinematics2d/canvas.ts`：`prepareCanvas`(:17)、`clearCanvas`(:35)、`drawArrow`(:46)、`drawDashedLine`(:86)、`drawText`(:105)、`SANS`(:14)、`MONO`(:15) | [事实] |
| 初始化 / DPR / 尺寸 | `prepareCanvas`(:17–33) 读 `window.devicePixelRatio`、`canvas.clientWidth/Height`，按需写 `canvas.width/height`，`setTransform(dpr,0,0,dpr,0,0)`，返回 `{ctx,width,height}`（CSS 尺寸） | [事实] |
| 清屏与 WebKit 缺陷 | `clearCanvas`(:35–37) 仅按 CSS 尺寸 `clearRect`；`projectile-motion/App.tsx:49–60` 的 `drawClean` 用 `setTransform(1,0,0,1,0,0)` + 设备像素 `clearRect` + 临时覆写 `ctx.clearRect` 修复 WebKit 高 DPR 残影，**未下沉公共层** | [事实] |
| rAF 机制 | 6 个运动学模型各自在 `App.tsx` 内建单一 rAF 与 `cancelAnimationFrame`：`uniform-acceleration:130`、`vertical-motion:140`、`piecewise-acceleration:179`、`dual-car-chase:188`、`motion-composition:146`、`projectile-motion:172`；无统一调度器 | [事实] |
| 绘图对象结构 | `ScreenPoint`（`kinematics2d/types.ts:12`）；模型自定 Geometry 接口如 `motion-composition/controller.ts:54–115`（`VectorGeometry`/`StageGeometry`/`ComponentGeometry`/`ChartGeometry`）、`projectile-motion/controller.ts:229 stageGeometry`；`draw/*.ts` 纯函数消费几何 | [事实] |
| 状态隔离与资源清理 | 2D Canvas 无 `dispose`、无 `ResizeObserver`；仅 `core/three/stage.ts:115,147` 与 `core/three/resource-tracker.ts:12 ResourceTracker` 提供 Three.js 资源释放，与 2D 无关 | [事实] |
| 复用 / 不复用边界 | 可复用纯几何原语 `drawArrow/drawDashedLine/drawText/SANS/MONO` 与 `prepareCanvas` 范式；**不可直接复用** `clearCanvas`（WebKit 缺陷）、各模型内联的 DPR 副本与 rAF 循环 | [推断] |

### （二）坐标转换与视口系统

- **[事实]** `src/core/kinematics2d/mapping.ts:19 createPlaneMapping(viewport,bounds,insets=0)`：横纵共用唯一 `scale=min(usableW/spanX,usableH/spanY)`(:39)；`origin` 由 `bounds` 与 `insets` 计算(:42–45)；`toScreen` 对物理 y 取负(:53–55)，`toPhysical` 实现双向转换(:56–58)；非法视口或边界抛 `RangeError`(:25–37)。类型 `Mapping2D` 见 `kinematics2d/types.ts:37`。
- **[事实]** 复用情况：`motion-composition/controller.ts:293`、`projectile-motion/controller.ts:233–239` 使用 `createPlaneMapping`；但矢量图 `motion-composition/controller.ts:209–212 screenOfVelocity` 自行实现 y 取负且无 `toPhysical`，`vectorScale`(:215–237) 与 `vectorGeometry`(:240–282) 硬编码 `pad={24,24,44,40}`、`originRatio=(0.42,0.72)`；其余模型 `draw/stage.ts` 各自计算原点与比例。
- **[事实]** 平移与缩放：2D Canvas 全库**无**画布平移/缩放状态；仅 Three `core/three/orbit-control.ts:60 OrbitCameraController` 提供鼠标/触摸视角控制。
- **[事实]** DPR 与尺寸：`prepareCanvas` 区分 CSS 尺寸与设备像素，绘制函数统一接收 CSS 尺寸；无 DPR 变化监听（跨不同 DPR 屏幕时依赖下一帧 `prepareCanvas` 重新计算）。
- **[推断]** 统一物理坐标规范（x 右正、y 上正、唯一 scale、双向转换）已由 `createPlaneMapping` 满足；主要缺口是矢量图场景未纳入统一映射、缺少视口平移/缩放与尺寸变更时原点/比例尺同步策略。

### （三）比例尺与画布适配能力

- **[事实]** 自动比例尺已有局部实现：`motion-composition/controller.ts:215 vectorScale` 按 `maxRight/maxLeft/maxUp/maxDown` 与四边可用空间取 `min*0.92` 并限 `≤14`；`projectile-motion/controller.ts:244 velocityScale` 由 `mapping.scale*0.45` 派生并 clamp `[1.2,6]`，`:253 gravityScale` 独立；`createPlaneMapping` 按 `bounds` 自动适配。
- **[事实]** **固定比例尺、拖动冻结比例尺、拖动结束重评估、矢量越界平滑扩视口：全库均无**（因无 2D 拖动交互）。
- **[事实]** `vectorScale` 未计入标签宽度、箭头头部与辅助线占用空间；`pad` 与 `originRatio` 硬编码。`projectile-motion/controller.ts:215–225 boundsOf` 仅合并轨迹 bounds，不含标签。
- **[推断]** 自动适配目标可基于 `createPlaneMapping` + 多对象 bounds 计算达成；固定比例尺、拖动冻结、零与极端数值保护需新建，且应防止 `vectorScale` 式的参数连续变化引起画面跳动。

### （四）矢量、箭头与辅助线绘制能力

- **[事实]** 可直接复用的纯几何函数：`canvas.ts:46 drawArrow`（任意方向、箭头头部 `head=min(options.head,max(5,len*0.45))`、零长 `len<1e-6` 不绘制、`dashed`、线宽/颜色、`save/restore` 隔离）、`:86 drawDashedLine`、`:105 drawText`。
- **[事实]** 模型内重复箭头实现：`uniform-acceleration/draw/stage.ts:142`、`piecewise-acceleration/draw/stage.ts:145`、`dual-car-chase/draw/stage.ts:163` 各自定义局部 `drawArrow`；`projectile-motion/draw/*` 与 `motion-composition/draw/*` 复用公共函数。
- **[事实]** 辅助几何实现：平行四边形辅助线 `motion-composition/controller.ts:264–272` + `draw/vectorDiagram.ts:77–81`（`globalAlpha=0.8`）；分量投影虚线 `projectile-motion/draw/stage.ts:215–216,244–245`；参考坐标轴 `vectorDiagram.ts:62–75`；角度弧 `projectile-motion/draw/stage.ts:191–197`（`ctx.arc`）。
- **[事实]** **无通用图层/层级管理栈**，仅靠绘制先后顺序与 `globalAlpha` 约定。
- **[建议]** 只抽离与模型数据无关的几何原语，不重写既有 `draw/stage.ts`；现有辅助线/投影/角度弧作为公共原语的实现参考。

### （五）标签布局能力

- **[事实]** `motion-composition/draw/vectorDiagram.ts:13–50 labelVector` 按 `'boat'|'current'|'resultant'` 三种硬编码 placement 偏移定位，零矢量统一在原点下方合并显示(:93–102)；**无碰撞检测、无边缘处理、无优先级**。
- **[事实]** 项目已有碰撞检测算法原型：`dual-car-chase/draw/chartLabels.ts:40 LabelPlacer`（`reserve:51`、`overlapArea:68`、`place:73` 有限候选选重叠最小、全部重叠时取最小者并标 `crowded:true`，不隐藏关键标签），候选锚点生成器 `eventAnchors:151`、`cornerAnchors:175`、`turningAnchors:194`，窄屏文案 `compactEventTag:116` 等；但硬编码 `CHART_PAD`(:8, :74–77)，是图表专用布局器。
- **[事实]** **通用二维矢量标签自动布局器不存在**；无模型指定手动偏移/优先级的公共接口。
- **[建议]** 以 `LabelPlacer` 的「有限候选 + 重叠面积最小 + 确定性回退 + 如实标记拥挤」为算法参考，新建与图表 padding 解耦的 `layoutLabels`，支持默认自动布局、模型覆盖偏移与优先级；禁止无限搜索或静默隐藏重要标签。

### （六）命中检测与触控能力

- **[事实]** 2D Canvas 全库**无**点到线段距离、箭头端点命中、标签矩形命中、视觉尺寸与触控热区区分、命中优先级或命中与拖动生命周期分离的实现。
- **[事实]** 现有触控相关实现仅在三维与 SVG/DOM：`core/three/orbit-control.ts:6` 注释说明规避 iOS Safari 多指 PointerEvent cancel，`:88–101` 设置 `touchAction='none'` 并监听 TouchEvent/wheel，`:249 dispose`；`ticker-timer/measurement/components/MagnifiedView.tsx:155` 使用 `.te-pan-hit` 平移热区（`measurement/measurement.css:207`）；`MeasurementReadOnlyGuard.tsx:16–19` 拦截只读输入事件。
- **[推断]** 触控坐标可由 `canvas.getBoundingClientRect()` 换算为 CSS 像素，与 `prepareCanvas` 返回的 CSS 尺寸一致。
- **[建议]** 命中检测全部在 force2d 新增，纯函数返回命中结果（目标 id、部位、距离），不修改物理数据；命中半径 ≥22 CSS px、重要端点热区尽量 ≥44 CSS px；拖动生命周期由模型层管理。

### （七）公共数学层 `src/core/vector2d/`

- **[事实]** `index.ts` 导出：`Vec2`；七个冻结容差 `F_ZERO_EPS`、`COEF_ZERO_EPS`、`DIR_PARALLEL_EPS`、`NEAR_PARALLEL_WARN`、`ILL_CONDITIONED_WARN`、`CLOSURE_ABS_EPS`、`CLOSURE_REL_EPS`；函数 `add/subtract/scale/dot/cross/magnitude/normalize/angle/rotate/project/solveLinearCombination2D/isClosed`；结果类型 `ProjectionResult`、`LinearCombinationResult`、`ClosedResult` 等。
- **[事实]** `types.ts` 仅 `Vec2`；`tolerance.ts` 集中定义七常量；`vector.ts` 复用 `kinematics2d/vector.ts` 基础算术，新增 `cross/rotate/project/solveLinearCombination2D/isClosed`，通用零判严格 `x===0&&y===0`，平行判无量纲 `|sinΔ|≤DIR_PARALLEL_EPS`，阶段1最后边界核查已修 `isClosed` 的 `Infinity<=Infinity` 误判。
- **[事实]** 尚无模型 import `vector2d`；`vector2d` 不含坐标/屏幕几何、`isClosed` 与求解语义。
- **[建议]** force2d 仅在向量旋转/角度等纯数学处按需调用（也可不调用），**不修改、不复制、不扩充** `vector2d`；首版无需新增数学函数或容差常量。

### （八）项目现有技术约束

- **[事实]** 依赖仅 `react ^19.3.1`、`react-dom`、`react-router-dom ^7.18.8`、`three 0.188.0`；开发依赖 `typescript ~7.1.2`、`vite ^8.4.5`、`oxlint ^1.98.0`、`@vitejs/plugin-react`；无 Canvas/SVG 绘图库，**无需新增依赖**。
- **[事实]** `tsconfig.app.json`：`target es2023`、`lib [ES2023,DOM]`、`verbatimModuleSyntax`、`noUnusedLocals/Parameters`、`erasableSyntaxOnly`、`noEmit`。
- **[事实]** Canvas 与 React 交互范式：各模型 `App.tsx` 用 `useRef<HTMLCanvasElement>`、`viewRef` 保存高频状态、单一 rAF 每帧 `prepareCanvas` + 绘制纯函数 + `setText` 直写 DOM 读数；无公共刷新机制或公共 hooks。
- **[事实]** 测试规范：`node --test scripts/*.test.mjs` + Vite `server.ssrLoadModule` 加载 TS（如 `scripts/vector2d.test.mjs:15–21`、`scripts/motion-composition-ui.test.mjs:22–35`）；假 `makeCtx()` 记录绘图数值并断言全部有限（`motion-composition-ui.test.mjs:53–81`）。全量 32 脚本 565 项，历史基线 2 项失败（`ticker-f2b.test.mjs:321`、`ticker-f2c.test.mjs:320`）。28 项冻结 SHA256 见 `scripts/ticker-f4.test.mjs:51–80`；`src/core/kinematics2d/canvas.ts`、`mapping.ts`、`src/index.css`、`src/core/vector2d/` 均不在冻结清单。
- **[事实]** 仓库脚本中无 Playwright 程序（历史双引擎 E2E 为临时脚本）；若阶段2E 需浏览器验证须另行确认环境方式，不新增依赖。

## 3. 能力清单与差距

**现有能力清单 [事实]**：DPR 画布准备、CSS/设备像素区分、公共箭头/虚线/文字原语、等比例双向 `createPlaneMapping`、模型内自动比例尺、平行四边形/分量辅助线绘制、局部硬编码标签偏移、图表标签碰撞算法原型（`LabelPlacer`）、Three.js 触控与资源释放范式、Vite SSR + `node --test` 测试规范。

**可复用代码清单 [事实]**：
| 复用对象 | 位置 | 方式 |
|---|---|---|
| `drawArrow` / `drawDashedLine` / `drawText` / `SANS` / `MONO` | `core/kinematics2d/canvas.ts:14,15,46,86,105` | 直接导入只读复用 |
| `prepareCanvas` 范式 | `core/kinematics2d/canvas.ts:17`；`projectile-motion/App.tsx:12` | 在 force2d 自有 `surface.ts` 中改进实现（补设备像素清屏），不改原文件 |
| `createPlaneMapping` / `Mapping2D` | `core/kinematics2d/mapping.ts:19`；`types.ts:37` | 作为视口双向映射基础，叠加 pan/fit/fixed |
| `LabelPlacer` 算法思想 | `dual-car-chase/draw/chartLabels.ts:40–112` | 抽离「有限候选+最小重叠+拥挤标记」算法思想，去 `CHART_PAD` 耦合，不 import 模型文件 |
| `ResourceTracker`/`OrbitCameraController` 触控范式 | `core/three/resource-tracker.ts:12`、`orbit-control.ts:88–101` | 仅作设计参考（TouchEvent 兼容、释放幂等），不直接复用 |
| `vector2d` 纯数学 API | `core/vector2d/index.ts` | 按需调用，不复制 |

**必须新增能力清单 [建议]**：设备像素级清屏与 DPR 安全 surface；统一 `Viewport`（fit/fixed、pan、双向转换、尺寸同步）；多对象 bounds 与自动/固定比例尺、拖动冻结；通用矢量/辅助线/坐标轴/投影/角度弧原语；通用标签自动布局（有限候选、碰撞、优先级、手动覆盖、确定性回退）；命中检测（点/线段/矩形、CSS px、热区与优先级）；纯函数 `renderScene` 组合入口；专项测试集。

**当前设计与现有实现的差距 [事实]**：响应任务书八项中，除「基本箭头/虚线/文字、等比例双向映射、图表标签碰撞算法原型」外，固定比例尺、拖动冻结、画布平移缩放、通用矢量标签自动布局、2D 命中检测与 iPad 触控、通用图层管理、Canvas 资源清理与 React 解耦均**不存在**；设计目标不能靠现有基础直接拼装完成，但可在不改动既有模型的前提下新建实现。

## 4. 十个架构问题回答

1. **force2d 是否纯 TS 公共绘图核心而非 React 组件？** [建议] **是**。依据已定原则 6/7 与 `core/kinematics2d` 纯 TS 分层，React 仅负责页面与模型状态；force2d 不 import React。
2. **Canvas 渲染器形态？** [建议] **纯函数组合入口为主**（`renderScene(ctx, surface, viewport, scene, options)`），配合轻量无状态/可重建的 `Viewport` 值对象；不做常驻可变 renderer 类，也不引入 React 组件。这样与现有 `draw/*.ts` 范式一致且可用假 ctx 单测。
3. **坐标/DPR/视口职责划分？** [建议] React 层持有 `canvasRef` 与 rAF；`surface.ts` 负责 CSS 尺寸↔设备像素、DPR 与设备像素清屏；`viewport.ts` 负责物理↔屏幕双向转换与 pan/scale；`renderScene` 只消费 viewport 与 scene，不自行读 DOM。
4. **自动与固定比例尺是否共用同一视口系统？** [建议] **是**。同一 `ViewportSpec = { mode:'fit'|'fixed', fixedScale?, pan, insets }`，fit 按 bounds 重算 scale，fixed 保持 scale 仅改 pan；拖动期间由模型层传入冻结标志，避免比例尺跳动。
5. **标签自动布局是否独立于 Canvas 绘制？** [建议] **是**。布局为纯函数，输入标签尺寸、锚点候选、已占用矩形与优先级，输出最终矩形及 `crowded` 标志；绘制函数只消费结果，便于单测与模型覆盖。
6. **命中检测是否独立于 renderer？** [建议] **是**。`hitTest(scene, viewport, cssPoint, options)` 为纯函数，仅返回命中结果，不写状态、不管拖动生命周期。
7. **如何避免与 kinematics2d 绘图代码重复？** [建议] 直接只读复用 `canvas.ts` 原语与 `mapping.ts`；仅补齐通用视口/适配/标签/命中；**不改** `kinematics2d/`，**不重写**既有模型绘图。
8. **如何保证不依赖 force-composition？** [建议] force2d 类型只描述通用二维几何（`Vec2`、线段、箭头、标签、视口），所有力名、教学文案、颜色语义由模型层注入；禁止 import `src/modules/**`。
9. **如何支撑未来受力分析、圆周运动、电场复用？** [建议] 以「物理坐标矢量数组 + 视口模式 + 样式/标签配置」为唯一输入契约，不绑定 N/m/s 单位或力学语义；同一 `renderScene`/`hitTest` 可被任意二维模型调用。
10. **首版必须 vs 可延后？** [建议] 必须：surface/DPR/设备像素清屏、fit/fixed 视口与双向映射、箭头/辅助线/坐标轴/投影/角度弧原语、有限候选标签布局、纯几何命中检测与确定性回退；可延后：多指 pinch 缩放、复杂图层优先级栈、视觉动效、SVG/Three 引擎、统一 rAF 调度器。

## 5. 设计建议

### A. 推荐目录结构与 B. 文件职责

```text
src/core/force2d/                 【新增，纯 TS；不依赖 React/DOM 事件】
  types.ts        通用几何类型：ViewportSpec / SurfaceFrame / VectorSegment /
                  AuxSegment / LabelSpec / LabelPlacement / HitTarget / HitResult / Scene2D
  surface.ts      prepareSurface(canvas): SurfaceFrame | null；设备像素 hardClear；CSS 尺寸更新
  viewport.ts     createViewport(spec, bounds, surface)、toScreen/toPhysical、fitScale/fixedScale、pan
  primitives.ts   drawVector / drawAuxLine / drawAxes / drawProjection / drawAngleArc
                  （内部复用 core/kinematics2d/canvas.ts）
  labels.ts       layoutLabels(items, viewport, options)：有限候选、矩形碰撞、优先级、手动偏移、确定性回退
  hitTest.ts      hitTest(scene, viewport, cssPoint, options)：点/线段/矩形距离与优先级，纯函数
  render.ts       renderScene(ctx, surface, viewport, scene, options)：分层组合绘制
  index.ts        仅导出上述已实现 API
```

### C. 建议公共类型与 API（草案，[建议]）

```ts
export type ViewportMode = 'fit' | 'fixed'
export interface ViewportSpec {
  mode: ViewportMode
  fixedScale?: number       // mode='fixed' 时必填，px / 物理单位
  pan?: { x: number; y: number }  // 屏幕 CSS px 平移量
  insets?: { left: number; right: number; top: number; bottom: number }
  minScale?: number
  maxScale?: number
}
export interface SurfaceFrame {
  ctx: CanvasRenderingContext2D
  width: number             // CSS px
  height: number            // CSS px
  dpr: number
}
export interface VectorSegment {
  id: string
  from: Vec2                // 物理坐标，复用 core/vector2d 的 Vec2
  to: Vec2
  color: string
  lineWidth?: number
  head?: number
  dashed?: boolean
  label?: LabelSpec
  hitRadius?: number        // CSS px，默认 22
}
export interface LabelSpec {
  text: string
  color?: string
  priority?: number
  offset?: { dx: number; dy: number }  // 模型层手动覆盖
}
export interface HitResult {
  id: string
  part: 'endpoint' | 'segment' | 'label' | 'handle'
  distance: number          // CSS px
}
export function prepareSurface(canvas: HTMLCanvasElement | null): SurfaceFrame | null
export function hardClear(frame: SurfaceFrame): void
export function createViewport(spec: ViewportSpec, contentBounds: PlaneBounds, frame: SurfaceFrame): Viewport
export function layoutLabels(specs: readonly LabelSpec[], anchors: readonly { x: number; y: number }[], frame: SurfaceFrame): LabelPlacement[]
export function hitTest(scene: Scene2D, viewport: Viewport, cssPoint: { x: number; y: number }, options?: HitOptions): HitResult | null
export function renderScene(ctx: CanvasRenderingContext2D, frame: SurfaceFrame, viewport: Viewport, scene: Scene2D, options?: RenderOptions): void
```

- **[建议]** `Viewport` 暴露 `scale`、`origin`、`toScreen`、`toPhysical` 与 `mapping`（可复用 `Mapping2D`）；`renderScene` 与 `hitTest` 均不接收 React state、不调用 `setState`。

### D–F. 复用 / 新开发 / 排除清单

- **[事实]** 复用：见 §3 可复用表（6 项）。
- **[建议]** 新开发：surface 设备像素清屏、viewport fit/fixed/pan、多对象 bounds 适配、通用原语（坐标轴/投影/角度弧/辅助线）、标签自动布局、命中检测、renderScene 分层入口、专项测试。
- **[建议]** 不纳入 force2d：React 组件与 hooks、rAF 调度与仿真时钟、播放条/时间演化、力的 line/ray 语义、分解/平衡求解器、教学文案/任务提示/预设、具体配色业务（`FORCE_PALETTE` 归模型层，颜色由 options 注入）、SVG/Three 引擎、新 npm 依赖、对 `kinematics2d`/`index.css` 的修改。

### G. 依赖关系

```text
React 模型 App（useRef<canvas>、单一 rAF、指针事件、React 状态）
   ├─ PhysicsInput → buildPlan(input)（模型层）
   ├─ DisplayOptions + plan → 组装 Scene2D / ViewportSpec（模型层 controller）
   ├─ force2d: prepareSurface / createViewport / renderScene（只读消费，无回调状态）
   ├─ force2d: hitTest → 命中结果 → 模型层自行管理拖动生命周期
   └─ DOM: 参数控件、读数、公式、教学说明（不进 Canvas）

force2d ──只读导入──> core/kinematics2d/{canvas,mapping,types}
force2d ──按需导入──> core/vector2d（Vec2 等纯数学）
force2d ──禁止依赖──> React、src/modules/**、force-composition、Three.js
```

### H. 阶段 2B–2E 实施顺序与 I. 专项测试、验收标准

| 子阶段 | 内容 | 专项测试与验收 |
|---|---|---|
| **2B** | `types.ts`、`surface.ts`、`viewport.ts` | `prepareSurface` 对 null/零尺寸返回 null；DPR 与设备像素尺寸正确；`hardClear` 设备像素清空；`createViewport` 在 fit/fixed 下 `toScreen(toPhysical(p))≈p`；y 轴取负正确；零 bounds/极端值不产 NaN/Infinity；28 项冻结 SHA256 不变 |
| **2C** | `primitives.ts`、`labels.ts` | 假 ctx（`makeCtx` 范式）断言全绘图坐标有限；零矢量不画箭头；任意方向箭头头部几何；坐标轴/投影/角度弧；标签候选有限次、无重叠优先、全重叠取最小并标 `crowded`、手动偏移与优先级生效、边缘不溢出 |
| **2D** | `hitTest.ts`、`render.ts`、`index.ts` | 点到线段/端点/标签矩形距离正确；CSS px 坐标；命中半径 ≥22 px、重要热区 ≥44 px；重叠按优先级返回单一结果；`hitTest` 不改 scene；`renderScene` 分层顺序与开关生效；仅导出已实现 API |
| **2E** | 全量回归、浏览器/iPad 触控验收 | 32 既有脚本（含历史 2 项基线失败须如实区分）+ 新增 force2d 脚本全绿；`tsc -b`/`oxlint`/`build`；WebKit 高 DPR 无残影；真实 iPad 端点拖拽、标签避让、横竖屏；既有 6 个运动学模型零行为变化 |

### J. 风险与隔离措施 [建议]

1. **WebKit 高 DPR 残影**：`surface.ts` 内置设备像素清屏，不修改 `kinematics2d/canvas.ts`。
2. **既有模型回归**：阶段 2B–2E 纯新增 `src/core/force2d/` 与测试脚本，不改 `src/modules/kinematics/*`、注册、教材数据、路由、`src/index.css`；每子阶段跑 28 项冻结哈希闸门。
3. **比例尺跳动**：fit 模式按多对象 bounds 计算并支持拖动冻结，避免逐帧随参数抖动；极端数值做有限性保护。
4. **标签拥挤与遮挡**：有限候选 + 确定性回退 + 拥挤标记，不隐藏重要标签；模型可覆盖偏移与优先级。
5. **命中与视觉错位**：统一以 CSS px 为命中坐标，通过 `viewport.toScreen` 对齐；视觉手柄与触控热区分离。
6. **设计基线文档缺失**：阶段 2B 开工前需确认是否补齐《force2d 详细设计方案 V1.1》或以本核查报告 A–C 作为实施契约。

## 6. 阶段2A完成结论

**[事实]** 阶段 2A 只读核查完成。项目具备可用但未下沉的 Canvas 基础原语、统一的等比例双向 `createPlaneMapping` 与图表标签碰撞算法原型；**尚不具备**通用 surface 清屏、fit/fixed 视口与拖动冻结、通用矢量标签自动布局、2D 命中检测与 iPad 触控支持。上述缺口均可通过纯新增 `src/core/force2d/` 解决，无需修改 `kinematics2d/`、现有模型或引入新依赖。

**[事实]** 边界核对：未新建/修改/删除/移动任何项目源码、配置、注册、教材数据、路由、测试或 `vector2d`；未创建 `force2d` 目录；未执行 Git commit/push/tag、Release 或部署；HEAD 仍为 `c4ff46d`、`v4.0.0`→`52e54ac`；仅新增本报告文件。

**阶段 2A 立即停止**，不进入阶段 2B，等待审阅与明确批准。
