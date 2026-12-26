/**
 * 阶段 E1 —— 学生读数录入（仅本地交互状态）
 * 保存键入原文字符串，不自动补零、不改写有效数字、不预填理论值。
 */

interface Props {
  targetIndex: number | null
  draft: string
  onDraftChange: (value: string) => void
  onConfirm: () => void
  savedRaw: Record<number, string>
  onReturnTo: (index: number) => void
  feedback: { message: string; error: boolean } | null
}

export function ReadingInput({
  targetIndex,
  draft,
  onDraftChange,
  onConfirm,
  savedRaw,
  onReturnTo,
  feedback,
}: Props) {
  const savedEntries = Object.entries(savedRaw)
    .map(([k, v]) => ({ index: Number(k), raw: v }))
    .sort((a, b) => a.index - b.index)

  return (
    <div className="te-input-block">
      <div className="te-sec-head">
        <strong>自行估读并录入读数</strong>
        <span className="te-hint">单位 cm · 建议精确到 0.01 cm</span>
      </div>
      <div className="te-input-row">
        <label className="te-input-label" htmlFor="te-reading-input">
          {targetIndex === null ? '请先选择计数点' : `p${targetIndex} 的读数`}
        </label>
        <input
          id="te-reading-input"
          className="te-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="例如 12.50"
          value={draft}
          disabled={targetIndex === null}
          onChange={e => onDraftChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && targetIndex !== null) onConfirm()
          }}
          data-e1="reading-input"
        />
        <span className="te-input-unit">cm</span>
        <button
          type="button"
          className="te-btn te-btn-primary"
          disabled={targetIndex === null}
          onClick={onConfirm}
          data-e1="confirm-reading"
        >
          确认读数
        </button>
      </div>
      <p className="te-hint">
        输入框初始为空，系统不会显示或自动填入目标点的精确读数；
        你输入 12.5 与 12.50 会按原文分别保留，不会自动补零。
      </p>
      {feedback && (
        <div
          className={feedback.error ? 'te-feedback te-feedback-error' : 'te-feedback'}
          role={feedback.error ? 'alert' : 'status'}
          data-e1="reading-feedback"
        >
          {feedback.message}
        </div>
      )}
      <div className="te-saved" data-e1="saved-readings">
        <strong>本次已录入（原文保留）</strong>
        {savedEntries.length === 0 ? (
          <p className="te-hint">暂无读数。可按任意顺序选择 p₁–p₁₀ 测量，也可返回重测。</p>
        ) : (
          <div className="te-saved-list">
            {savedEntries.map(entry => (
              <button
                key={entry.index}
                type="button"
                className="te-saved-item"
                onClick={() => onReturnTo(entry.index)}
                data-e1="saved-item"
                data-count-index={entry.index}
              >
                p{entry.index} = {entry.raw} cm
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
