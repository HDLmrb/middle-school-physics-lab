/**
 * 阶段 1：vector2d 公共二维向量数学单元测试（零新增依赖）
 *
 * 使用 Node 内置测试运行器 + Vite SSR 加载 TypeScript 源码。
 * 用法：node --test scripts/vector2d.test.mjs
 */
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server
let V

before(async () => {
  server = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  V = await server.ssrLoadModule('/src/core/vector2d/index.ts')
})

after(async () => {
  await server?.close()
})

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `期望 ${expected}，实际 ${actual}`,
  )
const closeVec = (actual, expected, eps = 1e-9) => {
  close(actual.x, expected.x, eps)
  close(actual.y, expected.y, eps)
}
const polar = (m, deg) => {
  const r = (deg * Math.PI) / 180
  return { x: m * Math.cos(r), y: m * Math.sin(r) }
}

describe('容差常量唯一集合（V1.2 §3.2）', () => {
  it('T00 七个常量数值不变', () => {
    assert.equal(V.F_ZERO_EPS, 1e-9)
    assert.equal(V.COEF_ZERO_EPS, 1e-9)
    assert.equal(V.DIR_PARALLEL_EPS, 1e-6)
    assert.equal(V.NEAR_PARALLEL_WARN, 1e-2)
    assert.equal(V.ILL_CONDITIONED_WARN, 1e-3)
    assert.equal(V.CLOSURE_ABS_EPS, 1e-6)
    assert.equal(V.CLOSURE_REL_EPS, 1e-6)
  })
})

describe('A. 基本向量运算', () => {
  it('T01 加法', () => closeVec(V.add({ x: 3, y: 4 }, { x: 1, y: -2 }), { x: 4, y: 2 }))
  it('T02 减法', () => closeVec(V.subtract({ x: 3, y: 4 }, { x: 1, y: -2 }), { x: 2, y: 6 }))
  it('T03 数乘', () => closeVec(V.scale({ x: 3, y: 4 }, 2.5), { x: 7.5, y: 10 }))
  it('T04 点积', () => close(V.dot({ x: 3, y: 4 }, { x: 1, y: -2 }), -5))
  it('T05 叉积（标量）', () => close(V.cross({ x: 3, y: 4 }, { x: 1, y: -2 }), -10))
  it('T06 模长', () => close(V.magnitude({ x: 3, y: 4 }), 5))
})

describe('B. 方向与几何', () => {
  it('T07 单位化', () => closeVec(V.normalize({ x: 3, y: 4 }), { x: 0.6, y: 0.8 }))
  it('T08 严格零向量单位化返回 null，极小非零向量仍可单位化且不改输入', () => {
    assert.equal(V.normalize({ x: 0, y: 0 }), null)
    const near = Object.freeze({ x: 1e-10, y: 0 })
    closeVec(V.normalize(near), { x: 1, y: 0 })
    assert.deepEqual(near, { x: 1e-10, y: 0 })
  })
  it('T09 方向角（弧度，+x 基准、逆时针为正；零向量返回 null）', () => {
    close(V.angle({ x: 1, y: 0 }), 0)
    close(V.angle({ x: 0, y: 1 }), Math.PI / 2)
    close(V.angle({ x: -1, y: 0 }), Math.PI)
    close(V.angle({ x: 0, y: -1 }), -Math.PI / 2)
    assert.equal(V.angle({ x: 0, y: 0 }), null)
  })
  it('T10 旋转（逆时针）', () => {
    closeVec(V.rotate({ x: 1, y: 0 }, Math.PI / 2), { x: 0, y: 1 })
    closeVec(V.rotate({ x: -1, y: 0 }, Math.PI / 2), { x: 0, y: -1 }, 1e-12)
  })
  it('T11 正交投影', () => {
    const a = V.project({ x: 3, y: 4 }, { x: 1, y: 0 })
    assert.equal(a.ok, true)
    close(a.scalar, 3)
    closeVec(a.value, { x: 3, y: 0 })
    const b = V.project({ x: 3, y: 4 }, { x: 1, y: 1 })
    assert.equal(b.ok, true)
    close(b.scalar, 3.5)
    closeVec(b.value, { x: 3.5, y: 3.5 })
  })
  it('T12 投影到严格零方向返回明确失败，极小非零方向仍可投影', () => {
    assert.deepEqual(V.project({ x: 3, y: 4 }, { x: 0, y: 0 }), {
      ok: false,
      reason: 'zero-direction',
    })
    const tiny = V.project({ x: 3, y: 4 }, { x: 1e-10, y: 0 })
    assert.equal(tiny.ok, true)
    close(tiny.scalar, 3e10, 1e-3) // scalar 为相对原始 onto 的倍数，随 onto 尺度反比变化
    closeVec(tiny.value, { x: 3, y: 0 })
  })
})

describe('C. 两方向线性求解', () => {
  it('T13 非平行方向唯一解', () => {
    const r = V.solveLinearCombination2D({ x: 6, y: 0 }, polar(1, 30), polar(1, 150))
    assert.equal(r.ok, true)
    close(r.coefficient1, 3.4641016151377544, 1e-9)
    close(r.coefficient2, -3.4641016151377544, 1e-9)
  })
  it('T14 负系数合法且支持非单位方向', () => {
    const d1 = Object.freeze({ x: 2, y: 0 })
    const d2 = Object.freeze({ x: 0, y: -3 })
    const r = V.solveLinearCombination2D({ x: 4, y: 6 }, d1, d2)
    assert.equal(r.ok, true)
    close(r.coefficient1, 2)
    close(r.coefficient2, -2)
    assert.deepEqual(d1, { x: 2, y: 0 })
    assert.deepEqual(d2, { x: 0, y: -3 })
  })
  it('T15 平行方向返回无法唯一求解', () => {
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }),
      { ok: false, reason: 'parallel-directions' },
    )
  })
  it('T16 反向平行方向返回无法唯一求解', () => {
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 0 }),
      { ok: false, reason: 'parallel-directions' },
    )
  })
  it('T17 严格零方向返回明确失败且不归零输入，极小非零方向不判退化', () => {
    const tiny = Object.freeze({ x: 1e-10, y: 0 })
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }),
      { ok: false, reason: 'degenerate-direction' },
    )
    const r = V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 0, y: 1 }, tiny)
    assert.equal(r.ok, true)
    close(r.coefficient2, 6e10, 1e-3)
    assert.deepEqual(tiny, { x: 1e-10, y: 0 })
  })
  it('T18 近平行但仍非平行返回唯一解，达到平行容差则判平行', () => {
    const d1 = { x: 1, y: 0 }
    const near = { x: 1, y: 2e-6 } // sin ≈ 2e-6 > 1e-6
    const r = V.solveLinearCombination2D({ x: 1, y: 1e-6 }, d1, near)
    assert.equal(r.ok, true)
    const tooClose = { x: 1, y: 5e-7 } // sin ≈ 5e-7 < 1e-6
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 1, y: 0 }, d1, tooClose),
      { ok: false, reason: 'parallel-directions' },
    )
  })
  it('T19 求解结果回代验证', () => {
    const cases = [
      [{ x: 6, y: 0 }, polar(1, 30), polar(1, 150)],
      [{ x: 4, y: 6 }, { x: 2, y: 0 }, { x: 0, y: -3 }],
      [{ x: 1, y: 1e-6 }, { x: 1, y: 0 }, { x: 1, y: 2e-6 }],
    ]
    for (const [target, d1, d2] of cases) {
      const r = V.solveLinearCombination2D(target, d1, d2)
      assert.equal(r.ok, true)
      const sum = V.add(
        V.scale(d1, r.coefficient1),
        V.scale(d2, r.coefficient2),
      )
      assert.ok(V.magnitude(V.subtract(target, sum)) <= 1e-9)
    }
  })
})

describe('D. 容差与闭合', () => {
  it('T20 严格闭合', () => {
    const r = V.isClosed({ x: 6, y: 0 }, [{ x: 3, y: 4 }, { x: 3, y: -4 }])
    assert.equal(r.epsilon, 0)
    assert.equal(r.closed, true)
  })
  it('T21 闭合误差在阈值以内', () => {
    const r = V.isClosed({ x: 6, y: 0 }, [{ x: 3, y: 4 }, { x: 3, y: -4 + 5e-7 }])
    close(r.epsilon, 5e-7, 1e-12)
    close(r.threshold, 6e-6)
    assert.equal(r.closed, true)
  })
  it('T22 闭合误差超过阈值', () => {
    const r = V.isClosed({ x: 6, y: 0 }, [{ x: 3, y: 4 }, { x: 3, y: -4 + 1e-5 }])
    close(r.epsilon, 1e-5, 1e-12)
    assert.equal(r.closed, false)
  })
  it('T23 近零但非零 resultant 不被自动归零', () => {
    const r = V.isClosed({ x: 1e-10, y: 0 }, [{ x: 0, y: 0 }])
    close(r.epsilon, 1e-10, 1e-18)
    assert.ok(r.epsilon > 0)
    assert.equal(r.closed, r.epsilon <= r.threshold)
  })
  it('T24 近似共线保留实际垂直闭合残差，是否闭合由原判据决定', () => {
    const F = Object.freeze({ x: 1e-10, y: 5e-17 })
    const d1 = Object.freeze({ x: 1, y: 0 })
    const d2 = Object.freeze({ x: -1, y: 0 })
    const c = V.dot(F, d1) // 1e-10，保留原值
    const s = 0
    const parts = [V.scale(d1, c + s), V.scale(d2, s)]
    const r = V.isClosed(F, parts)
    close(r.epsilon, 5e-17, 1e-20)
    assert.ok(r.epsilon > 0) // 未把近似共线当作严格共线
    assert.equal(r.closed, r.epsilon <= r.threshold) // 不预设结果
    assert.deepEqual(F, { x: 1e-10, y: 5e-17 })
  })
  it('T25 零向量与空 parts 的闭合处理', () => {
    const a = V.isClosed({ x: 0, y: 0 }, [])
    assert.equal(a.epsilon, 0)
    assert.equal(a.closed, true)
    const b = V.isClosed({ x: 1e-10, y: 0 }, [])
    close(b.epsilon, 1e-10, 1e-18)
    assert.equal(b.closed, true)
    const c = V.isClosed({ x: 0, y: 0 }, [{ x: 3, y: 4 }, { x: -3, y: -4 }])
    assert.equal(c.epsilon, 0)
    assert.equal(c.closed, true)
  })
})

describe('E. 阶段1数学边界专项复核（尺度不变性、非有限与溢出）', () => {
  const sqrtHalf = Math.SQRT1_2

  it('S01 极小非零向量的单位化与方向角', () => {
    closeVec(V.normalize({ x: 1e-300, y: 0 }), { x: 1, y: 0 })
    closeVec(V.normalize({ x: 1e-300, y: 1e-300 }), { x: sqrtHalf, y: sqrtHalf }, 1e-12)
    closeVec(V.normalize({ x: 5e-324, y: 0 }), { x: 1, y: 0 }) // 最小次正规数
    close(V.angle({ x: 1e-300, y: 1e-300 }), Math.PI / 4, 1e-12)
  })

  it('S02 极大向量的单位化与方向角', () => {
    closeVec(V.normalize({ x: 1e300, y: 0 }), { x: 1, y: 0 })
    closeVec(V.normalize({ x: 1e300, y: 1e300 }), { x: sqrtHalf, y: sqrtHalf }, 1e-12)
    closeVec(V.normalize({ x: 1.7e308, y: 0 }), { x: 1, y: 0 })
    close(V.angle({ x: 1e300, y: 1e300 }), Math.PI / 4, 1e-12)
  })

  it('S03 不同尺度但相同方向的向量判定一致', () => {
    const ref = V.normalize({ x: 1, y: 1 })
    closeVec(V.normalize({ x: 1e-200, y: 1e-200 }), ref)
    closeVec(V.normalize({ x: 1e200, y: 1e200 }), ref)
    close(V.angle({ x: 1e-200, y: 1e-200 }), V.angle({ x: 1e200, y: 1e200 }))
    for (const k of [1e-200, 1, 1e200]) {
      assert.deepEqual(
        V.solveLinearCombination2D({ x: 1, y: 0 }, { x: k, y: 0 }, { x: 2 * k, y: 0 }),
        { ok: false, reason: 'parallel-directions' },
      )
    }
  })

  it('S04 极小方向向量参与两方向线性求解且系数反映尺度', () => {
    const A = V.solveLinearCombination2D({ x: 6, y: 6 }, { x: 1, y: 0 }, { x: 0, y: 1 })
    const B = V.solveLinearCombination2D({ x: 6, y: 6 }, { x: 1e-10, y: 0 }, { x: 0, y: 1 })
    assert.equal(A.ok, true)
    assert.equal(B.ok, true)
    close(B.coefficient1, 6e10, 1e-3)
    close(B.coefficient2, 6)
    close(B.coefficient1 / A.coefficient1, 1e10, 1e-3)
  })

  it('S05 极大方向向量参与两方向线性求解且系数反映尺度', () => {
    const C = V.solveLinearCombination2D({ x: 6, y: 6 }, { x: 1e10, y: 0 }, { x: 0, y: 1e10 })
    assert.equal(C.ok, true)
    close(C.coefficient1, 6e-10, 1e-18)
    close(C.coefficient2, 6e-10, 1e-18)
  })

  it('S06 方向反向但尺度不同的求解', () => {
    const r = V.solveLinearCombination2D({ x: 6, y: 6 }, { x: -1e-10, y: 0 }, { x: 0, y: 1 })
    assert.equal(r.ok, true)
    close(r.coefficient1, -6e10, 1e-3)
    close(r.coefficient2, 6)
    const r2 = V.solveLinearCombination2D({ x: 6, y: 6 }, { x: -1e10, y: 0 }, { x: 0, y: 1e-10 })
    assert.equal(r2.ok, true)
    close(r2.coefficient1, -6e-10, 1e-18)
    close(r2.coefficient2, 6e10, 1e-3)
  })

  it('S07 极小与极大非零投影方向的投影矢量尺度不变', () => {
    const cases = [
      [{ x: 1e-300, y: 0 }, 3e300],
      [{ x: 1e-10, y: 0 }, 3e10],
      [{ x: 1e300, y: 0 }, 3e-300],
    ]
    for (const [onto, expectedScalar] of cases) {
      const r = V.project({ x: 3, y: 4 }, onto)
      assert.equal(r.ok, true)
      close(r.scalar / expectedScalar, 1, 1e-12)
      closeVec(r.value, { x: 3, y: 0 })
    }
  })

  it('S08 真正零向量在各函数中的一致行为', () => {
    assert.equal(V.normalize({ x: 0, y: 0 }), null)
    assert.equal(V.angle({ x: 0, y: 0 }), null)
    assert.deepEqual(V.project({ x: 3, y: 4 }, { x: 0, y: 0 }), {
      ok: false, reason: 'zero-direction',
    })
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }),
      { ok: false, reason: 'degenerate-direction' },
    )
    const r = V.isClosed({ x: 0, y: 0 }, [])
    assert.equal(r.closed, true)
  })

  it('S09 NaN 输入不产生 NaN 结果', () => {
    const nan = { x: NaN, y: 1 }
    assert.equal(V.normalize(nan), null)
    assert.equal(V.angle(nan), null)
    assert.deepEqual(V.project({ x: 3, y: 4 }, nan), { ok: false, reason: 'non-finite-input' })
    assert.deepEqual(V.solveLinearCombination2D(nan, { x: 1, y: 0 }, { x: 0, y: 1 }), {
      ok: false, reason: 'non-finite-input',
    })
    const c = V.isClosed(nan, [{ x: 1, y: 0 }])
    assert.deepEqual(c, { epsilon: Infinity, threshold: Infinity, closed: false })
  })

  it('S10 Infinity 输入明确拒绝', () => {
    const inf = { x: Infinity, y: 0 }
    assert.equal(V.normalize(inf), null)
    assert.equal(V.angle(inf), null)
    assert.deepEqual(V.project({ x: 3, y: 4 }, inf), { ok: false, reason: 'non-finite-input' })
    assert.deepEqual(V.solveLinearCombination2D({ x: 6, y: 0 }, { x: 1, y: 0 }, inf), {
      ok: false, reason: 'non-finite-input',
    })
    const c = V.isClosed({ x: 6, y: 0 }, [inf])
    assert.deepEqual(c, { epsilon: Infinity, threshold: Infinity, closed: false })
  })

  it('S11 数值溢出与下溢边界诚实处理', () => {
    close(V.magnitude({ x: 1e300, y: 1e300 }), Math.SQRT2 * 1e300, 1e285)
    close(V.magnitude({ x: 1e-300, y: 0 }), 1e-300, 1e-315)
    // 真实系数超出 double 可表示范围时返回明确失败，不伪造有限值
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 1e300, y: 0 }, { x: 1e-300, y: 0 }, { x: 0, y: 1e-300 }),
      { ok: false, reason: 'non-finite-result' },
    )
    // parts 求和溢出时 isClosed 返回 closed:false 而非 NaN
    const c = V.isClosed({ x: 0, y: 0 }, [{ x: 1.5e308, y: 0 }, { x: 1.5e308, y: 0 }])
    assert.equal(c.closed, false)
    assert.ok(!Number.isNaN(c.epsilon))
  })

  it('S12 不同尺度求解结果逐例回代验证', () => {
    const cases = [
      [{ x: 6, y: 6 }, { x: 1, y: 0 }, { x: 0, y: 1 }],
      [{ x: 6, y: 6 }, { x: 1e-10, y: 0 }, { x: 0, y: 1 }],
      [{ x: 6, y: 6 }, { x: -1e-10, y: 0 }, { x: 0, y: 1 }],
      [{ x: 6, y: 6 }, { x: 1e10, y: 0 }, { x: 0, y: 1e10 }],
      [{ x: 4, y: 6 }, { x: 2, y: 0 }, { x: 0, y: -3 }],
    ]
    for (const [target, d1, d2] of cases) {
      const r = V.solveLinearCombination2D(target, d1, d2)
      assert.equal(r.ok, true)
      const sum = V.add(V.scale(d1, r.coefficient1), V.scale(d2, r.coefficient2))
      assert.ok(V.magnitude(V.subtract(target, sum)) <= 1e-9)
    }
  })

  // 阶段1最后边界核查：零目标向量
  it('B01 严格零目标 + 不平行方向返回唯一零解', () => {
    const cases = [
      [{ x: 1, y: 0 }, { x: 0, y: 1 }],
      [{ x: 1e-10, y: 0 }, { x: 0, y: 1e10 }],
      [{ x: 1e10, y: 0 }, { x: 0, y: -1e-10 }],
    ]
    for (const [d1, d2] of cases) {
      assert.deepEqual(V.solveLinearCombination2D({ x: 0, y: 0 }, d1, d2), {
        ok: true, coefficient1: 0, coefficient2: 0,
      })
    }
  })

  it('B02 严格零目标 + 平行方向按平行语义返回失败', () => {
    for (const d2 of [{ x: 2, y: 0 }, { x: -1e-10, y: 0 }]) {
      assert.deepEqual(
        V.solveLinearCombination2D({ x: 0, y: 0 }, { x: 1, y: 0 }, d2),
        { ok: false, reason: 'parallel-directions' },
      )
    }
  })

  it('B03 严格零目标 + 零方向按退化语义优先返回失败', () => {
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }),
      { ok: false, reason: 'degenerate-direction' },
    )
    assert.deepEqual(
      V.solveLinearCombination2D({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }),
      { ok: false, reason: 'degenerate-direction' },
    )
  })

  it('B04 极小非零目标不被误判为严格零向量', () => {
    const t = Object.freeze({ x: 1e-300, y: 0 })
    const r = V.solveLinearCombination2D(t, { x: 1, y: 0 }, { x: 0, y: 1 })
    assert.equal(r.ok, true)
    assert.equal(r.coefficient1, 1e-300)
    assert.equal(r.coefficient2, 0)
    assert.deepEqual(t, { x: 1e-300, y: 0 })
  })

  // 阶段1最后边界核查：isClosed 极大有限输入稳定性
  it('E01 resultant 两分量极大且空 parts，Infinity 阈值不得误报闭合', () => {
    const c = V.isClosed({ x: 1.7e308, y: 1.7e308 }, [])
    assert.equal(c.threshold, Infinity)
    assert.equal(c.epsilon, Infinity)
    assert.equal(c.closed, false)
  })

  it('E02 极大但可稳定计算的有限输入保留原有闭合判据', () => {
    const c = V.isClosed({ x: 1.7e308, y: 0 }, [{ x: 1.7e308, y: 0 }])
    assert.equal(c.epsilon, 0)
    assert.ok(Number.isFinite(c.threshold))
    close(c.threshold, 1.7e302, 1e290)
    assert.equal(c.closed, true)
  })

  it('E03 极大反向分力产生溢出残差，不得判闭合', () => {
    const c = V.isClosed({ x: 1.7e308, y: 0 }, [{ x: -1.7e308, y: 0 }])
    assert.equal(c.epsilon, Infinity)
    assert.ok(Number.isFinite(c.threshold))
    assert.equal(c.closed, false)
  })

  it('E04 极大有限输入导致阈值或中间求和溢出时保守判不闭合', () => {
    const c1 = V.isClosed({ x: 1.7e308, y: 1.7e308 }, [{ x: 1.7e308, y: 1.7e308 }])
    assert.equal(c1.epsilon, 0)
    assert.equal(c1.threshold, Infinity)
    assert.equal(c1.closed, false)
    const c2 = V.isClosed({ x: 1.7e308, y: 0 }, [
      { x: 1.5e308, y: 0 }, { x: 1.5e308, y: 0 },
    ])
    assert.equal(c2.closed, false)
    assert.ok(!Number.isNaN(c2.epsilon))
  })
})
