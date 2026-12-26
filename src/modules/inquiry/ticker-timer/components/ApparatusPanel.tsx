/** 阶段 D1 —— 实验器材认识 */

import { APPARATUS_BY_ID, APPARATUS_LIST, CONNECTION_SUMMARY } from '../apparatus'
import type { ApparatusId } from '../state'

interface Props {
  selected: ApparatusId | null
  onSelect: (id: ApparatusId) => void
}

export function ApparatusPanel({ selected, onSelect }: Props) {
  const info = selected ? APPARATUS_BY_ID[selected] : null

  return (
    <div className="tt-panel-grid">
      <div className="tt-card">
        <h2 className="tt-card-title">实验器材（点击查看详情）</h2>
        <div className="tt-chip-list" role="group" aria-label="实验器材列表">
          {APPARATUS_LIST.map(item => (
            <button
              key={item.id}
              type="button"
              className={`tt-chip ${selected === item.id ? 'tt-chip-active' : ''}`}
              aria-pressed={selected === item.id}
              onClick={() => onSelect(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        {info && (
          <div className="tt-detail" aria-live="polite">
            <h3>{info.name}</h3>
            <p><strong>用途：</strong>{info.purpose}</p>
            <p><strong>基本原理：</strong>{info.principle}</p>
            <p><strong>装置位置：</strong>{info.slot}</p>
            <p><strong>连接关系：</strong></p>
            <ul>
              {info.connections.map(c => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}
      </div>

      <div className="tt-card">
        <h2 className="tt-card-title">器材连接关系</h2>
        {CONNECTION_SUMMARY.map(item => (
          <div key={item.group} className="tt-connection">
            <h3>{item.group}</h3>
            <p className="tt-chain">{item.chain}</p>
            <p>{item.note}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
