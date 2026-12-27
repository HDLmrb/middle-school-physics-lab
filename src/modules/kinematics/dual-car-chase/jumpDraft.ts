/**
 * 数字跳转输入框草稿规则（阶段 E）
 *
 * 设计边界：
 *  - sim.t 是唯一的仿真时钟；jumpDraft 仅保存用户正在编辑或刚同步的输入文本与校验提示；
 *  - 每帧渲染不改写草稿，避免播放推进覆盖用户正在输入的数字；
 *  - 参数、实验时长、预设、重置、单步、拖动时间轴、跳转与事件定位等显式操作
 *    同步草稿到当前仿真时间，杜绝「场景已归零但输入框仍显示旧时间」的误导。
 */

export interface JumpDraft {
  text: string
  error: string | null
  /** 用户正在聚焦编辑输入框；非每帧强制同步时保护其输入不被覆盖 */
  editing: boolean
}

/** 创建与仿真时刻 t 一致的初始草稿 */
export function createJumpDraft(t = 0, editing = false): JumpDraft {
  const safeT = Number.isFinite(t) && t >= 0 ? t : 0
  return { text: safeT.toFixed(2), error: null, editing }
}

/** 显式操作后的同步；用户正在编辑且非强制时不覆盖草稿 */
export function syncJumpDraft(
  draft: JumpDraft,
  t: number,
  options: { force?: boolean } = {},
): JumpDraft {
  if (draft.editing && !options.force) return draft
  const next = createJumpDraft(t, draft.editing)
  if (draft.text === next.text && draft.error === null) return draft
  return next
}

/** 用户输入变更：保留原始输入串，不补零、不自动修正，清除旧校验提示 */
export function editJumpDraft(draft: JumpDraft, text: string): JumpDraft {
  return { ...draft, text, error: null, editing: true }
}

/** 焦点状态切换：仅改变 editing 标记，不改写输入文本 */
export function setJumpEditing(draft: JumpDraft, editing: boolean): JumpDraft {
  if (draft.editing === editing) return draft
  return { ...draft, editing }
}

/** 每帧渲染保持草稿不变（与 sim.t 严格分离） */
export function keepJumpDraftOnFrame(_draft: JumpDraft): JumpDraft {
  return _draft
}

/** 保留原有合法数值与 0 ~ duration 越界校验 */
export function parseJumpTime(
  text: string,
  duration: number,
): { time: number } | { error: string } {
  const value = text.trim()
  if (value === '' || !/^[+-]?\d*\.?\d+$/.test(value)) {
    return { error: '请输入有效的时间数值' }
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0 || num > duration) {
    return { error: `时间范围 0 ~ ${duration} s` }
  }
  return { time: num }
}
