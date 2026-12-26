/**
 * 阶段 F2c —— 知识地图主工作区（与实验工作区平级）
 *
 * 仅消费 F2a 冻结知识数据，不持有测量状态、不写入学生读数、
 * 不记录学习进度或浏览次数；实验阶段跳转交由 F1 受控回调执行。
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { KNOWLEDGE_EDGES, KNOWLEDGE_NODES, KNOWLEDGE_TOPICS } from '../knowledge/knowledgeGraphData'
import type {
  ImplementationStatus,
  KnowledgeNodeId,
  KnowledgeStage,
  KnowledgeTopic,
} from '../knowledge/types'
import { KnowledgeDetailPanel } from './KnowledgeDetailPanel'
import { KnowledgeGraphDesktop } from './KnowledgeGraphDesktop'
import { KnowledgeTreeMobile } from './KnowledgeTreeMobile'
import {
  NODE_BY_ID,
  STATUS_LABEL,
  filterNodes,
  relationCounts,
  statusCounts,
} from './knowledgeView'
import './knowledge.css'

type ViewportMode = 'desktop' | 'tablet' | 'mobile'

interface Props {
  readonly experimentFinished: boolean
  readonly onJumpToStage: (stage: KnowledgeStage) => void
}

function detectMode(): ViewportMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'desktop'
  if (window.matchMedia('(min-width: 1025px)').matches) return 'desktop'
  if (window.matchMedia('(max-width: 720px)').matches) return 'mobile'
  return 'tablet'
}

const ALL_TOPICS: readonly KnowledgeTopic[] = KNOWLEDGE_TOPICS.map(t => t.id)
const ALL_STATUSES: readonly ImplementationStatus[] = [
  'implemented', 'partial', 'unimplemented', 'card', 'not-planned', 'pending-verification',
]

export function KnowledgeMapWorkspace({ experimentFinished, onJumpToStage }: Props) {
  const [mode, setMode] = useState<ViewportMode>(detectMode)
  const [query, setQuery] = useState('')
  const [topicFilter, setTopicFilter] = useState<KnowledgeTopic | 'ALL'>('ALL')
  const [statusFilter, setStatusFilter] = useState<ImplementationStatus | 'ALL'>('ALL')
  const [selectedId, setSelectedId] = useState<KnowledgeNodeId | null>(null)
  const [expandedTopics, setExpandedTopics] = useState<ReadonlySet<KnowledgeTopic>>(
    () => new Set(ALL_TOPICS),
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const rootRef = useRef<HTMLElement | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const restoreFocusPendingRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const desktop = window.matchMedia('(min-width: 1025px)')
    const mobile = window.matchMedia('(max-width: 720px)')
    const update = () => setMode(detectMode())
    desktop.addEventListener('change', update)
    mobile.addEventListener('change', update)
    return () => {
      desktop.removeEventListener('change', update)
      mobile.removeEventListener('change', update)
    }
  }, [])

  const visibleNodes = useMemo(
    () => filterNodes({ query, topic: topicFilter, status: statusFilter }),
    [query, topicFilter, statusFilter],
  )
  const selected = selectedId ? NODE_BY_ID.get(selectedId) ?? null : null
  const hasFilter = query.trim() !== '' || topicFilter !== 'ALL' || statusFilter !== 'ALL'

  const selectNode = (id: KnowledgeNodeId) => {
    const node = NODE_BY_ID.get(id)
    if (!node) return
    // 抽屉展开过程中，只记录外部真实触发控件；抽屉内逐跳浏览不覆盖该触发位置。
    if (mode !== 'desktop' && typeof document !== 'undefined') {
      const active = document.activeElement
      if (
        active instanceof HTMLElement
        && active !== document.body
        && !active.closest('[data-f2c="detail-drawer"]')
      ) {
        returnFocusRef.current = active
      }
    }
    setSelectedId(id)
    setExpandedTopics(prev => {
      if (prev.has(node.topic)) return prev
      const next = new Set(prev)
      next.add(node.topic)
      return next
    })
    if (mode !== 'desktop') setDrawerOpen(true)
  }

  const closeDrawer = () => {
    restoreFocusPendingRef.current = true
    setDrawerOpen(false)
  }

  // 在抽屉 DOM 卸载提交后恢复焦点，不使用固定延时猜测更新时机。
  useLayoutEffect(() => {
    if (drawerOpen || !restoreFocusPendingRef.current) return
    restoreFocusPendingRef.current = false
    const root = rootRef.current
    if (!root) return
    const isUsable = (el: HTMLElement | null): el is HTMLElement => {
      if (!el || !root.contains(el) || el.closest('[data-f2c="detail-drawer"]')) return false
      if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false
      if (typeof window !== 'undefined') {
        const style = window.getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden') return false
      }
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }
    const saved = returnFocusRef.current
    returnFocusRef.current = null
    let target = isUsable(saved) ? saved : null
    if (!target && selectedId) {
      target = root.querySelector<HTMLElement>(`[data-f2c="node-card"][data-node-id="${selectedId}"]`)
    }
    if (!target) target = root.querySelector<HTMLElement>('[data-f2c="locate-result"]')
    if (!target) target = root.querySelector<HTMLElement>('[data-f2c="back-to-workspace"]')
    if (isUsable(target)) target.focus()
  }, [drawerOpen, selectedId])

  const toggleTopic = (topic: KnowledgeTopic) => {
    setExpandedTopics(prev => {
      const next = new Set(prev)
      if (next.has(topic)) next.delete(topic)
      else next.add(topic)
      return next
    })
  }

  const clearFilters = () => {
    setQuery('')
    setTopicFilter('ALL')
    setStatusFilter('ALL')
    setNotice('')
  }

  const locateFirstResult = () => {
    if (visibleNodes.length === 0) {
      setNotice('没有符合搜索或筛选条件的知识点，请清除条件后重试。')
      return
    }
    setNotice('')
    selectNode(visibleNodes[0].id)
  }

  const counts = statusCounts()
  const rels = relationCounts()

  return (
    <main className="tlm-root" data-f2c="knowledge-map" ref={rootRef}>
      <header className="tlm-head">
        <div>
          <p className="tlm-eyebrow">打点计时器知识地图 · 知识浏览</p>
          <h2>打点计时器知识地图</h2>
          <p className="tlm-hint">
            按主题与关系浏览 {KNOWLEDGE_NODES.length} 个知识点、{KNOWLEDGE_EDGES.length} 条关系；
            学习先后关系不限制实验操作。
          </p>
        </div>
        <button
          type="button"
          className="tlm-btn"
          onClick={() => onJumpToStage(experimentFinished ? 4 : 3)}
          data-f2c="back-to-workspace"
        >
          返回实验工作区
        </button>
      </header>

      <section className="tlm-toolbar" aria-label="知识搜索与筛选" data-f2c="toolbar">
        <label className="tlm-field">
          <span>按名称或 ID 搜索</span>
          <input
            type="search"
            value={query}
            onChange={e => { setQuery(e.target.value); setNotice('') }}
            placeholder="例如：周期 / KM-04-06 / 04-06"
            data-f2c="search-input"
          />
        </label>
        <label className="tlm-field">
          <span>主题筛选</span>
          <select
            value={topicFilter}
            onChange={e => setTopicFilter(e.target.value as KnowledgeTopic | 'ALL')}
            data-f2c="topic-filter"
          >
            <option value="ALL">全部八主题</option>
            {KNOWLEDGE_TOPICS.map(topic => (
              <option key={topic.id} value={topic.id}>{topic.id} {topic.label}</option>
            ))}
          </select>
        </label>
        <label className="tlm-field">
          <span>实现状态筛选</span>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as ImplementationStatus | 'ALL')}
            data-f2c="status-filter"
          >
            <option value="ALL">全部状态</option>
            {ALL_STATUSES.map(status => (
              <option key={status} value={status}>{STATUS_LABEL[status]}（{counts[status] ?? 0}）</option>
            ))}
          </select>
        </label>
        <div className="tlm-toolbar-actions">
          <button type="button" className="tlm-btn" onClick={locateFirstResult} data-f2c="locate-result">
            定位结果
          </button>
          <button
            type="button"
            className="tlm-btn"
            onClick={clearFilters}
            disabled={!hasFilter}
            data-f2c="clear-filters"
          >
            清除搜索与筛选
          </button>
        </div>
      </section>

      <div className="tlm-summary" data-f2c="summary">
        <span>显示 {visibleNodes.length} / {KNOWLEDGE_NODES.length} 条</span>
        <span>关系 {rels.prerequisite} 前置 · {rels.derives} 推导 · {rels.applies} 应用 · {rels.contrasts} 对比 · {rels.procedure} 操作</span>
        <span>实现：完整 {counts.implemented} / 部分 {counts.partial} / 未实现 {counts.unimplemented} / 卡片 {counts.card} / 不做 {counts['not-planned']}</span>
      </div>
      {notice && <p className="tlm-notice" role="status" data-f2c="notice">{notice}</p>}

      {mode === 'desktop' ? (
        <div className="tlm-desktop-layout" data-f2c="layout-desktop">
          <div className="tlm-desktop-main">
            <KnowledgeGraphDesktop
              selected={selected}
              visibleNodes={visibleNodes}
              onSelectNode={selectNode}
            />
          </div>
          <aside className="tlm-desktop-detail" data-f2c="detail-column">
            <KnowledgeDetailPanel
              node={selected}
              experimentFinished={experimentFinished}
              onSelectNode={selectNode}
              onJumpToStage={onJumpToStage}
            />
          </aside>
        </div>
      ) : (
        <>
          <KnowledgeTreeMobile
            mode={mode}
            visibleNodes={visibleNodes}
            expandedTopics={expandedTopics}
            onToggleTopic={toggleTopic}
            selected={selected}
            onSelectNode={selectNode}
          />
          {drawerOpen && selected && (
            <section className="tlm-drawer" aria-label="知识节点详情" data-f2c="detail-drawer">
              <KnowledgeDetailPanel
                node={selected}
                experimentFinished={experimentFinished}
                onSelectNode={selectNode}
                onJumpToStage={onJumpToStage}
                onClose={closeDrawer}
                variant="drawer"
              />
            </section>
          )}
        </>
      )}
    </main>
  )
}

export default KnowledgeMapWorkspace
