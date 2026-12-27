import { PRESETS } from '../scenes'
import type { PresetId } from '../physics'

interface Props {
  active: PresetId
  onSelect: (id: PresetId) => void
}

export default function PresetBar({ active, onSelect }: Props) {
  return (
    <div className="mc-presets" role="group" aria-label="渡河预设情景">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`mc-preset-btn ${active === p.id ? 'active' : ''}`}
          aria-pressed={active === p.id}
          onClick={() => onSelect(p.id)}
        >
          <span className="mc-preset-name">{p.name}</span>
          <span className="mc-preset-desc">{p.desc}</span>
        </button>
      ))}
    </div>
  )
}
