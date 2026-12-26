# 技术架构（TECHNICAL_ARCHITECTURE）

> 本文依据 `src/` 实际源代码撰写，所有文件路径、函数名、行为均可在代码中核对。
> 核对版本：`3.0.0`（平台层） + `v2.0.0`（匀变速直线运动模块）。

## 1. 技术栈

| 层 | 选型 | 版本（package.json） | 用途 |
|---|---|---|---|
| UI 框架 | React | ^19.3.1 | 平台页面、模块 UI、参数面板、按钮等低频 UI |
| 路由 | React Router | ^7.18.8 | 平台两级路由、面包屑与浏览器历史 |
| 语言 | TypeScript | ~7.1.2 | 注册元数据、物理量、仿真状态、绘制参数的类型约束 |
| 构建 | Vite | ^8.4.5 | 开发服务器、生产构建、模块懒加载分包 |
| 渲染 | Canvas 2D | 浏览器原生 | 小车动画、标尺、三张图像 |
| 动画 | requestAnimationFrame | 浏览器原生 | 模块内唯一动画循环 |
| 包管理 | pnpm | 12.16.1（lockfile 锁定） | 依赖安装，保留 `pnpm-lock.yaml` |
| Lint | oxlint | ^1.98.0 | 静态检查 |
| 注册校验测试 | Node 内置 `node --test` | — | 三层注册校验与接入示例测试（零新增依赖） |

无第三方图表库、无动画库、无状态管理库、无后端与数据库。平台不包含学生账号、学习进度、题库、在线测评与教学管理。

## 2. 目录结构

```
kinematics-lab/
├── index.html                  页面入口（lang=zh-CN，标题「中学科学互动实验室 · Interactive Science Lab」）
├── package.json                依赖与脚本（dev / check:registry / test:registry / build / lint / preview）
├── pnpm-lock.yaml              依赖版本锁定，保证可复现安装
├── vite.config.ts              Vite 配置（react 插件、host 0.0.0.0、allowedHosts）
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── .oxlintrc.json / .gitignore
├── public/
│   ├── favicon.svg             页面图标（index.html 引用）
│   └── icons.svg               当前未被引用（模板遗留，见 DEVELOPMENT_STATUS.md）
├── scripts/
│   ├── check-registry.mjs      构建前注册引用完整性校验
│   └── registry.test.mjs       注册中心与接入示例自动化测试
├── src/
│   ├── main.tsx                React 挂载入口（挂载 PlatformApp）
│   ├── index.css               模块共享的全局 CSS 变量与基础样式
│   ├── registry/               【三层注册中心】
│   │   ├── types.ts            DisciplineMeta / CategoryMeta / ModuleMeta / RegistryStatus 等类型
│   │   ├── disciplines.ts      学科注册（physics available；其余四科 planned）
│   │   ├── categories.ts       分类注册（通过 disciplineId 归属学科）
│   │   ├── modules.ts          模块注册（通过 categoryId 归属分类，含懒加载 loader）
│   │   ├── validate.ts         引用完整性、唯一性、命名空间、路径归属与状态校验
│   │   └── index.ts            组合查询 API + 启动期 assertRegistryValid
│   ├── app/                    【平台外壳】
│   │   ├── PlatformApp.tsx     BrowserRouter + Routes
│   │   ├── PlatformLayout.tsx  品牌头 / 面包屑条 / 主区域 / 页脚
│   │   └── platform.css        平台样式（统一 pl- 前缀）
│   ├── pages/                  【注册驱动页面】
│   │   ├── HomePage.tsx        学科列表
│   │   ├── TopLevelPage.tsx    /:id 分派学科页或分类页
│   │   ├── DisciplinePage.tsx  分类列表
│   │   ├── CategoryPage.tsx    模块列表
│   │   ├── ModulePage.tsx      模块宿主（按 loader 懒加载）
│   │   ├── ComingSoonPage.tsx  未开放说明页
│   │   └── NotFoundPage.tsx    404
│   ├── core/                   【平台共享 UI 与工具】
│   │   ├── labels.ts           平台中英文名称
│   │   ├── hooks/useDocumentTitle.ts
│   │   └── components/         StatusBadge / EntryCard / Breadcrumbs
│   ├── modules/
│   │   └── kinematics/uniform-acceleration/   【V2.0 匀变速直线运动模块】
│   │       ├── App.tsx         页面骨架 + 唯一 rAF 循环 + 参数应用
│   │       ├── App.css         模块布局、控件、响应式（裸 h1 已收敛为 .app h1）
│   │       ├── physics.ts      【唯一物理源】公式、采样序列、刻度工具
│   │       ├── simulation.ts   【唯一时钟】仿真时间推进、跳转、单步
│   │       ├── view.ts         标尺显示范围、物理坐标→屏幕坐标映射
│   │       ├── draw/stage.ts   轨道 Canvas：标尺、路面、小车、位移箭头、速度箭头
│   │       ├── draw/charts.ts  s-t / v-t / a-t 三图绘制（同一函数、同一数据）
│   │       └── components/     ParamControl.tsx / PresetBar.tsx
│   └── assets/                 hero.png / react.svg / vite.svg（模板遗留，当前未被引用）
└── docs/                       本文档所在目录（含 REGISTRY_GUIDE.md）
```

## 3. 三层注册架构（平台核心）

### 3.1 层级与引用关系

```
Discipline（学科）  ← Category（分类，disciplineId）
                          ← Module（模块，categoryId）
```

- 学科注册中心 `disciplines.ts`：管理 `physics`（available）与 `chemistry` / `biology` / `geography` / `astronomy`（planned）。
- 分类注册中心 `categories.ts`：物理下七个分类（运动学 available，其余六个 planned），每个分类通过 `disciplineId` 指向已注册学科。
- 模块注册中心 `modules.ts`：当前仅 `uniform-acceleration`（available，v2.0.0），通过 `categoryId` 指向 `kinematics`。

查询 API 全部集中在 `src/registry/index.ts`：`getDisciplines`、`getDiscipline`、`getCategories`、`getCategory`、`getModules`、`getModule`、`getModulePath`、`getDisciplineOfCategory`、`getDisciplineOfModule`、`resolveTopLevel`。页面组件不得绕过该 API 直接硬编码学科、分类或模块。

### 3.2 启动期与构建期校验

`validate.ts` 的 `validateRegistry(REGISTRY)` 在 `src/registry/index.ts` 模块加载时立即执行；`scripts/check-registry.mjs` 在 `pnpm build` 前置再次执行，任一错误直接阻断：

- id 格式（小写字母、数字、连字符）、各层 id 唯一、模块路径唯一；
- **学科 id 与分类 id 共享顶层命名空间，必须互斥**，保证 `/:id` 解析无歧义；
- 分类的 `disciplineId`、模块的 `categoryId` 不得悬空；
- 显式 `path` 必须等于 `/{categoryId}/{id}`，防止归属与路径不一致；
- `available` 模块必须有 `loader`，`planned` 模块不得有 `loader`；
- `available` 分类至少有一个 `available` / `testing` 模块，`available` 学科至少有一个分类；
- 未开放学科（`planned`）下不得把分类或模块标为可用，拦截跨学科错误归属。

自动化覆盖见 `scripts/registry.test.mjs`（30 项，含「新增学科接入示例」）。

### 3.3 样式隔离

- 平台样式 `src/app/platform.css` 所有类名统一 `pl-` 前缀；
- 模块样式不得使用与平台冲突的全局类名或裸元素选择器；V3 阶段已将模块 `App.css` 两处裸 `h1` 收敛为 `.app h1`（含 820px 媒体查询内规则），模块页视觉与 DOM 零变化。

## 4. 路由与页面（平台层）

采用**两级模块路径**，URL 不含学科前缀，学科归属由注册层级反查供面包屑与导航使用：

| 路径 | 组件 | 行为 |
|---|---|---|
| `/` | `HomePage` | 展示全部学科及状态（`physics` 已开放，其余「即将开放」） |
| `/:first` | `TopLevelPage` | 调用 `resolveTopLevel(id)` 无歧义分派 `DisciplinePage` 或 `CategoryPage`；未命中进入 404 |
| `/physics` | `DisciplinePage` | 展示物理七大分类及状态 |
| `/kinematics` | `CategoryPage` | 展示运动学分类下的模块 |
| `/kinematics/uniform-acceleration` | `ModulePage` → `ModuleHost` | 按 `loader` 懒加载模块组件，独立分包 |
| `/chemistry` 等 planned 学科 | `ComingSoonPage` | 统一未开放说明页，不出现空白或错误 |
| `*` | `NotFoundPage` | 404 页面 |

`PlatformLayout` 根据路径段数量切换外观：主页显示平台品牌头与页脚；其余页面显示紧凑面包屑条，把版面主导权留给模块自身。`Breadcrumbs` 由 `getDisciplineOfCategory` / `getDisciplineOfModule` / `resolveTopLevel` 生成，标签为「平台 / 学科 / 分类 / 模块」。

部署侧必须提供 SPA History API fallback（所有非静态资源路径返回 `index.html`），详见 `docs/DEPLOYMENT_GUIDE.md`。

## 5. 模块接入原则

新增学科、分类或模块时，**只追加对应注册数据与模块代码**，不修改其他学科的注册数据、模块代码或平台页面主体；路径由 `getModulePath()` 推导。完整字段、接入步骤与示例见 [docs/REGISTRY_GUIDE.md](./REGISTRY_GUIDE.md)。

---

以下内容描述**匀变速直线运动模块**的实现（路径均相对于 `src/modules/kinematics/uniform-acceleration/`），其计算与动画机制自 v2.0.0 冻结，V3 迁移未改动。

## 6. 核心设计原则：一份数据，多处呈现

> **物理计算只允许出现在模块内的 `physics.ts`。动画、实时读数、标尺、三张图像全部从同一份仿真状态读取，不允许各自计算。**

| 共享对象 | 定义位置 | 消费者 |
|---|---|---|
| `MotionParams { v0, a, duration }` | `physics.ts` | 参数面板、时钟、绘制层 |
| `MotionState { t, s, v, a, path }` | `physics.ts` 的 `stateAt()` | 轨道绘制、三图追踪点、实时读数 |
| `MotionSeries { t[], s[], v[], a[] }` | `physics.ts` 的 `sampleSeries()` | 三张图像的曲线 |
| `sim.t`（仿真时间） | `simulation.ts` 的 `Sim` | 上述全部 |

`draw/stage.ts` 与 `draw/charts.ts` **不包含任何物理公式**，只接收 `state` 与 `series` 并绘制。

## 7. 数据流

```
  用户操作
  ├─ 拖动滑块 / 输入框确认 / 点击预设 / 重置
  │        ↓
  │   applyParams(next)                    ← App.tsx
  │     · sim.params = next                （ref）
  │     · sim.t = 0，setPlaying(false)     （回到起点，见 §10）
  │     · seriesRef = sampleSeries(next)   （三图曲线数据重算）
  │     · targetRef  = targetRange(next)   （标尺目标范围重算）
  │     · setParams(next)                  （React state，仅驱动低频 UI）
  │
  ├─ 播放 / 暂停 / 单步 / 跳转 / 倍速
  │        ↓
  │   setPlaying / stepBy / seek / sim.speed  ← simulation.ts
  │
  └──────────────┬──────────────────────────────────────────
                 ↓
        唯一 rAF 循环（App.tsx，useEffect 依赖为 []）
                 ↓
        advance(simRef.current, now)   →  sim.t 推进或冻结
                 ↓
        state = stateAt(sim.params, sim.t)      ← 同一时刻的全部物理量
                 ↓
        ┌────────┴─────────────┬──────────────────────┬─────────────────────┐
        ↓                      ↓                      ↓                     ↓
   标尺范围维护            轨道 Canvas            三张图像 Canvas          实时读数 DOM
   approachRange()      drawStage(ctx,w,h,      drawMotionChart(...,      setText(ref, ...)
   expandToContain()    state, range)          series, state, 's'|'v'|'a')  t / v / s / 路程
        ↓                      ↓                      ↓                     ↓
   小车位置、标尺刻度、      s-t、v-t、a-t 曲线、      仿真时间、当前速度、
   位移箭头、速度箭头        指示线、追踪点           当前位移、累计路程
```

## 8. 动画机制（requestAnimationFrame）

### 8.1 唯一循环

`App.tsx` 中只有一个 `useEffect`，依赖数组为空，组件挂载时启动一次、卸载时 `cancelAnimationFrame`：

```ts
useEffect(() => {
  let raf = 0
  const frame = (now: number) => {
    if (advance(simRef.current, now)) { setPlayingState(false); setFinished(true) }
    renderFrame()                  // 绘制轨道 + 三图 + 写读数
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}, [])
```

播放/暂停按钮只修改 `sim.playing`（ref），不创建新的 rAF。快速连点 15 次仍只有一个循环（实测推进速率恒为 1.00×）。

### 8.2 仿真时间与动画时间分离

`simulation.ts` 的 `advance()`：

```ts
if (!sim.playing) { sim.lastTs = null; return false }        // 暂停：冻结，不累加
if (sim.lastTs !== null) {
  const dt = Math.min((now - sim.lastTs) / 1000, 0.1) * sim.speed
  sim.t = Math.min(sim.params.duration, sim.t + dt)
  if (sim.t >= sim.params.duration) { sim.playing = false; sim.lastTs = null; return true }
}
sim.lastTs = now
```

| 行为 | 机制 |
|---|---|
| 暂停冻结 | `playing=false` 时 `lastTs` 置空，仿真时间不再增长 |
| 继续 | 从冻结的 `sim.t` 继续累加；恢复播放后第一帧只记录 `lastTs`，不产生跳变 |
| 切标签页保护 | 单帧最大步长 0.1 s，避免回来时瞬间跳到终点 |
| 倍速 | `dt × speed`（0.5× / 1× / 2×），仍走同一时钟 |
| 到达终点 | `advance` 返回 `true`，UI 状态切到「已到达终点」，按钮变为「重新播放」 |

### 8.3 高频状态用 useRef，不触发 React 重渲染

| 数据 | 存储 | 原因 |
|---|---|---|
| `Sim`（参数、仿真时间、播放标志、倍速、`lastTs`） | `useRef` | 每帧变化，放 state 会导致整树重渲染 |
| `ViewRange` 当前范围 / 目标范围 | `useRef` | 每帧平滑逼近 |
| `MotionSeries` 采样序列 | `useRef` | 参数变更时重算一次，绘制时只读 |
| 实时读数文本（t / v / s / 路程） | `useRef` 指向 DOM，`setText` 直接写 `textContent` | 每帧更新，绕开 React 渲染 |
| 时间滑块位置 | `useRef` + 直接写 `input.value` | 同上 |
| `params` / `playing` / `finished` / `speed` / `presetId` / `notice` / `jumpText` / `jumpError` | `useState` | 低频，仅驱动按钮文案、徽标、提示等 UI |

### 8.4 Canvas 与 DPR

`prepareCanvas()` 每帧执行：读取 `clientWidth/clientHeight`（CSS 像素）与 `devicePixelRatio`；若 `canvas.width/height ≠ round(css × dpr)` 则重设像素尺寸；`ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`。所有绘制代码使用 CSS 像素坐标，窗口缩放或横竖屏切换后画布自动适配。

## 9. 物理计算模块（`physics.ts`）

详见 `docs/PHYSICS_MODELS.md`。对外接口：

| 函数 | 作用 |
|---|---|
| `velocity(p, t)` | v(t) = v₀ + a·t |
| `displacement(p, t)` | s(t) = v₀·t + ½·a·t² |
| `acceleration(p)` | a(t) = a |
| `turningTime(p)` | 速度为零的时刻（折返点），仅当落在 (0, duration) 内 |
| `pathLength(p, t)` | 累计路程，始终 ≥ 0，折返时分段累加 |
| `stateAt(p, t)` | 同一时刻的 `{ t, s, v, a, path }`，t 夹取到 [0, duration] |
| `sampleSeries(p, n=240)` | 三图共用采样序列（n+1 个点） |
| `motionRange(p)` | 实验时长内位移的取值范围（含 0 与折返点） |
| `niceStep` / `chooseTickStep` / `makeTicks` / `formatTick` | 1/2/5×10ⁿ 刻度工具 |

常量：`LIMITS`（v₀ ∈ [−20, 30] m/s，a ∈ [−10, 10] m/s²，T ∈ [1, 20] s）、`DEFAULT_PARAMS = { v0: 2, a: 1, duration: 5 }`。

## 10. 坐标映射与标尺（`view.ts`）

统一映射公式：`screenX = originX + physicalX × scale`。

`createMapping(viewWidth, range)` 迭代两次求解（小车宽度依赖 scale，scale 又依赖可用宽度）：

| 量 | 计算 |
|---|---|
| `scale`（px/m） | `max(viewWidth − carW − 2×VIEW_MARGIN_PX, 40) / span` |
| `carW`（小车屏幕宽） | `clamp(CAR_LENGTH_M × scale, CAR_MIN_PX=56, CAR_MAX_PX=160)` |
| `originX`（零点屏幕位置） | `VIEW_MARGIN_PX + carW/2 + (0 − range.min) × scale` |
| `toScreen(x)` | `clamp(originX + x × scale, minX, maxX)`，保证小车不出画布 |

标尺范围三层机制：

| 阶段 | 函数 | 触发时机 | 作用 |
|---|---|---|---|
| 目标范围 | `targetRange(params)` | 参数应用时计算一次 | 覆盖 [0, s(T)] 与折返点，跨度下限 `MIN_SPAN_M=5`，两侧留 8% 余量 |
| 平滑逼近 | `approachRange(cur, target, k=0.2)` | 每帧 | 参数变化时标尺平滑过渡，不瞬间跳变；到达目标后完全静止 |
| 越界扩展 | `expandToContain(cur, pos, halfWidthM, k=0.25)` | 每帧 | 小车即将越界时平滑扩展（当前参数下属于保险路径） |

刻度间隔：`chooseTickStep(span, usablePx, targetPx=90)` → `niceStep()` 取 1/2/5×10ⁿ。小车物理长度 `CAR_LENGTH_M = 2.4 m`，位移箭头长度 = 真实位移 × scale；速度箭头长度 = |v| × scale × 0.5 s（上限 150 px）。

## 11. 参数应用策略（重要，勿随意更改）

`applyParams(next, source)`：更新 `sim.params` → **`sim.t = 0` 并暂停** → 重算采样序列与标尺目标范围 → 更新 React state 并提示「参数已更新，实验回到起点（t = 0），点击播放开始」。参数改变后若保持当前仿真时间，小车会瞬间跳位，破坏连续性。

`ParamControl` 采用暂存值（draft）与已应用值（applied）分离：输入过程不改 `onApply`；失焦、Enter 或点击「应用」时校验并提交；`pending` 不报错不提交，`invalid` 给出提示并恢复为已应用值；外部（预设 / 重置）改变 `applied` 时经 `appliedRef` 比对同步输入框。

## 12. 模块内部组件职责

| 组件 / 文件 | 职责 | 不负责 |
|---|---|---|
| `App.tsx` | 页面骨架、唯一 rAF 循环、参数应用、控制按钮、时间滑块与跳转、读数 DOM 引用 | 不含物理公式、不含坐标换算 |
| `physics.ts` | 全部物理公式、采样、刻度工具 | 不涉及屏幕坐标、不涉及 UI |
| `simulation.ts` | 仿真时钟推进 / 冻结 / 跳转 / 单步 / 倍速 | 不含物理公式 |
| `view.ts` | 标尺范围维护、物理→屏幕映射、小车尺寸、箭头长度 | 不含物理公式 |
| `draw/stage.ts` | 轨道 Canvas 绘制 | 不含物理公式、不含状态管理 |
| `draw/charts.ts` | 三图绘制（同一函数按 `kind` 区分） | 同上 |
| `components/ParamControl.tsx` | 单个参数的滑块 + 输入框 + 校验 | 不直接改仿真状态，只回调 `onApply` |
| `components/PresetBar.tsx` | 预设列表（`PRESETS` 常量 + 按钮） | 同上 |

## 13. 三图联动实现

`drawMotionChart(ctx, width, height, series, state, kind)` 是三张图共用的唯一绘制函数：

| 元素 | 实现 |
|---|---|
| 曲线 | 遍历 `series.t[i]` 与 `pickSeries(series, kind)[i]`，三者来自同一次 `sampleSeries()` |
| 纵轴范围 | `min(0, ...values)` ~ `max(0, ...values)`，**始终包含零轴**，负速度、负位移正确显示 |
| 零轴 | `val === 0` 的网格线加粗加深 |
| 当前时刻指示线 | `toX(state.t)` 虚线，三图使用同一个 `state.t` |
| 追踪点 | `(toX(state.t), toY(当前值))`，当前值取自同一个 `state` |
| 数值标签 | 追踪点旁的深色标签，显示当前值与单位 |
| v-t 有向面积 | 填充 0 ~ `state.t` 之间曲线与零轴围成的区域 |

暂停 / 继续 / 重置时三图同步，因为三者只依赖 `state.t` 与 `series`，而这两者由统一时钟驱动。
