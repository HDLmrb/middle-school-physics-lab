import { useEffect, useRef, useState } from 'react'
import type { CarParams } from '../physics'

interface CarParamControlProps {
  fieldId: string
  label: string
  symbol: string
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

/** 与单车模型 ParamControl 一致的草稿校验与提交逻辑 */
function parseDraft(text: string, min: number, max: number, decimals: number): ParseResult {
  const trimmed = text.trim()
  if (trimmed === '') return { status: 'pending' }
  if (/^[+-]?\.?$/.test(trimmed) || /^[+-]?\d+\.$/.test(trimmed)) return { status: 'pending' }
  if (!/^[+-]?\d*\.?\d+$/.test(trimmed)) return { status: 'invalid', message: '请输入有效数字' }
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return { status: 'invalid', message: '请输入有效数字' }
  if (value < min || value > max) return { status: 'invalid', message: `超出范围 ${min} ~ ${max}` }
  const factor = Math.pow(10, decimals)
  return { status: 'ok', value: Math.round(value * factor) / factor }
}

function formatValue(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)))
}

export default function CarParamControl({
  fieldId,
  label,
  symbol,
  unit,
  applied,
  min,
  max,
  step,
  decimals = 2,
  accent,
  onApply,
}: CarParamControlProps) {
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
      setError(result.message)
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
    <div className="dc-param">
      <div className="dc-param-head">
        <label className="dc-param-label" htmlFor={fieldId}>
          {label} <span className="dc-param-symbol">{symbol}</span>
        </label>
        <span className="dc-param-applied">
          当前 <strong style={{ color: accent }}>{formatValue(applied, decimals)}</strong> {unit}
        </span>
      </div>

      <div className="dc-param-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={applied}
          onChange={(e) => handleSlider(Number(e.target.value))}
          style={{ '--fill': `${percent}%`, '--accent': accent } as React.CSSProperties}
          aria-label={`${label}滑块`}
        />
        <div className="dc-param-input-wrap">
          <input
            id={fieldId}
            className={`dc-param-input ${parsed.status === 'invalid' ? 'invalid' : ''}`}
            type="text"
            inputMode="text"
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
          <span className="dc-param-unit">{unit}</span>
          <button
            type="button"
            className={`dc-param-apply ${dirty && parsed.status === 'ok' ? 'ready' : ''}`}
            onClick={commit}
            disabled={!dirty}
          >
            应用
          </button>
        </div>
      </div>

      <div className="dc-param-bounds">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>

      {error && (
        <p className="dc-param-error" role="alert">
          {error}
        </p>
      )}
      {!error && parsed.status === 'invalid' && (
        <p className="dc-param-error" role="alert">
          {parsed.message}
        </p>
      )}
    </div>
  )
}

export interface CarParamGroupProps {
  car: 'A' | 'B'
  color: string
  params: CarParams
  onChange: (patch: Partial<CarParams>) => void
}

/** A / B 车独立参数分组，颜色与场景、三张图像一致 */
export function CarParamGroup({ car, color, params, onChange }: CarParamGroupProps) {
  const id = car.toLowerCase()
  return (
    <div className={`dc-car-group dc-car-${id}`}>
      <div className="dc-car-group-head">
        <span className="dc-car-dot" style={{ background: color }} />
        <span className="dc-car-group-title">{car} 车参数</span>
      </div>
      <CarParamControl
        fieldId={`dc-input-${id}-x0`}
        label="初始位置"
        symbol="x₀"
        unit="m"
        applied={params.x0}
        min={-30}
        max={50}
        step={0.5}
        decimals={1}
        accent={color}
        onApply={(x0) => onChange({ x0 })}
      />
      <CarParamControl
        fieldId={`dc-input-${id}-v0`}
        label="初速度"
        symbol="v₀"
        unit="m/s"
        applied={params.v0}
        min={-20}
        max={30}
        step={0.1}
        decimals={1}
        accent={color}
        onApply={(v0) => onChange({ v0 })}
      />
      <CarParamControl
        fieldId={`dc-input-${id}-a`}
        label="加速度"
        symbol="a"
        unit="m/s²"
        applied={params.a}
        min={-10}
        max={10}
        step={0.1}
        decimals={1}
        accent={color}
        onApply={(a) => onChange({ a })}
      />
    </div>
  )
}
