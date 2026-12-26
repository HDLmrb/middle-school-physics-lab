/**
 * 阶段 F1 —— 统一实验工作区与六阶段导航
 *
 * 平级入口：实验工作区 / 知识地图（F2c 正式接入，移除待开发占位）。
 * 工作区内部六阶段导航；阶段 D 适配层与唯一一份 E3Controller 全程常驻挂载，
 * 仅通过保尺寸隐藏切换显示，确保实验操作与测量分析状态跨阶段、跨工作区不丢失。
 */

import { useCallback, useState } from 'react'
import { DEVICE_GUIDES, IDEAL_BOUNDARY_NOTICE } from './apparatus'
import { DExperimentAdapter, type DExperimentSnapshot, type WorkspaceStage } from './DExperimentAdapter'
import type { KnowledgeStage } from './knowledge/types'
import { KnowledgeMapWorkspace } from './knowledgeMap/KnowledgeMapWorkspace'
import { E1_PARAMS } from './measurement/geometry'
import E3Controller from './measurement/components/E3Controller'
import { MeasurementReadOnlyGuard } from './MeasurementReadOnlyGuard'
import { StageFiveExplore } from './StageFiveExplore'
import { StageSixSummary } from './StageSixSummary'
import './workspace.css'

type TopEntry = 'workspace' | 'knowledge-map'

const STAGES: readonly {
  id: WorkspaceStage
  title: string
  goal: string
  hint: string
}[] = [
  {
    id: 1,
    title: '认识实验与器材',
    goal: '认识打点计时器与全套实验器材，了解用途与连接关系。',
    hint: '点击装置或器材名称查看用途、原理与连接关系。',
  },
  {
    id: 2,
    title: '器材选择与装置搭建',
    goal: '按必要顺序完成装置搭建并检查连接。',
    hint: '按步骤依次点击完成；必要步骤不可跳过。',
  },
  {
    id: 3,
    title: '实验操作流程',
    goal: '选择设备与交流电源，完成实验前检查、按顺序操作并取得纸带。',
    hint: '先启动计时器再释放小车；实验结束后可进入纸带测量。',
  },
  {
    id: 4,
    title: '纸带测量与数据处理',
    goal: '选择计数点、对齐刻度尺并自行估读，查看数据整理、图像与拟合结果。',
    hint: '已确认读数可按原文重测；结果与图像联动展示。',
  },
  {
    id: 5,
    title: '现象与规律探索',
    goal: '结合纸带点迹与本次测量的数据和 v-t 图像，归纳速度与加速度的变化规律。',
    hint: '本阶段查看阶段四的测量结果与图像，不修改已有读数；尚无已确认读数时，仅显示理论说明与学习内容。',
  },
  {
    id: 6,
    title: '误差、安全与总结',
    goal: '按 A/B/C 因果分组归因误差，梳理实验安全与十问证据链。',
    hint: '本阶段不作评分；尚无实测数据时，仅显示知识总结与证据不足提示。',
  },
]

const INITIAL_D_STATUS: DExperimentSnapshot = {
  finished: false,
  device: null,
  powerType: null,
  completedOperations: [],
  phase: 'apparatus',
}

export function TickerLabWorkspace() {
  const [entry, setEntry] = useState<TopEntry>('workspace')
  const [stage, setStage] = useState<WorkspaceStage>(1)
  const [dStatus, setDStatus] = useState<DExperimentSnapshot>(INITIAL_D_STATUS)
  const [confirmedCount, setConfirmedCount] = useState(0)

  const onConfirmedCountChange = useCallback((count: number) => {
    setConfirmedCount(prev => (prev === count ? prev : count))
  }, [])
  const onJumpToStage = useCallback((target: KnowledgeStage) => {
    setStage(target)
  }, [])

  /** F2c：知识地图受控跳转；返回工作区并遵守既有阶段四门禁，不改变 D/E 状态 */
  const onJumpFromKnowledgeMap = useCallback((target: KnowledgeStage) => {
    if (target === 4 && !dStatus.finished) {
      setEntry('workspace')
      setStage(3)
      return
    }
    setEntry('workspace')
    setStage(target)
  }, [dStatus.finished])

  const onSnapshot = useCallback((snapshot: DExperimentSnapshot) => {
    setDStatus(prev =>
      prev.finished === snapshot.finished
      && prev.device === snapshot.device
      && prev.powerType === snapshot.powerType
      && prev.phase === snapshot.phase
      && prev.completedOperations.length === snapshot.completedOperations.length
      && prev.completedOperations.every((v, i) => v === snapshot.completedOperations[i])
        ? prev
        : snapshot,
    )
  }, [])

  const enterMeasurement = useCallback(() => {
    if (dStatus.finished) setStage(4)
  }, [dStatus.finished])

  const current = STAGES[stage - 1]
  const measurementUnlocked = dStatus.finished
  const readyForEvidence = measurementUnlocked && confirmedCount > 0
  const measurementReadOnly = stage !== 4 || entry !== 'workspace'
  const showMeasurement = stage === 4 || ((stage === 5 || stage === 6) && readyForEvidence)
  const deviceName = dStatus.device ? DEVICE_GUIDES[dStatus.device].name : '未选择'

  return (
    <div className="tlw-root" data-tlw="root">
      <header className="tlw-topbar">
        <div>
          <p className="tlw-eyebrow">中学科学互动实验室 · 打点计时器实验</p>
          <h1 className="tlw-title">打点计时器虚拟实验</h1>
        </div>
        <nav className="tlw-entries" aria-label="模块入口">
          <button
            type="button"
            className={`tlw-entry ${entry === 'workspace' ? 'tlw-entry-active' : ''}`}
            aria-current={entry === 'workspace' ? 'page' : undefined}
            onClick={() => setEntry('workspace')}
            data-tlw-entry="workspace"
          >
            实验工作区
          </button>
          <button
            type="button"
            className={`tlw-entry ${entry === 'knowledge-map' ? 'tlw-entry-active' : ''}`}
            aria-current={entry === 'knowledge-map' ? 'page' : undefined}
            onClick={() => setEntry('knowledge-map')}
            data-tlw-entry="knowledge-map"
          >
            知识地图
          </button>
        </nav>
      </header>

        <div
          className={`tlw-layout ${entry === 'workspace' ? '' : 'tlw-workspace-hidden'}`}
          aria-hidden={entry !== 'workspace'}
          inert={entry !== 'workspace'}
          data-tlw="layout"
        >
          <aside className="tlw-sidebar" aria-label="实验阶段导航">
            <p className="tlw-nav-title">实验阶段</p>
            <ol className="tlw-nav-list">
              {STAGES.map(item => {
                const locked = item.id === 4 && !measurementUnlocked
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`tlw-nav-btn ${stage === item.id ? 'tlw-nav-btn-active' : ''}`}
                      aria-current={stage === item.id ? 'step' : undefined}
                      disabled={locked}
                      onClick={() => setStage(item.id)}
                      data-tlw-stage-btn={item.id}
                    >
                      <span className="tlw-nav-num">{item.id}</span>
                      <span className="tlw-nav-label">{item.title}</span>
                    </button>
                    {locked && (
                      <p className="tlw-nav-lock">完成实验操作并取下纸带后开放</p>
                    )}
                  </li>
                )
              })}
            </ol>
          </aside>

          <main className="tlw-main">
            <div className="tlw-stage-head">
              <h2 className="tlw-stage-title">第{stage}阶段：{current.title}</h2>
              <p className="tlw-stage-goal">{current.goal}</p>
              {stage === 4 && measurementUnlocked && (
                <div className="tlw-context" data-tlw="measurement-context">
                  已完成实验 · 设备：{deviceName} · 打点频率：{E1_PARAMS.frequencyHz} Hz ·
                  实验持续时间：{E1_PARAMS.duration.toFixed(2)} s
                </div>
              )}
            </div>

            <div className="tlw-stage-host" data-tlw="stage-host">
              <div
                className={`tlw-layer ${stage >= 1 && stage <= 3 ? '' : 'tlw-hidden'}`}
                aria-hidden={!(stage >= 1 && stage <= 3)}
                data-tlw-layer="d"
              >
                <DExperimentAdapter
                  stage={stage}
                  onSnapshot={onSnapshot}
                  onEnterMeasurement={enterMeasurement}
                />
              </div>

              <div
                className={`tlw-layer ${showMeasurement ? '' : 'tlw-hidden'}`}
                aria-hidden={!showMeasurement}
                data-tlw-layer="measurement"
                data-tlw-readonly={measurementReadOnly ? 'locked' : 'unlocked'}
              >
                <MeasurementReadOnlyGuard
                  locked={measurementReadOnly}
                  onConfirmedCountChange={onConfirmedCountChange}
                >
                  <E3Controller />
                </MeasurementReadOnlyGuard>
              </div>

              {stage === 5 && (
                <div className="tlw-layer" data-tlw-layer="stage5" data-tlw-readonly="locked">
                  <StageFiveExplore
                    readyForEvidence={readyForEvidence}
                    onJumpToStage={onJumpToStage}
                  />
                </div>
              )}
              {stage === 6 && (
                <div className="tlw-layer" data-tlw-layer="stage6" data-tlw-readonly="locked">
                  <StageSixSummary
                    readyForEvidence={readyForEvidence}
                    onJumpToStage={onJumpToStage}
                  />
                </div>
              )}
            </div>

            <nav className="tlw-step-nav" aria-label="阶段切换">
              <button
                type="button"
                className="tlw-btn"
                disabled={stage === 1}
                onClick={() => setStage(prev => (prev > 1 ? (prev - 1) as WorkspaceStage : prev))}
                data-tlw="prev-stage"
              >
                上一阶段
              </button>
              <button
                type="button"
                className="tlw-btn tlw-btn-primary"
                disabled={stage === 6 || (stage === 3 && !measurementUnlocked)}
                onClick={() => {
                  if (stage === 3 && measurementUnlocked) setStage(4)
                  else if (stage < 6) setStage((stage + 1) as WorkspaceStage)
                }}
                data-tlw="next-stage"
              >
                {stage === 3 && !measurementUnlocked ? '完成实验后进入测量' : '下一阶段'}
              </button>
            </nav>
          </main>

          <aside className="tlw-aside" aria-label="阶段提示">
            <div className="tlw-aside-card">
              <h3>本阶段目标</h3>
              <p>{current.goal}</p>
              <p className="tlw-hint">{current.hint}</p>
            </div>
            <div className="tlw-aside-card">
              <h3>实验状态</h3>
              <p>装置与操作：{dStatus.finished ? '已完成，纸带已取得' : '进行中'}</p>
              <p>测量入口：{measurementUnlocked ? '已开放' : '完成实验后开放'}</p>
              <p>学生测量证据：{readyForEvidence ? `已有 ${confirmedCount}/10 条已确认读数` : '暂无已确认读数'}</p>
            </div>
            <div className="tlw-aside-card">
              <h3>模型边界</h3>
              <p className="tlw-boundary">{IDEAL_BOUNDARY_NOTICE}</p>
            </div>
          </aside>
        </div>

        <div
          className={`tlw-km-host ${entry === 'knowledge-map' ? '' : 'tlw-workspace-hidden'}`}
          aria-hidden={entry !== 'knowledge-map'}
          inert={entry !== 'knowledge-map'}
          data-tlw="knowledge-map-host"
        >
          <KnowledgeMapWorkspace
            experimentFinished={measurementUnlocked}
            onJumpToStage={onJumpFromKnowledgeMap}
          />
        </div>
    </div>
  )
}

export default TickerLabWorkspace
