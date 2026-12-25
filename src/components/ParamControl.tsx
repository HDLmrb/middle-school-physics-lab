import { useEffect, useRef, useState } from 'react'

interface ParamControlProps {
  label: string
  symbol: string
  unit: string
  /** 当前已应用的参数值（滑块与图像都以它为准） */
  applied: number
  min: number
  max: number
  step: number
  decimals?: number
  accent: string
  /** 用户确认后统一应用 */
  onApply: (value: number) => void
}

type ParseResult =
  | { status: 'ok'; value: number }
  | { status: 'pending' }
  | { status: 'invalid'; message: string }

/** 校验输入内容：允许输入过程中的临时空值与未完成写法 */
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

export default function ParamControl({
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
}: ParamControlProps) {
  const [draft, setDraft] = useState(() => formatValue(applied, decimals))
  const [error, setError] = useState<string | null>(null)

  // 外部（预设 / 重置 / 滑块）改变已应用值时，同步输入框显示
  // 注意：只依赖 applied 变化，不能依赖 focused —— 否则失焦提交时的错误提示会被清除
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
      // 离开输入后恢复为已应用值，并给出提示
      setError(result.message)
      setDraft(formatValue(applied, decimals))
    } else {
      // 空值或未完成输入：恢复为已应用值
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
    <div className="param">
      <div className="param-head">
        <label className="param-label" htmlFor={`input-${symbol}`}>
          {label} <span className="param-symbol">{symbol}</span>
        </label>
        <span className="param-applied">
          当前 <strong style={{ color: accent }}>{formatValue(applied, decimals)}</strong> {unit}
        </span>
      </div>

      <div className="param-row">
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
        <div className="param-input-wrap">
          <input
            id={`input-${symbol}`}
            className={`param-input ${parsed.status === 'invalid' ? 'invalid' : ''}`}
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
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
            aria-label={`${label}数值输入`}
            aria-invalid={parsed.status === 'invalid'}
          />
          <span className="param-unit">{unit}</span>
          <button
            type="button"
            className={`param-apply ${dirty && parsed.status === 'ok' ? 'ready' : ''}`}
            onClick={commit}
            disabled={!dirty}
          >
            应用
          </button>
        </div>
      </div>

      <div className="param-bounds">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>

      {error && (
        <p className="param-error" role="alert">
          {error}
        </p>
      )}
      {!error && parsed.status === 'invalid' && (
        <p className="param-error" role="alert">
          {parsed.message}
        </p>
      )}
    </div>
  )
}
