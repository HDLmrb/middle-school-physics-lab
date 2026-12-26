# 模块指南（MODULE_GUIDE）

> 记录每个实验模块的使用方法与代码入口。
> 当前只有 1 个已开放模块：物理 / 运动学 / 匀变速直线运动。
> 模块路径均相对于 `src/modules/kinematics/uniform-acceleration/`。

---

## 模块 1：匀变速直线运动（物理 / 运动学，v2.0.0，已验收）

### 1.1 模块入口

| 项 | 位置 |
|---|---|
| 平台入口 | `index.html` → `src/main.tsx` → `src/app/PlatformApp.tsx` |
| 注册项 | `src/registry/modules.ts`（`id: uniform-acceleration`，`categoryId: kinematics`，`status: available`，`version: 2.0.0`） |
| 模块懒加载 | `loader: () => import('../modules/kinematics/uniform-acceleration/App')` |
| 路由 | `/kinematics/uniform-acceleration`（两级路径，学科归属由注册层级反查） |
| 模块页面 | `src/modules/kinematics/uniform-acceleration/App.tsx`（`export default function App()`） |
| 页面标题 | 匀变速直线运动 · 物理交互实验 |
| 面包屑 | 平台 / 物理 / 运动学 / 匀变速直线运动（由注册数据生成） |

### 1.2 界面结构

自上而下（平台面包屑条之下）：

1. **顶栏**：实验室名称与版本、模块标题、公式提示（v = v₀ + a·t，s = v₀·t + ½·a·t²）
2. **典型实验预设条**（`components/PresetBar.tsx`）
3. **运动轨道卡片**：Canvas 动画 + 实时物理量 + 播放控制 + 时间控制
4. **实验参数卡片**：v₀ / a / T 三个参数控件 + 运动状态提示
5. **运动学图像联动卡片**：s-t、v-t、a-t 三张图

### 1.3 参数控制

组件：`components/ParamControl.tsx`（三个实例：初速度、加速度、实验时间）

| 控件 | 说明 |
|---|---|
| 滑块 | 拖动立即应用，范围与步长来自 `LIMITS` |
| 数值输入框 | 支持负数与小数；输入过程中不应用；**失焦 / 按 Enter / 点「应用」**时校验并提交 |
| 「应用」按钮 | 值未变化时禁用 |
| 当前值显示 | 参数标题右侧显示已应用值与单位 |
| 范围提示 | 控件下方显示最小/最大值与单位 |
| 错误提示 | 非数字或超范围时显示红色提示，失焦后输入框恢复为已应用值 |

**参数应用后的行为**：实验自动暂停并回到起点（t = 0），动画、读数、标尺、三图统一使用新参数；界面出现提示「参数已更新，实验回到起点（t = 0），点击播放开始」。

### 1.4 小车动画

绘制代码：`draw/stage.ts`（`drawStage`）

| 元素 | 说明 |
|---|---|
| 小车 | 位置 = `map.toScreen(state.s)`；宽度 = `CAR_LENGTH_M × scale` 并夹取 [56, 160] px；车轮转角按行驶距离计算；v < 0 时车头翻转 |
| 标尺 | 刻度间隔自动选择（1/2/5×10ⁿ，约每 90 px 一个）；包含零点；支持正负方向 |
| 起点标记 | 「起点 x=0」文字 + 虚线，与小车初始位置一致 |
| 位移箭头 | 琥珀色，从零点到小车，长度 = 真实位移 × scale，标注 `s = xx.xx m` |
| 速度箭头 | 蓝色，从车头向外，长度 = \|v\| × scale × 0.5 s（上限 150 px），标注 `v = xx.xx m/s`；v ≈ 0 时显示圆点 |

Canvas 高度：桌面 210 px，窄屏（≤ 820 px）190 px。

### 1.5 实时物理量

位置：运动轨道卡片内，Canvas 下方（`.readouts`）

| 读数 | 单位 | 数据来源 |
|---|---|---|
| 仿真时间 t | s | `state.t` |
| 初速度 v₀ | m/s | `params.v0` |
| 当前速度 v | m/s | `state.v` |
| 当前位移 s | m | `state.s` |
| 当前加速度 a | m/s² | `state.a` |
| 累计路程 | m | `state.path` |

t、v、s、累计路程每帧通过 ref 直接写入 DOM；v₀、a 随参数 state 渲染。

### 1.6 控制方式

| 控件 | 行为 | 代码 |
|---|---|---|
| ▶ 播放 / ⏸ 暂停 / ▶ 重新播放 | 切换播放；到达终点后点击会从 t = 0 重新开始 | `handleToggle` |
| ↺ 重置 | 参数恢复默认、t = 0、倍速 1×、清空跳转输入 | `handleReset` |
| ⟲ 后退 0.1s / 前进 0.1s ⟳ | 单步，自动暂停 | `handleStep(±0.1)` |
| 0.5× / 1× / 2× | 仿真倍速（同一时钟） | `handleSpeed` |
| 当前时刻滑块 | 拖动跳转并暂停，范围 0 ~ T，步长 0.05 s | `onChange` → `seek` |
| 跳转输入框 + 「跳转」按钮 | 输入时间后跳转并暂停；非法输入给出提示 | `handleJump` |

### 1.7 三张图像

绘制代码：`draw/charts.ts`（`drawMotionChart`，三图共用同一函数）

| 图 | 纵轴 | 曲线 | 颜色 |
|---|---|---|---|
| s-t | s (m) | 抛物线（a ≠ 0 时） | 琥珀 #d97706 |
| v-t | v (m/s) | 直线，斜率 = a；带 0 ~ t 的有向面积填充 | 蓝 #2563eb |
| a-t | a (m/s²) | 水平线 | 绿 #059669 |

每张图包含：标题、纵轴名称与单位、横轴 t (s)、横纵刻度、零轴加粗、**当前时刻指示线**（虚线）、**追踪点**（圆环）与数值标签。

Canvas 高度固定 220 px；网格为 `repeat(auto-fit, minmax(290px, 1fr))`，窄屏（≤ 820 px）单列。

### 1.8 典型实验预设

`components/PresetBar.tsx` 的 `PRESETS`：

| id | 名称 | 参数 |
|---|---|---|
| `uniform` | 匀速直线运动 | v₀ = 5，a = 0，T = 5 |
| `rest-accel` | 从静止开始匀加速 | v₀ = 0，a = 2，T = 5 |
| `accel` | 有初速度的匀加速 | v₀ = 4，a = 1，T = 5 |
| `decel` | 匀减速直线运动 | v₀ = 10，a = −2，T = 4 |
| `reverse` | 减速至零后反向 | v₀ = 10，a = −2，T = 8 |

点击预设 = 调用 `applyParams(preset.params, 'preset')`，参数、动画、读数、标尺、三图统一更新。

### 1.9 运动状态提示

参数卡片底部的「运动状态」文字（`App.tsx` 的 `.insight`，位于模块目录）：

- a = 0 → 「加速度为 0，小车做匀速直线运动。」
- 存在折返点 → 「小车在 t = X.XX s 时速度减为零并反向。」
- a > 0 → 「速度与加速度同向，小车持续加速。」
- 其余 → 「小车沿当前方向减速运动。」

并显示「在 T s 内：末速度 … m/s，总位移 … m」。

---

## 新增实验模块的开发规范

1. **三层登记先行**：按 [docs/REGISTRY_GUIDE.md](./REGISTRY_GUIDE.md) 确认学科与分类已注册，再在 `src/registry/modules.ts` 追加模块元数据与 `loader`；路径由 `/{categoryId}/{id}` 推导，不硬编码。
2. **目录约定**：模块代码放在 `src/modules/<categoryId>/<moduleId>/`，入口组件默认导出；不修改其他学科或模块的代码。
3. **物理先行**：在模块目录内实现 `physics.ts`，并在 `docs/PHYSICS_MODELS.md` 登记公式、单位、正负方向约定、精度与验证用例。
4. **单一数据源**：绘制代码只接收物理状态，不写公式；不得在组件里重复实现公式。
5. **统一时钟**：时间推进走模块内 `simulation.ts`（或遵循同样的「单一 rAF 循环 + 暂停冻结」规则），动画与图像读取同一个仿真时间。
6. **高频状态用 ref**：每帧变化的数据放 `useRef`，避免每帧触发 React 重渲染。
7. **参数控件**：可复用现有 `ParamControl` 的思路（滑块 + 输入框 + 暂存/应用分离）。
8. **坐标映射统一**：物理→屏幕换算集中在模块内 `view.ts` 或同类文件，标尺、物体尺寸、箭头使用同一 `scale`。
9. **样式隔离**：平台样式统一 `pl-` 前缀；模块内裸元素选择器收敛到模块根容器（如 `.app h1`），避免污染平台页。
10. **触屏友好**：按钮与输入框最小高度 44 px，输入框字号 ≥ 16 px，不依赖 hover。
11. **每阶段实测**：新增模块必须用真实浏览器测试注册展示、独立路由、懒加载、面包屑、深链接刷新，以及物理数值、动画连续性、暂停/继续/重置与图像联动，结果写入 `docs/ACCEPTANCE_TESTS.md`。
12. **校验与文档同步**：执行 `pnpm check:registry && pnpm test:registry && pnpm build && pnpm lint`；同步更新 `MODULE_GUIDE.md`、`DEVELOPMENT_STATUS.md`、`CHANGELOG.md`。

详细开发纪律见 `docs/DEVELOPMENT_GUIDE.md`。
