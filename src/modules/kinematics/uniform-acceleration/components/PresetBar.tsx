import type { MotionParams } from '../physics'

export interface Preset {
  id: string
  name: string
  desc: string
  params: MotionParams
}

export const PRESETS: Preset[] = [
  {
    id: 'uniform',
    name: '匀速直线运动',
    desc: 'v₀ = 5 m/s，a = 0',
    params: { v0: 5, a: 0, duration: 5 },
  },
  {
    id: 'rest-accel',
    name: '从静止开始匀加速',
    desc: 'v₀ = 0，a = 2 m/s²',
    params: { v0: 0, a: 2, duration: 5 },
  },
  {
    id: 'accel',
    name: '有初速度的匀加速',
    desc: 'v₀ = 4 m/s，a = 1 m/s²',
    params: { v0: 4, a: 1, duration: 5 },
  },
  {
    id: 'decel',
    name: '匀减速直线运动',
    desc: 'v₀ = 10 m/s，a = −2 m/s²',
    params: { v0: 10, a: -2, duration: 4 },
  },
  {
    id: 'reverse',
    name: '减速至零后反向',
    desc: 'v₀ = 10 m/s，a = −2 m/s²，T = 8 s',
    params: { v0: 10, a: -2, duration: 8 },
  },
]

interface PresetBarProps {
  activeId: string | null
  onSelect: (preset: Preset) => void
}

export default function PresetBar({ activeId, onSelect }: PresetBarProps) {
  return (
    <div className="presets" role="group" aria-label="典型实验预设">
      <span className="presets-title">典型实验</span>
      {PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className={`preset-btn ${activeId === preset.id ? 'active' : ''}`}
          onClick={() => onSelect(preset)}
          title={preset.desc}
        >
          <span className="preset-name">{preset.name}</span>
          <span className="preset-desc">{preset.desc}</span>
        </button>
      ))}
    </div>
  )
}
