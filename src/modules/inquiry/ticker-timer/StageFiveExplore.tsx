/**
 * 阶段 F2b —— 阶段五「现象与规律探索」教学工作区
 *
 * 内容完全来自 F2a 冻结数据；不持有测量状态、不调用 useMeasurementData()、
 * 不新增拟合计算。学生数据证据由 F1 常驻的唯一 E3Controller / E3ResultView 呈现。
 */

import {
  APPLICABILITY_CONDITIONS,
  EXPERIMENT_CONDITIONS,
  KNOWLEDGE_NODES,
  STAGE_FIVE_TEACHING_TOPICS,
} from './knowledge/knowledgeGraphData'
import type { KnowledgeNodeId, KnowledgeStage } from './knowledge/types'
import './explore.css'

interface Props {
  readonly readyForEvidence: boolean
  readonly onJumpToStage: (stage: KnowledgeStage) => void
}

const NODE_BY_ID = new Map(KNOWLEDGE_NODES.map(node => [node.id, node]))
const CONDITION_BY_ID = new Map(APPLICABILITY_CONDITIONS.map(item => [item.id, item]))
const CARD_NODE = NODE_BY_ID.get('KM-04-08')

function KnowledgeChips({ ids }: { ids: readonly KnowledgeNodeId[] }) {
  return (
    <div className="tle5-chips" aria-label="关联知识点">
      {ids.map(id => {
        const node = NODE_BY_ID.get(id)
        return (
          <span className="tle5-chip" key={id} data-f2b="knowledge-ref" data-knowledge-id={id}>
            {id} {node?.name ?? ''}
          </span>
        )
      })}
    </div>
  )
}

export function StageFiveExplore({ readyForEvidence, onJumpToStage }: Props) {
  const s1 = EXPERIMENT_CONDITIONS.find(item => item.id === 'S1')
  const s2 = EXPERIMENT_CONDITIONS.find(item => item.id === 'S2')

  return (
    <section className="tle5-root" data-f2b="stage5">
      <header className="tle5-head">
        <p className="tle5-eyebrow">阶段五 · 规律探索</p>
        <h2>从点迹、速度到 v-t 图像的证据链</h2>
        <p className="tle5-lead">
          本阶段把<strong>理论模型数据</strong>、<strong>学生原始读数与计算结果</strong>、
          <strong>拟合结果</strong>分层对照。下方展示本次实验的数据表、v-t 图、
          拟合与理论对照，已有读数不可在此修改；不得把理论值当作实测值。
        </p>
      </header>

      {!readyForEvidence && (
        <div className="tle5-nodata" data-f2b="stage5-no-data">
          <strong>尚未取得本次实验的学生测量证据</strong>
          <p>
            当前只展示理论模型说明与教学内容，不显示个人数据表、图像或对照结论，
            不伪造学生测量结果，也不把理论值填入实测栏。
          </p>
          <p className="tle5-hint">
            请先完成实验操作并取下纸带，在阶段四确认至少 1 个计数点读数后返回本阶段。
          </p>
          <button
            type="button"
            className="tle5-btn tle5-btn-primary"
            onClick={() => onJumpToStage(4)}
            data-f2b="jump-stage4"
          >
            前往阶段四进行纸带测量
          </button>
        </div>
      )}

      <div className="tle5-legend" data-f2b="data-layers">
        <span className="tle5-layer tle5-layer-theory">理论参考：理想模型结果，仅供对照</span>
        <span className="tle5-layer tle5-layer-student">实测数据：原始读数按原文保存，按测量先后逐步计算</span>
        <span className="tle5-layer tle5-layer-fit">拟合结果：斜率为加速度，截距为外推至计时起点 t = 0 的初速度估计</span>
      </div>

      <div className="tle5-topics" data-f2b="stage5-topics">
        {STAGE_FIVE_TEACHING_TOPICS.map(topic => (
          <details className="tle5-topic" key={topic.id} open data-f2b="stage5-topic" data-topic-id={topic.id}>
            <summary className="tle5-topic-summary">
              <span className="tle5-topic-num">{topic.id}</span>
              <span className="tle5-topic-title">{topic.title}</span>
            </summary>
            <div className="tle5-topic-body">
              <p className="tle5-topic-intro">{topic.summary}</p>
              <ul className="tle5-paragraphs">
                {topic.detailParagraphs.map((paragraph, i) => (
                  <li key={i}><code>{paragraph}</code></li>
                ))}
              </ul>

              {topic.applicabilityConditionIds && topic.applicabilityConditionIds.length > 0 && (
                <div className="tle5-conditions">
                  <h3>适用条件与边界</h3>
                  {topic.applicabilityConditionIds.map(id => {
                    const condition = CONDITION_BY_ID.get(id)
                    if (!condition) return null
                    return (
                      <div className="tle5-condition" key={id} data-f2b="applicability" data-condition-id={id}>
                        <strong>{condition.title}</strong>
                        <p>{condition.statement}</p>
                        <p className="tle5-hint">条件：{condition.condition}</p>
                      </div>
                    )
                  })}
                </div>
              )}

              <KnowledgeChips ids={topic.relatedKnowledgeIds} />

              {topic.suggestedJump?.targetStage && (
                <button
                  type="button"
                  className="tle5-btn"
                  onClick={() => onJumpToStage(topic.suggestedJump!.targetStage!)}
                  data-f2b="jump-stage"
                  data-target-stage={topic.suggestedJump.targetStage}
                >
                  {topic.suggestedJump.label}
                </button>
              )}
            </div>
          </details>
        ))}
      </div>

      <section className="tle5-card-only" data-f2b="card-only">
        <h3>方法与边界卡片（仅知识卡片，无交互计算）</h3>
        {CARD_NODE && (
          <p>
            <strong>{CARD_NODE.id} {CARD_NODE.name}</strong>：{CARD_NODE.statusNote}
          </p>
        )}
        <p className="tle5-hint">
          逐差法仅作知识卡片呈现；不实现逐差法交互计算器，不添加模拟误差，
          也不自动修改、补零或删除你的原始读数。
        </p>
      </section>

      <section className="tle5-conditions-compare" data-f2b="s1-s2">
        <h3>S1 与 S2 实验目的及装置条件区分</h3>
        <div className="tle5-condition-grid">
          {[s1, s2].filter(Boolean).map(item => (
            <article className="tle5-condition-card" key={item!.id} data-condition={item!.id}>
              <h4>{item!.id} · {item!.title}</h4>
              <p><strong>目的：</strong>{item!.purpose}</p>
              <p><strong>木板与摩擦：</strong>{item!.boardAndFriction}</p>
              <p><strong>悬挂质量：</strong>{item!.hangingMass}</p>
              <p><strong>实现边界：</strong>{item!.implementationBoundary}</p>
            </article>
          ))}
        </div>
        <p className="tle5-hint">
          S2 仅作知识拓展与条件对照；本次纸带实验为 S1 主线，未开展力与质量实验，
          不得将 S2 结论描述为本次纸带实验已经验证的结果。
        </p>
      </section>

      {readyForEvidence && (
        <section className="tle5-evidence" data-f2b="evidence-guide">
          <h3>下方只读实验证据</h3>
          <p>
            以下为本次实验的数据分析结果：数据表、v-t 图（理论曲线 / 学生测量点 / 拟合直线）、
            拟合指标与理论对照。点—表—图联动、排除点状态与聚焦范围沿用阶段四已有状态，
            手动排除仅影响拟合，原始点仍保留。
          </p>
        </section>
      )}
    </section>
  )
}

export default StageFiveExplore
