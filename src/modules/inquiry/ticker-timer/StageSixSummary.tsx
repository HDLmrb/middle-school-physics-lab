/**
 * 阶段 F2b —— 阶段六「误差、安全与总结」教学工作区
 *
 * 内容完全来自 F2a 冻结数据；不设评分、考试、成绩、通关判定或随机误差模拟。
 * 总结关联本次实验已有的实际证据（由 F1 常驻 E3ResultView 只读呈现），无数据时提示证据缺失。
 */

import { useState } from 'react'
import { IDEAL_BOUNDARY_NOTICE } from './apparatus'
import {
  APPLICABILITY_CONDITIONS,
  ERROR_CAUSALITY_GROUPS,
  ERROR_CATEGORY_MAP,
  KNOWLEDGE_NODES,
  PENDING_VERIFICATION_ITEMS,
  STAGE_SIX_TEACHING_TOPICS,
  TEN_QUESTIONS_EVIDENCE_CHAIN,
} from './knowledge/knowledgeGraphData'
import type { KnowledgeNodeId, KnowledgeStage } from './knowledge/types'
import './explore.css'

interface Props {
  readonly readyForEvidence: boolean
  readonly onJumpToStage: (stage: KnowledgeStage) => void
}

const NODE_BY_ID = new Map(KNOWLEDGE_NODES.map(node => [node.id, node]))
const CONDITION_BY_ID = new Map(APPLICABILITY_CONDITIONS.map(item => [item.id, item]))

function KnowledgeChips({ ids }: { ids: readonly KnowledgeNodeId[] }) {
  return (
    <div className="tle5-chips" aria-label="关联知识点">
      {ids.map(id => {
        const node = NODE_BY_ID.get(id)
        return (
          <span className="tle6-chip" key={id} data-f2b="knowledge-ref" data-knowledge-id={id}>
            {id} {node?.name ?? ''}
          </span>
        )
      })}
    </div>
  )
}

function TopicBody({
  topicId,
  onJumpToStage,
}: {
  topicId: string
  onJumpToStage: (stage: KnowledgeStage) => void
}) {
  const topic = STAGE_SIX_TEACHING_TOPICS.find(item => item.id === topicId)
  if (!topic) return null
  return (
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
  )
}

export function StageSixSummary({ readyForEvidence, onJumpToStage }: Props) {
  const [expandQuestions, setExpandQuestions] = useState(false)

  return (
    <section className="tle6-root" data-f2b="stage6">
      <header className="tle5-head">
        <p className="tle5-eyebrow">阶段六 · 误差、安全与总结</p>
        <h2>先归因、再判断，结论必须回到证据</h2>
        <p className="tle5-lead">
          本阶段按 A/B/C 物理因果分组讨论误差来源，保留四类 12 项教学归因框架，
          区分点迹质量、时间基准与设备安全；以十问串联观察、证据、解释与反思。
          不设考试、评分、成绩或通关判定，也不通过随机扰动制造「真实」数据。
        </p>
      </header>

      {!readyForEvidence && (
        <div className="tle5-nodata" data-f2b="stage6-no-data">
          <strong>本次实验证据缺失</strong>
          <p>
            尚无已确认学生读数，因此不给出基于本次纸带的实验结论。
            以下仅呈现误差、安全与总结的知识内容；完成阶段四测量后，总结将关联已有实际证据。
          </p>
          <button
            type="button"
            className="tle5-btn tle5-btn-primary"
            onClick={() => onJumpToStage(4)}
            data-f2b="jump-stage4"
          >
            前往阶段四取得实验证据
          </button>
        </div>
      )}

      {readyForEvidence && (
        <section className="tle6-evidence" data-f2b="stage6-evidence">
          <h3>关联本次实验已有证据</h3>
          <p>
            下方保留了本次实验的原始读数、数据表、v-t 图、拟合指标与理论对照。
            总结中的任何判断都应回到这些实际证据；原始读数原样保留，手动排除仅影响拟合。
          </p>
        </section>
      )}

      <div className="tle5-topics" data-f2b="stage6-topics">
        <details className="tle5-topic" open data-f2b="stage6-topic" data-topic-id="6.1">
          <summary className="tle5-topic-summary">
            <span className="tle5-topic-num">6.1</span>
            <span className="tle5-topic-title">四类误差来源与概念辨析</span>
          </summary>
          <TopicBody topicId="6.1" onJumpToStage={onJumpToStage} />

          <div className="tle6-block" data-f2b="error-causality">
            <h3>误差来源 A/B/C 物理因果分组</h3>
            <div className="tle6-causality-grid">
              {ERROR_CAUSALITY_GROUPS.map(group => (
                <article className="tle6-group" key={group.id} data-group={group.id}>
                  <h4>{group.id} · {group.title}</h4>
                  <p>{group.statement}</p>
                  <ul>
                    {group.factors.map(factor => (
                      <li key={factor.name}>
                        <strong>{factor.name}</strong>：{factor.effect}
                        <span className="tle5-hint">（边界：{factor.boundary}）</span>
                      </li>
                    ))}
                  </ul>
                  <p className="tle6-forbidden"><strong>禁止表述：</strong>{group.forbiddenClaim}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="tle6-block" data-f2b="error-category-map">
            <h3>四类 12 项教学归因映射与概念辨析</h3>
            <div className="tle6-table-scroll">
              <table className="tle6-table">
                <thead>
                  <tr>
                    <th>类别</th><th>项数</th><th>对应因果组</th><th>归因要点</th><th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  {ERROR_CATEGORY_MAP.map(row => (
                    <tr key={row.category} data-category={row.category}>
                      <td>{row.category}</td>
                      <td>{row.count}</td>
                      <td>{row.causalityGroups.join(' / ')}</td>
                      <td>
                        <ul>{row.points.map((point, i) => <li key={i}>{point}</li>)}</ul>
                      </td>
                      <td>{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>

        <details className="tle5-topic" open data-f2b="stage6-topic" data-topic-id="6.2">
          <summary className="tle5-topic-summary">
            <span className="tle5-topic-num">6.2</span>
            <span className="tle5-topic-title">理想模型与真实实验</span>
          </summary>
          <TopicBody topicId="6.2" onJumpToStage={onJumpToStage} />
          <div className="tle6-boundary" data-f2b="ideal-boundary">{IDEAL_BOUNDARY_NOTICE}</div>
        </details>

        <details className="tle5-topic" open data-f2b="stage6-topic" data-topic-id="6.3">
          <summary className="tle5-topic-summary">
            <span className="tle5-topic-num">6.3</span>
            <span className="tle5-topic-title">实验安全</span>
          </summary>
          <TopicBody topicId="6.3" onJumpToStage={onJumpToStage} />
          <div className="tle6-block" data-f2b="pending-verification">
            <h3>设备参数待核实提示（不推广为通用标准）</h3>
            <ul>
              {PENDING_VERIFICATION_ITEMS.map(item => (
                <li key={item.id} data-pending-id={item.id}>
                  <strong>{item.id}</strong>：{item.item}
                  <span className="tle5-hint">（边界：{item.boundary}）</span>
                </li>
              ))}
            </ul>
          </div>
        </details>

        <details className="tle5-topic" open data-f2b="stage6-topic" data-topic-id="6.4">
          <summary className="tle5-topic-summary">
            <span className="tle5-topic-num">6.4</span>
            <span className="tle5-topic-title">十问证据链总结</span>
          </summary>
          <TopicBody topicId="6.4" onJumpToStage={onJumpToStage} />
          <div className="tle6-questions" data-f2b="ten-questions">
            <div className="tle6-questions-bar">
              <h3>观察 · 证据 · 解释 · 反思（十问，无答题与判分）</h3>
              <button
                type="button"
                className="tle5-btn"
                onClick={() => setExpandQuestions(prev => !prev)}
                data-f2b="toggle-all-questions"
              >
                {expandQuestions ? '收起全部证据链' : '展开全部证据链'}
              </button>
            </div>
            <ol>
              {TEN_QUESTIONS_EVIDENCE_CHAIN.map(item => (
                <li key={item.order} data-f2b="question" data-order={item.order}>
                  <details open={expandQuestions}>
                    <summary>
                      <span className="tle6-q-num">问 {item.order}</span> {item.question}
                    </summary>
                    <div className="tle6-q-body">
                      {item.evidenceChain.map((chain, i) => <p key={i}>{chain}</p>)}
                      <KnowledgeChips ids={item.relatedKnowledgeIds} />
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          </div>
          <div className="tle6-end-nav">
            <button
              type="button"
              className="tle5-btn tle5-btn-primary"
              onClick={() => onJumpToStage(4)}
              data-f2b="jump-stage4"
            >
              返回阶段四查看实验数据
            </button>
          </div>
        </details>
      </div>
    </section>
  )
}

export default StageSixSummary
