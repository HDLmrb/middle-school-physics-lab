import { useState, type CSSProperties } from 'react'

interface Props {
  label: string
  symbol: string
  unit: string
  value: number
  min: number
  max: number
  step: number
  decimals: number
  accent: string
  disabled?: boolean
  hint?: string
  onApply: (value: number) => void
  onUnlockAngle?: () => void
}

export default function ParamField({
  label,
  symbol,
  unit,
  value,
  min,
  max,
  step,
  decimals,
  accent,
  disabled = false,
  hint,
  onApply,
  onUnlockAngle,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value.toFixed(decimals))
  const [error, setError] = useState<string | null>(null)
  const display = editing ? draft : value.toFixed(decimals)

  const commitDraft = (input: string) => {
    const num = Number(input)
    if (input.trim() === '' || !Number.isFinite(num) || num < min || num > max) {
      setError(`请输入 ${min} ~ ${max} ${unit}`)
      return
    }
    setError(null)
    onApply(num)
  }

  const fill = `${((value - min) / (max - min || 1)) * 100}%`

  return (
    <div className="mc-param" data-mc-param={symbol}>
      <div className="mc-param-head">
        <span className="mc-param-label">
          {label} <span className="mc-param-symbol">{symbol}</span>
        </span>
        <span className="mc-param-applied">
          <strong>{value.toFixed(decimals)}</strong> {unit}
        </span>
      </div>
      <div className="mc-param-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={`${label}滑块`}
          style={{ '--accent': accent, '--fill': fill } as CSSProperties}
          onChange={(e) => {
            setError(null)
            onApply(Number(e.target.value))
          }}
        />
        <div className="mc-param-input-wrap">
          <input
            className={`mc-param-input ${error ? 'invalid' : ''}`}
            type="number"
            min={min}
            max={max}
            step={step}
            value={display}
            disabled={disabled}
            aria-label={`${label}数值输入`}
            onFocus={() => {
              setEditing(true)
              setDraft(value.toFixed(decimals))
            }}
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
            }}
            onBlur={() => {
              setEditing(false)
              commitDraft(draft)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditing(false)
                commitDraft(draft)
                e.currentTarget.blur()
              }
            }}
          />
          <span className="mc-param-unit">{unit}</span>
        </div>
      </div>
      <div className="mc-param-bounds">
        <span>{min}</span>
        <span>{hint ?? ''}</span>
        <span>{max}</span>
      </div>
      {disabled && onUnlockAngle && (
        <button type="button" className="mc-link-btn" onClick={onUnlockAngle}>
          手动调节船头角度 → 进入自由调节
        </button>
      )}
      {error && <p className="mc-param-error" role="alert">{error}</p>}
    </div>
  )
}
