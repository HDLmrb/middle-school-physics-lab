# 技术架构（TECHNICAL_ARCHITECTURE）

> 本文依据 `src/` 实际源代码撰写，所有文件路径、函数名、行为均可在代码中核对。
> 撰写时核对版本：`v2.0.0`。

## 1. 技术栈

| 层 | 选型 | 版本（package.json） | 用途 |
|---|---|---|---|
| UI 框架 | React | ^19.3.1 | 页面结构、参数面板、按钮等低频 UI |
| 语言 | TypeScript | ~7.1.2 | 物理量、仿真状态、绘制参数的类型约束 |
| 构建 | Vite | ^8.4.5 | 开发服务器、生产构建 |
| 渲染 | Canvas 2D | 浏览器原生 | 小车动画、标尺、三张图像 |
| 动画 | requestAnimationFrame | 浏览器原生 | 唯一动画循环 |
| 包管理 | pnpm | 12.16.1（lockfile 锁定） | 依赖安装，保留 `pnpm-lock.yaml` |
| Lint | oxlint | ^1.98.0 | 静态检查 |

无第三方图表库、无动画库、无状态管理库。三张图像与小车全部由自研 Canvas 绘制代码完成。

## 2. 目录结构

```
kinematics-lab/
├── index.html                  页面入口（lang=zh-CN，标题「匀变速直线运动 · 物理交互实验」）
├── package.json                依赖与脚本（dev / build / lint / preview）
├── pnpm-lock.yaml              依赖版本锁定，保证可复现安装
├── vite.config.ts              Vite 配置（react 插件、host 0.0.0.0、allowedHosts）
├── tsconfig.json               TS 项目引用
├── tsconfig.app.json           浏览器端 TS 配置
├── tsconfig.node.json          Vite 配置文件的 TS 配置
├── .oxlintrc.json              Lint 规则
├── .gitignore
├── public/
│   ├── favicon.svg             页面图标（index.html 引用）
│   └── icons.svg               当前未被引用（模板遗留，见 DEVELOPMENT_STATUS.md）
├── src/
│   ├── main.tsx                React 挂载入口（10 行）
│   ├── App.tsx                 页面骨架 + 唯一 rAF 循环 + 参数应用（444 行）
│   ├── App.css                 布局、控件、响应式（586 行）
│   ├── index.css               全局 CSS 变量与基础样式（33 行）
│   ├── physics.ts              【唯一物理源】公式、采样序列、刻度工具（153 行）
│   ├── simulation.ts           【唯一时钟】仿真时间推进、跳转、单步（63 行）
│   ├── view.ts                 标尺显示范围、物理坐标→屏幕坐标映射（98 行）
│   ├── draw/
│   │   ├── stage.ts            轨道 Canvas：标尺、路面、小车、位移箭头、速度箭头（317 行）
│   │   └── charts.ts           s-t / v-t / a-t 三图绘制（同一函数、同一数据）（209 行）
│   ├── components/
│   │   ├── ParamControl.tsx    滑块 + 数值输入框，暂存值与已应用值分离（172 行）
│   │   └── PresetBar.tsx       5 个典型实验预设（66 行）
│   └── assets/                 hero.png / react.svg / vite.svg（模板遗留，当前未被引用）
└── docs/                       本文档所在目录
```

## 3. 核心设计原则：一份数据，多处呈现

本项目最重要的架构约束是：

> **物理计算只允许出现在 `src/physics.ts`。动画、实时读数、标尺、三张图像全部从同一份仿真状态读取，不允许各自计算。**

实现方式：

| 共享对象 | 定义位置 | 消费者 |
|---|---|---|
| `MotionParams { v0, a, duration }` | `physics.ts` | 参数面板、时钟、绘制层 |
| `MotionState { t, s, v, a, path }` | `physics.ts` 的 `stateAt()` | 轨道绘制、三图追踪点、实时读数 |
| `MotionSeries { t[], s[], v[], a[] }` | `physics.ts` 的 `sampleSeries()` | 三张图像的曲线 |
| `sim.t`（仿真时间） | `simulation.ts` 的 `Sim` | 上述全部 |

`draw/stage.ts` 与 `draw/charts.ts` **不包含任何物理公式**，只接收 `state` 与 `series` 并绘制。

## 4. 数据流

```
  用户操作
  ├─ 拖动滑块 / 输入框确认 / 点击预设 / 重置
  │        ↓
  │   applyParams(next)                    ← App.tsx
  │     · sim.params = next                （ref）
  │     · sim.t = 0，setPlaying(false)     （回到起点，见 §8）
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

## 5. 动画机制（requestAnimationFrame）

### 5.1 唯一循环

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

**为什么不会出现多个动画循环**：播放/暂停按钮只修改 `sim.playing`（ref），不创建新的 rAF。即使快速连点 15 次，循环始终只有一个（实测仿真推进速率恒为 1.00×）。

### 5.2 仿真时间与动画时间分离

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

### 5.3 高频状态用 useRef，不触发 React 重渲染

| 数据 | 存储 | 原因 |
|---|---|---|
| `Sim`（参数、仿真时间、播放标志、倍速、`lastTs`） | `useRef` | 每帧变化，放 state 会导致整树重渲染 |
| `ViewRange` 当前范围 / 目标范围 | `useRef` | 每帧平滑逼近 |
| `MotionSeries` 采样序列 | `useRef` | 参数变更时重算一次，绘制时只读 |
| 实时读数文本（t / v / s / 路程） | `useRef` 指向 DOM，`setText` 直接写 `textContent` | 每帧更新，绕开 React 渲染 |
| 时间滑块位置 | `useRef` + 直接写 `input.value` | 同上 |
| `params` / `playing` / `finished` / `speed` / `presetId` / `notice` / `jumpText` / `jumpError` | `useState` | 低频，仅驱动按钮文案、徽标、提示等 UI |

### 5.4 Canvas 与 DPR

`prepareCanvas()` 每帧执行：

1. 读取 `clientWidth/clientHeight`（CSS 像素）与 `devicePixelRatio`；
2. 若 `canvas.width/height ≠ round(css × dpr)` 则重设像素尺寸；
3. `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`。

因此**所有绘制代码使用 CSS 像素坐标**，窗口缩放或横竖屏切换后画布自动重新适配，不会拉伸变形。

## 6. 物理计算模块（`src/physics.ts`）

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

## 7. 坐标映射与标尺（`src/view.ts`）

统一映射公式：

```
screenX = originX + physicalX × scale
```

`createMapping(viewWidth, range)` 迭代两次求解（小车宽度依赖 scale，scale 又依赖可用宽度）：

| 量 | 计算 |
|---|---|
| `scale`（px/m） | `max(viewWidth − carW − 2×VIEW_MARGIN_PX, 40) / span` |
| `carW`（小车屏幕宽） | `clamp(CAR_LENGTH_M × scale, CAR_MIN_PX=56, CAR_MAX_PX=160)` |
| `originX`（零点屏幕位置） | `VIEW_MARGIN_PX + carW/2 + (0 − range.min) × scale` |
| `toScreen(x)` | `clamp(originX + x × scale, minX, maxX)`，保证小车不出画布 |

标尺范围的三层机制：

| 阶段 | 函数 | 触发时机 | 作用 |
|---|---|---|---|
| 目标范围 | `targetRange(params)` | 参数应用时计算一次 | 覆盖 [0, s(T)] 与折返点，跨度下限 `MIN_SPAN_M=5`，两侧留 8% 余量 |
| 平滑逼近 | `approachRange(cur, target, k=0.2)` | 每帧 | 参数变化时标尺平滑过渡，不瞬间跳变；到达目标后完全静止 |
| 越界扩展 | `expandToContain(cur, pos, halfWidthM, k=0.25)` | 每帧 | 小车即将越界时平滑扩展，保证不出画面（当前参数下目标范围已覆盖全程，属于保险） |

刻度间隔：`chooseTickStep(span, usablePx, targetPx=90)` → `niceStep()` 取 1/2/5×10ⁿ，约每 90 px 一个刻度。

小车与标尺同比例：小车物理长度 `CAR_LENGTH_M = 2.4 m`，屏幕宽度 = 2.4 × scale 并夹取 [56, 160] px。位移箭头长度 = 真实位移 × scale；速度箭头长度 = |v| × scale × 0.5 s（上限 150 px）。

## 8. 参数应用策略（重要，勿随意更改）

`applyParams(next, source)` 的行为：

1. 更新 `sim.params`；
2. **`sim.t = 0` 并暂停**；
3. 重算采样序列与标尺目标范围；
4. 更新 React state 并给出提示（「参数已更新，实验回到起点（t = 0），点击播放开始」）。

设计原因：参数改变后若保持当前仿真时间，小车位置会瞬间跳到新参数对应的位移，破坏连续性。因此统一回到起点，由学生重新点击播放。

`ParamControl` 采用**暂存值（draft）与已应用值（applied）分离**：

- 输入过程中只改 `draft`，不触发 `onApply`，**不会重启动画**；
- 失焦、按 Enter 或点击「应用」时才校验并提交；
- 校验状态：`pending`（空值、`-`、`3.` 等未完成写法）不报错、不提交；`invalid`（非数字、超范围）给出提示并在失焦后恢复为已应用值；
- 滑块直接应用（`handleSlider`），并同步 `draft`；
- 外部（预设 / 重置）改变 `applied` 时，通过 `appliedRef` 比对后同步输入框显示。

## 9. 组件职责

| 组件 / 模块 | 职责 | 不负责 |
|---|---|---|
| `App.tsx` | 页面骨架、唯一 rAF 循环、参数应用、控制按钮、时间滑块与跳转、读数 DOM 引用 | 不含物理公式、不含坐标换算 |
| `physics.ts` | 全部物理公式、采样、刻度工具 | 不涉及屏幕坐标、不涉及 UI |
| `simulation.ts` | 仿真时钟推进 / 冻结 / 跳转 / 单步 / 倍速 | 不含物理公式 |
| `view.ts` | 标尺范围维护、物理→屏幕映射、小车尺寸、箭头长度 | 不含物理公式 |
| `draw/stage.ts` | 轨道 Canvas 绘制 | 不含物理公式、不含状态管理 |
| `draw/charts.ts` | 三图绘制（同一函数按 `kind` 区分） | 同上 |
| `components/ParamControl.tsx` | 单个参数的滑块 + 输入框 + 校验 | 不直接改仿真状态，只回调 `onApply` |
| `components/PresetBar.tsx` | 预设列表（`PRESETS` 常量 + 按钮） | 同上 |

## 10. 三图联动实现

`drawMotionChart(ctx, width, height, series, state, kind)` 是三张图共用的唯一绘制函数：

| 元素 | 实现 |
|---|---|
| 曲线 | 遍历 `series.t[i]` 与 `pickSeries(series, kind)[i]`，三者来自同一次 `sampleSeries()` |
| 纵轴范围 | `min(0, ...values)` ~ `max(0, ...values)`，**始终包含零轴**，因此负速度、负位移正确显示 |
| 零轴 | `val === 0` 的网格线加粗加深 |
| 当前时刻指示线 | `toX(state.t)` 虚线，三图使用同一个 `state.t` |
| 追踪点 | `(toX(state.t), toY(当前值))`，当前值取自同一个 `state` |
| 数值标签 | 追踪点旁的深色标签，显示当前值与单位 |
| v-t 有向面积 | 填充 0 ~ `state.t` 之间曲线与零轴围成的区域（颜色随位移正负变化） |

暂停 / 继续 / 重置时三图同步，因为三者只依赖 `state.t` 与 `series`，而这两者由统一时钟驱动。

## 11. 扩展新实验模块的建议结构

新增实验（如打点计时器、自由落体）时建议：

1. 在 `src/physics/<模块名>.ts` 中实现该实验的物理模型，并**在 `docs/PHYSICS_MODELS.md` 登记公式、单位与正负约定**；
2. 复用 `simulation.ts` 的时钟（若时间推进规则相同），或新增独立时钟但保持「单一 rAF 循环」原则；
3. 在 `src/draw/` 下新增绘制模块，绘制函数只接收物理状态，不写公式；
4. 若界面结构允许，优先复用 `ParamControl`；
5. 页面层面按模块拆分路由或标签页，避免单文件膨胀。

详见 `docs/MODULE_GUIDE.md` 与 `docs/DEVELOPMENT_GUIDE.md`。
