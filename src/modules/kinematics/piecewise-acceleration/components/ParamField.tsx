import { useEffect, useRef, useState } from 'react'

interface ParamFieldProps {
  fieldId: string
  label: string
  symbol?: string
  unit: string
  applied: number
  min: number
  max: number
  step: number
  decimals?: number
  accent: string
  onApply: (value: number) => void
}

type ParseResult =
  | { status: 'ok'; value: number }
  | { status: 'pending' }
  | { status: 'invalid'; message: string }

/** 保留用户正在编辑的字符串，只校验完整数字与范围 */
function parseDraft(text: string, min: number, max: number, decimals: number): ParseResult {
  const trimmed = text.trim()
  if (trimmed === '') return { status: 'pending' }
  if (/^[+-]?\.?$/.test(trimmed) || /^[+-]?\d+\.$/.test(trimmed)) return { status: 'pending' }
  if (!/^[+-]?\d*\.?\d+$/.test(trimmed)) return { status: 'invalid', message: '请输入有效数字' }
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return { status: 'invalid', message: '请输入有效数字' }
  if (value < min || value > max) {
    return { status: 'invalid', message: `超出范围 ${min} ~ ${max}` }
  }
  const factor = Math.pow(10, decimals)
  return { status: 'ok', value: Math.round(value * factor) / factor }
}

function formatValue(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)))
}

export default function ParamField({
  fieldId,
  label,
  symbol,
  unit,
  applied,
  min,
  max,
  step,
  decimals = 1,
  accent,
  onApply,
}: ParamFieldProps) {
  const [draft, setDraft] = useState(() => formatValue(applied, decimals))
  const [error, setError] = useState<string | null>(null)
  const appliedRef = useRef(applied)

  useEffect(() => {
    if (appliedRef.current !== applied) {
      appliedRef.current = applied
      setDraft(formatValue(applied, decimals))
      setError(null)
    }
  }, [applied, decimals])

  const parsed = parseDraft(draft, min, max, decimals)
  const dirty = draft.trim() !== formatValue(applied, decimals)

  const commit = () => {
    const result = parseDraft(draft, min, max, decimals)
    if (result.status === 'ok') {
      setError(null)
      setDraft(formatValue(result.value, decimals))
      if (result.value !== applied) onApply(result.value)
    } else if (result.status === 'invalid') {
      setError(`${result.message}，已恢复为当前值 ${formatValue(applied, decimals)}`)
      setDraft(formatValue(applied, decimals))
    } else {
      setError('未输入数值，已恢复为当前值')
      setDraft(formatValue(applied, decimals))
    }
  }

  const handleSlider = (value: number) => {
    setError(null)
    setDraft(formatValue(value, decimals))
    if (value !== applied) onApply(value)
  }

  const percent = ((applied - min) / (max - min)) * 100

  return (
    <div className="pa-field">
      <div className="pa-field-head">
        <label className="pa-field-label" htmlFor={fieldId}>
          {label} {symbol && <span className="pa-field-symbol">{symbol}</span>}
        </label>
        <span className="pa-field-applied">
          当前 <strong style={{ color: accent }}>{formatValue(applied, decimals)}</strong> {unit}
        </span>
      </div>

      <div className="pa-field-row">
        <input
          className="pa-slider"
          type="range"
          min={min}
          max={max}
          step={step}
          value={applied}
          onChange={(e) => handleSlider(Number(e.target.value))}
          style={{ '--fill': `${percent}%`, '--accent': accent } as React.CSSProperties}
          aria-label={`${label}滑块`}
        />
        <div className="pa-input-wrap">
          <input
            id={fieldId}
            className={`pa-input ${parsed.status === 'invalid' ? 'invalid' : ''}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (error) setError(null)
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            aria-label={`${label}数值输入`}
            aria-invalid={parsed.status === 'invalid'}
          />
          <span className="pa-unit">{unit}</span>
          <button
            type="button"
            className={`pa-apply ${dirty && parsed.status === 'ok' ? 'ready' : ''}`}
            onClick={commit}
            disabled={!dirty}
          >
            应用
          </button>
        </div>
      </div>

      <div className="pa-bounds">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>

      {error && (
        <p className="pa-error" role="alert">
          {error}
        </p>
      )}
      {!error && parsed.status === 'invalid' && (
        <p className="pa-error" role="alert">
          {parsed.message}（范围 {min} ~ {max}）
        </p>
      )}
    </div>
  )
}
