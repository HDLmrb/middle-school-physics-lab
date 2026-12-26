/**
 * 阶段 E3 —— 理论对照区与逐差法知识卡片
 *
 * 理论数据始终来自 analyze({ params }) 的只读 theoryBundle；
 * 默认折叠，展开后与学生结果并列展示，绝不写入学生记录或派生数据。
 */

import type { AnalysisBundle, LinearFit } from '../../types'
import type { ResultTableRow } from '../data/fitSelection'

interface Props {
  theoryBundle: AnalysisBundle
  rows: readonly ResultTableRow[]
  fit: LinearFit | null
}

export function TheoryComparePanel({ theoryBundle, rows, fit }: Props) {
  const theoryByIndex = new Map(theoryBundle.theory.points.map(p => [p.index, p]))
  const theoryVByIndex = new Map(theoryBundle.vChart.theory.map(p => [p.index, p]))

  return (
    <section className="te-card te-e3-compare-card" aria-label="理论模型对照与知识卡片">
      <details className="te-e3-details" data-e3="theory-compare">
        <summary>
          <strong>理论模型参考（不是你的测量数据，默认折叠）</strong>
          <span className="te-hint">点击展开查看理论位置 / 速度 / 加速度对照</span>
        </summary>

        <p className="te-hint" data-e3="theory-source">
          来源：理想模型的理论计算（不使用你的读数），与实测数据分开保存。
        </p>

        <h3>位置对照（cm）</h3>
        <div className="te-e3-table-scroll">
          <table className="te-e3-table te-e3-compare-table">
            <thead>
              <tr>
                <th>计数点</th>
                <th>理论位置 d</th>
                <th>学生原始读数</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.index} data-e3="compare-position" data-count-index={row.index}>
                  <td>p{row.index}</td>
                  <td>{(theoryByIndex.get(row.index)!.dM * 100).toFixed(2)}</td>
                  <td>{row.rawReading === null ? '—（未测量）' : row.rawReading}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>速度对照（m/s）</h3>
        <div className="te-e3-table-scroll">
          <table className="te-e3-table te-e3-compare-table">
            <thead>
              <tr>
                <th>计数点 / 时刻</th>
                <th>理论瞬时速度 v（模型值）</th>
                <th>学生中间时刻估算 v_est,j</th>
              </tr>
            </thead>
            <tbody>
              {rows.filter(r => r.index >= 1 && r.index <= 9).map(row => (
                <tr key={row.index} data-e3="compare-velocity" data-count-index={row.index}>
                  <td>p{row.index} / t = {row.t.toFixed(2)} s</td>
                  <td>{theoryVByIndex.get(row.index)!.vTrue.toFixed(4)}</td>
                  <td>{row.vEst === null ? '—（未测量）' : row.vEst.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>加速度与截距对照</h3>
        <div className="te-e3-metrics">
          <div className="te-e3-metric">
            <span>理论加速度 a（模型值）</span>
            <strong data-e3="theory-a">{theoryBundle.params.a.toFixed(4)} m/s²</strong>
            <small>解析模型参数，非学生测量结果</small>
          </div>
          <div className="te-e3-metric">
            <span>学生拟合加速度 a_fit</span>
            <strong data-e3="compare-a-fit">{fit ? `${fit.aFit.toFixed(4)} m/s²` : '—（未拟合）'}</strong>
            <small>由学生估算速度线性拟合得到</small>
          </div>
          <div className="te-e3-metric">
            <span>理论初速度 v₀（模型值）</span>
            <strong>{theoryBundle.params.v0.toFixed(4)} m/s</strong>
            <small>解析模型参数</small>
          </div>
          <div className="te-e3-metric">
            <span>学生拟合截距 v_(0,fit)</span>
            <strong>{fit ? `${fit.v0Fit.toFixed(4)} m/s` : '—（未拟合）'}</strong>
            <small>外推至 t = 0 的速度估计</small>
          </div>
        </div>
      </details>

      <div className="te-e3-knowledge" data-e3="knowledge-card">
        <strong>知识卡片 · 逐差法（仅说明，不做交互计算）</strong>
        <p>
          逐差法适用于匀变速直线运动连续相等时间间隔的多段位移求加速度，例如六段位移式
          <code> a = [(x₄+x₅+x₆)−(x₁+x₂+x₃)]/(9T²) </code>（见教学参考资料 [E11]、[R6]）。
          它是部分教材与教学方案中的方法之一，本实验主推 v-t 图像斜率法。
          逐差法在此仅作知识介绍，不提供交互计算。
        </p>
      </div>
    </section>
  )
}
