# 力的合成与分解模型——阶段1 vector2d 公共二维向量数学基础建设实施报告

> **性质**：阶段 1 实施与验收报告；设计依据与论证见 V1.1、V1.2、V1.2.1 及《V1.2.1 局部数学补充说明》，本文不重复其教学设计。仅授权阶段 1，不进入阶段 2、不注册、不归档、不部署。

---

## 1. 开发前项目状态与基线 `[事实]`

- HEAD `c4ff46dea4f96a20ea2d69eee2f41bcf3a9543b3`；`v4.0.0`→`52e54acda9f10299957f05f5bb4c99325235316a`。
- 工作区仅有 7 份既有未跟踪设计报告（准入评审、V1.0/V1.1/V1.2/V1.2.1/补充说明），无未提交源码改动。
- `src/core/` 原有 `components/`、`hooks/`、`kinematics2d/`、`labels.ts`、`three/`；**`src/core/vector2d/` 不存在**，全库搜索无 `vector2d`、`isClosed`、`solveLinearCombination2D` 及七个容差常量，无重复建设。
- 可复用核查：`src/core/kinematics2d/vector.ts` 已有 `VECTOR_EPS=1e-9`、`add/sub/scale/length/dot/angleOf/unitOf/fromPolar/fromBearing/decompose/compose/equals/cleanZero/isZero`；`types.ts` 已有 `Vec2`（x、y 数值分量）。阶段 1 **只重导出复用** `add/sub/scale/dot/length`，补 `cross/rotate/normalize/angle/project/solveLinearCombination2D/isClosed` 与七个常量，**不修改** `kinematics2d/`（方向相关函数经专项复核后改为严格零判定与缩放防溢出实现，不再复用 `angleOf`/`unitOf`，见 §13 与专项复核报告 V1.0）。
- 设计基线核对：V1.2 §3.2 七常量数值、V1.2 §3.5 公共层边界（纯数学，无 `directionSemantic`/求解器）、V1.2.1 §1.3 `isClosed` 归属、补充说明「近零近似共线不得丢弃垂直残差」均已落实；C1–C11 既有陈旧文档冲突不涉及阶段 1 文件，未扩大修改范围。

---

## 2. 新增文件及职责 `[事实]`

| 文件 | 职责 |
|---|---|
| `src/core/vector2d/types.ts` | 仅定义通用 `Vec2`（`{ x: number; y: number }`），无力学/教学/UI 类型 |
| `src/core/vector2d/tolerance.ts` | 唯一定义 V1.2 §3.2 七个容差常量，附单位与用途注释，不做单位换算 |
| `src/core/vector2d/vector.ts` | 通用二维向量数学与返回结构类型；复用 `kinematics2d/vector.ts` 基础函数，新增缺失能力 |
| `src/core/vector2d/index.ts` | 仅导出阶段 1 已实现的类型、函数与常量 |
| `scripts/vector2d.test.mjs` | 沿用 Vite SSR + `node --test` 的新增单元测试脚本（26 项） |

---

## 3. 最终 API 清单及返回语义 `[事实]`

坐标约定：x 右正、y 上正；方向角弧度、+x 轴基准、逆时针为正。所有函数纯函数、确定性，不修改输入，无 React/Canvas/DOM/Three.js 依赖。

| API | 返回类型 | 边界与失败语义 |
|---|---|---|
| `add(a,b)` / `subtract(a,b)` / `scale(v,k)` / `dot(a,b)` / `magnitude(v)` | `Vec2` / `Vec2` / `Vec2` / `number` / `number` | 复用 `kinematics2d`，基础算术无失败分支 |
| `cross(a,b)` | `number` | 二维叉积标量 `a.x·b.y − a.y·b.x` |
| `normalize(v)` | `Vec2 \| null` | 严格零（`x===0∧y===0`）或非有限输入 → `null`（唯一语义：方向不可定义）；最大分量缩放防溢出/下溢，不改输入 |
| `angle(v)` | `number \| null` | `atan2(v.y,v.x)` ∈ `(−π,π]`；严格零或非有限输入 → `null`（唯一语义） |
| `rotate(v, angleRad)` | `Vec2` | 逆时针旋转；三角残差由测试容差覆盖 |
| `project(v, onto)` | `ProjectionResult` = `{ ok:true, value, scalar } \| { ok:false, reason:'zero-direction' \| 'non-finite-input' \| 'non-finite-result' }` | `onto` 严格为零 → `zero-direction`；非有限输入 → `non-finite-input`；结果不可表示 → `non-finite-result`；`value` 为尺度不变投影矢量，`scalar` 为相对原始 `onto` 的倍数 |
| `solveLinearCombination2D(target, direction1, direction2)` | `LinearCombinationResult` = `{ ok:true, coefficient1, coefficient2 } \| { ok:false, reason:'degenerate-direction' \| 'parallel-directions' \| 'non-finite-input' \| 'non-finite-result' }` | 两方向严格零优先判 `degenerate-direction`；单位化后无量纲 `\|sinΔ\| ≤ DIR_PARALLEL_EPS` 判 `parallel-directions`；非平行给唯一实系数（含负值），方向尺度变化仅反映在系数上；不含 line/ray、候选枚举、参数化或教学文案 |
| `isClosed(resultant, parts)` | `ClosedResult` = `{ epsilon, threshold, closed }` | 始终用原始 `resultant` 与实际 `parts`；不归零近零合力、不把近似共线当严格共线、不产 `closure-exceeded` 业务警告；非有限输入返回 `{epsilon:Infinity, threshold:Infinity, closed:false}` |

---

## 4. 七个容差常量定义与引用位置 `[事实]`

全部**唯一定义**于 `src/core/vector2d/tolerance.ts`，经 `index.ts` 导出；数值与用途严格沿用 V1.2 §3.2，未新增、未修改：

| 常量 | 数值 | 单位/用途 | 阶段 1 引用位置 |
|---|---|---|---|
| `F_ZERO_EPS` | `1e-9` | N；零力语义与 `near-zero-resultant` 阈值（不用于通用向量判零） | 仅导出，供力学语义层使用 |
| `COEF_ZERO_EPS` | `1e-9` | N；ray 非负系数浮点边界（供阶段 3 使用） | 仅导出 |
| `DIR_PARALLEL_EPS` | `1e-6` | 无量纲；方向平行/共线判定 | `solveLinearCombination2D` |
| `NEAR_PARALLEL_WARN` | `1e-2` | 无量纲；近平行警告（供阶段 3 使用） | 仅导出 |
| `ILL_CONDITIONED_WARN` | `1e-3` | 无量纲；病态警告（供阶段 3 使用） | 仅导出 |
| `CLOSURE_ABS_EPS` | `1e-6` | N；闭合判据绝对下限 | `isClosed` |
| `CLOSURE_REL_EPS` | `1e-6` | 无量纲；闭合判据相对系数 | `isClosed` |

单位约定 `[事实]`：公共层不做单位换算，调用方须保证输入向量与容差同一数值单位（力模型为 N，基准量 1 即 1 N）；方向共线用无量纲归一化残差，不与有量纲叉积直接比较。

---

## 5. 关键数学公式及边界处理 `[事实]`

- 两方向线性组合（专项复核后）：`ûᵢ = normalize(dᵢ)`、`det = cross(û₁,û₂)`（无量纲 `sinΔ`）；严格零判 `degenerate-direction`，`|det|≤DIR_PARALLEL_EPS` 判 `parallel-directions`；令 `m = max(|target.x|,|target.y|)`、`t = target/m`，单位基系数 `a₁ₛ = cross(t,û₂)/det`、`a₂ₛ = cross(û₁,t)/det`，原方向系数 `aᵢ = aᵢₛ·m/|dᵢ|`（按有限性分支计算），满足 `target = a·d₁ + b·d₂`。
- 投影：`scalar = dot(v,onto)/dot(onto,onto)`、`value = scalar·onto`，零方向返回 `zero-direction`。
- 闭合：`ε = |resultant − Σparts|`，`threshold = max(CLOSURE_ABS_EPS, CLOSURE_REL_EPS·max(1, |resultant|))`，`closed = ε ≤ threshold`；空 `parts` 时 `Σ=0⃗`。近零合力与近似共线时垂直残差如实计入 `ε`（对应补充说明 P29：`F⃗=(1e−10,5e−17)`、`parts=[(1e−10,0)]` → `ε=5e−17 N`）。

---

## 6. 测试用例清单及通过情况 `[事实]`

`node --test scripts/vector2d.test.mjs`：**38/38 通过**（原 26 项 T00–T25 全部保留 + 专项 12 项 S01–S12，见 §13 与专项复核报告 V1.0）。

| 组 | 用例 | 覆盖内容 |
|---|---|---|
| 容差 | T00 | 七常量数值不变 |
| A 基本运算 | T01–T06 | 加、减、数乘、点积、叉积、模长 |
| B 方向与几何 | T07–T12 | 单位化、零与近零单位化、方向角、旋转、正交投影、投影到零方向 |
| C 两方向求解 | T13–T19 | 非平行唯一解、负系数与非单位方向、平行、反向平行、退化方向、近平行非平行与达容差、回代验证 |
| D 容差与闭合 | T20–T25 | 严格闭合、阈值内、超阈值、近零不归零、近似共线保留垂直残差且不预设闭合结论、零向量与空 parts |

---

## 7. 项目原有测试回归结果 `[事实]`

- 原有 31 个测试脚本（519 项）：**517 通过，2 失败**。两项失败均为**基线既有的陈旧断言**，与阶段 1 无关：
  1. `scripts/ticker-f2b.test.mjs:321`「D3 registry 检查、lint、production build 与配置只读状态」：断言当前 `package.json.dependencies` 相对 `HEAD:package.json` 仅新增 `['three']`，实际为 `[]`（HEAD 已包含 three），报 `dependencies 仅新增 three`。
  2. `scripts/ticker-f2c.test.mjs:320`「D1 全量回归」：因子进程运行上述 `ticker-f2b.test.mjs` 失败而联动失败。
- 证据：`git diff --exit-code -- package.json` 为空（当前 `package.json` 与 HEAD 逐字节一致），阶段 1 未触碰依赖或这两个测试脚本；按禁止事项**未修改现有测试、未放宽断言**。
- 全量（原有 31 + 新增 1 = 32 脚本）：复核后 557 项，555 通过，2 失败（基线陈旧断言同上）；阶段 1 测试 38/38 全通过，**无新增失败**。
- `scripts/ticker-f4.test.mjs`：10/10 通过，含 28 项冻结文件 SHA256 零变化校验。

---

## 8. TypeScript、lint、build 检查结果 `[事实]`

- `npx tsc -b --pretty false`：0 error。
- `npm run lint`（oxlint）：**1 warning、0 errors**，为既有 `src/modules/kinematics/uniform-acceleration/components/PresetBar.tsx:10` 的 `react(only-export-components)` 提示，阶段 1 未新增警告或错误（符合 `ticker-f2b` D3 的既有断言）。
- `npm run build`（`check:registry` + `tsc -b` + `vite build`）：成功；仅既有 chunk >500 kB 提示；`dist/` 已由 `.gitignore` 忽略。

---

## 9. 对现有模型与 kinematics2d 的影响核查 `[事实]`

`git status --short` 仅新增 `src/core/vector2d/` 与 `scripts/vector2d.test.mjs`（以及既有的 7 份未跟踪设计报告）；`git diff` 对任何已跟踪文件为空。`src/core/kinematics2d/`、`src/index.css`、现有模型、注册、教材数据与映射、路由、现有测试与配置全部零改动；28 项 SHA256 全部一致。

---

## 10. 实际修改文件清单 `[事实]`

**仅新增，无修改现有文件**：

1. `src/core/vector2d/types.ts`
2. `src/core/vector2d/tolerance.ts`
3. `src/core/vector2d/vector.ts`
4. `src/core/vector2d/index.ts`
5. `scripts/vector2d.test.mjs`
6. 本报告：`docs/力的合成与分解模型——阶段1 vector2d 公共二维向量数学基础建设实施报告.md`

无 Git commit / push / tag / GitHub Release，无部署或发布。

---

## 11. 未完成事项与风险 `[事实 / 建议]`

- **未完成（未授权）**：阶段 2 `force2d`、阶段 3 物理计算层、阶段 4 界面、阶段 5 回归与真机、阶段 6 注册接入；七个常量中 `COEF_ZERO_EPS`、`NEAR_PARALLEL_WARN`、`ILL_CONDITIONED_WARN` 阶段 1 仅定义导出，尚未被业务函数消费。
- **风险 1 `[事实]`**：`ticker-f2b.test.mjs` D3 / `ticker-f2c.test.mjs` D1 两处基线陈旧断言失败持续存在，须在后续单独授权修订测试或调整基线与 HEAD 口径，不得在本阶段处理。
- **风险 2 `[建议]`**：`normalize`/`angle` 已改为严格零判定（见 §13）；后续模型若需区分「严格零合力」与「近零合力」，须沿用 V1.2.1 §1.2 与补充说明的严格零判据（`Fx===0 ∧ Fy===0`），不得仅依赖 `isClosed` 的 `CLOSURE_ABS_EPS` 判据兜底。

---

## 12. 阶段边界声明 `[事实]`

**没有开发 `src/core/force2d`、没有开发 `resolveDirectionAndMagnitude`、没有开发 `ParameterizedSolution`/`DecompositionSolution`/`ForceCompositionInput`/`ForceCompositionPlan`，没有开发三种探究模式、力的合成分解求解器、Canvas 绘制、箭头、标签、比例尺、自动缩放或任何教学界面，没有注册 `force-composition`，没有提前开发 K1-14/K1-16。** 阶段 1 停止开发，等待用户与 ChatGPT 审查验收后再决定是否授权阶段 2。

---

## 13. 阶段1数学边界专项复核补充 `[事实]`

按《阶段1数学边界专项复核任务书 V1.0》完成专项复核与修正，详见《力的合成与分解模型——阶段1数学边界专项复核报告 V1.0》：

- 确认原实现存在尺度不变性问题：`normalize`/`angle`/`project`/`solveLinearCombination2D` 误用力学容差 `F_ZERO_EPS=1e-9` 判通用向量零方向，且 `len1*len2`、`dot(onto,onto)` 有平方溢出风险。
- 修正为严格零判定（`x===0∧y===0`）+ 非有限输入检查 + 最大分量缩放单位化 + 单位化后无量纲 `|sinΔ|` 平行判据；七个容差常量数值不变，`F_ZERO_EPS` 仅导出供力学语义层使用。
- 保留原有 26 项测试（T08/T12/T17 三处旧错误行为断言按新语义修订），新增 S01–S12 共 12 项专项测试；`scripts/vector2d.test.mjs` 38/38 通过，全量 557 项 555 通过、2 项基线陈旧断言失败不变；`tsc`/`lint`/`build`/28 项冻结哈希全部通过。

