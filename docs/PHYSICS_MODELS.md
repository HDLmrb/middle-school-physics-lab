# 物理模型（PHYSICS_MODELS）

> 本文记录**已实现**的物理模型。所有公式以 `src/modules/kinematics/uniform-acceleration/physics.ts` 的实际代码为准；下文中 `src/physics.ts` 等路径均相对于模块目录 `src/modules/kinematics/uniform-acceleration/`（物理模型内容自 v2.0.0 未变）。
> 新增实验时，必须在此文档补充对应章节（公式、单位、正负约定、图像数据来源）。

---

## 模型 1：匀变速直线运动（已实现，v2.0.0）

### 1.1 公式

```
v(t) = v₀ + a·t
s(t) = v₀·t + ½·a·t²
a(t) = a
```

代码位置：`src/physics.ts` → `velocity()` / `displacement()` / `acceleration()`。

### 1.2 物理量定义

| 符号 | 名称 | 单位 | 类型 | 代码字段 | 说明 |
|---|---|---|---|---|---|
| t | 仿真时间 | s | 标量 | `MotionState.t` | 从实验起点计时，取值 [0, T] |
| v₀ | 初速度 | m/s | 矢量（一维） | `MotionParams.v0` | t = 0 时的速度 |
| a | 加速度 | m/s² | 矢量（一维） | `MotionParams.a` | 恒定 |
| v | 瞬时速度 | m/s | 矢量（一维） | `MotionState.v` | 带方向，负值表示沿负方向运动 |
| s | 位移 | m | 矢量（一维） | `MotionState.s` | **相对初始位置的位移**，带方向 |
| path | 累计路程 | m | 标量 | `MotionState.path` | 实际运动路径长度，**始终 ≥ 0** |
| T | 实验总时长 | s | 标量 | `MotionParams.duration` | 仿真时间上限 |

### 1.3 正负方向约定

- 规定**向右为正方向**（屏幕上 x 增大方向）。
- v > 0：沿正方向运动；v < 0：沿负方向运动。
- a > 0：加速度沿正方向；a < 0：沿负方向。
- s > 0：位于初始位置右侧；s < 0：位于初始位置左侧。
- 画面表现：v < 0 时小车车头翻转（`draw/stage.ts` 中 `facing = state.v < 0 ? -1 : 1`）；速度箭头方向随 v 的符号变化。

### 1.4 初始位置定义

- 初始位置为坐标原点 **x = 0**。
- 标尺零点与小车初始位置严格一致：`originX = map.toScreen(0)`，轨道上绘制「起点 x=0」标记。
- 位移 s 始终是**相对初始位置**的位移，不是绝对坐标。

### 1.5 位移与路程的区别（重要）

| | 位移 s | 累计路程 path |
|---|---|---|
| 物理意义 | 末位置 − 初位置（带方向） | 实际走过的路径长度 |
| 符号 | 可正可负 | 始终 ≥ 0 |
| 折返时 | 折返后减小 | 持续累加 |

`pathLength(p, t)` 的实现：

```ts
if (t <= 0) return 0
if (p.a === 0) return Math.abs(p.v0) * t
const tc = -p.v0 / p.a                       // 速度为零的时刻
if (tc > 0 && tc < t) {                      // 发生折返
  const sTurn = displacement(p, tc)          // 最远处位移
  return Math.abs(sTurn) + Math.abs(displacement(p, t) - sTurn)
}
return Math.abs(displacement(p, t))
```

验证用例（v₀ = 10 m/s，a = −2 m/s²）：

| t | v | s | path |
|---|---|---|---|
| 3 s | 4 m/s | 21 m | 21 m |
| 5 s（折返点） | 0 | 25 m | 25 m |
| 6 s | −2 m/s | 24 m | **26 m** |

界面中「当前位移」与「累计路程」是两个独立读数，不混用。

### 1.6 折返点

`turningTime(p)` 返回 `t = −v₀ / a`，仅当落在 (0, duration) 内（否则返回 `null`）。用途：

- 计算累计路程的分段点；
- 计算标尺显示范围（`motionRange` 会把折返点位移纳入）；
- 界面「运动状态」提示（如「小车在 t = 5.00 s 时速度减为零并反向」）。

### 1.7 计算精度

| 环节 | 精度处理 |
|---|---|
| 物理计算 | JavaScript 双精度浮点，不做中间舍入 |
| 读数显示 | `toFixed(2)`（t、v、s、path），参数显示 2 位小数（T 为 1 位） |
| 参数输入 | 按 `decimals` 四舍五入（`Math.round(value × 10ᵈ) / 10ᵈ`） |
| 仿真步长 | 每帧实际经过的时间 × 倍速，单帧上限 0.1 s |
| 时间滑块 | `step = 0.05` s；单步按钮 ±0.1 s |
| 刻度标签 | 步长 ≥ 1 取整；步长 < 1 保留 `ceil(−log10(step))` 位小数，最多 4 位 |
| 刻度生成 | `makeTicks` 用 `toFixed(6)` 消除累加误差，并把 `|v| < step×1e-6` 归零 |

长时间运行不会累积误差：仿真时间由 `advance()` 按帧间真实时间累加，物理量由 `stateAt(params, t)` **解析计算**（不是逐帧积分累加），因此 t 越大也不会漂移。

### 1.8 负速度与反向运动的处理

| 位置 | 处理方式 |
|---|---|
| `stateAt` | v、s 直接由公式得出，负值原样保留 |
| 轨道绘制 | 车头翻转、速度箭头反向、`toScreen(s)` 支持负位移（零点右侧/左侧均可） |
| 标尺范围 | `motionRange` 取 {0, s(T), s(折返点)} 的最小/最大值，因此范围可跨越零点 |
| 三图纵轴 | `vMin = min(0, ...values)`、`vMax = max(0, ...values)`，**始终包含零轴**，负值区正常绘制 |
| v-t 有向面积 | 按 `state.s` 正负切换填充颜色 |
| 累计路程 | 折返时分段累加（见 §1.5） |

### 1.9 图像数据的计算方式

三张图像的曲线来自**同一次采样**：

```ts
sampleSeries(p, samples = 240) → { params, t[], s[], v[], a[] }
```

- 在 [0, duration] 上等分 240 段，共 241 个采样点；
- 每个点的 s、v、a 分别由 `displacement` / `velocity` / `acceleration` 计算；
- s-t、v-t、a-t 三张图分别取 `series.s` / `series.v` / `series.a`，**共享同一个 `series.t` 与同一个 `params`**；
- 采样序列在参数应用时重算一次并存入 `seriesRef`，绘制时只读。

追踪点与指示线不使用采样序列，而是直接使用当前仿真状态 `state`（由 `stateAt(params, sim.t)` 计算），因此与实时读数、小车位置严格一致。

### 1.10 参数取值范围

| 参数 | 范围 | 步长 | 默认 |
|---|---|---|---|
| v₀ | −20 ~ 30 m/s | 0.1 | 2 m/s |
| a | −10 ~ 10 m/s² | 0.1 | 1 m/s² |
| T | 1 ~ 20 s | 0.5 | 5 s |

定义位置：`src/physics.ts` 的 `LIMITS` 与 `DEFAULT_PARAMS`。

### 1.11 已验证的数值用例

见 `docs/ACCEPTANCE_TESTS.md` §物理计算正确性（测试 A/B/C/D，均在真实浏览器中通过界面输入参数并读取读数验证）。

---

## 后续模型登记区（尚未实现）

> 新增实验后按上述结构补充：公式、物理量表、正负方向约定、初始条件、精度、图像数据来源、验证用例。
> **未实现的模型不得写入本文件「已实现」部分**，规划请见 `docs/PRODUCT_ROADMAP.md`。
