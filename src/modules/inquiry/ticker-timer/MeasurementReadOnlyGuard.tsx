/**
 * 阶段 F2b —— M1 测量数据只读保护适配层
 *
 * 不持有测量状态、不调用 useMeasurementData()、不修改阶段 C/E1/E2/E3 源码。
 * 在阶段五、六对唯一常驻的 E3Controller 内学生写入子树 [data-e2="e2-app"]
 * 施加原生 inert + 视觉隐藏（保尺寸方案 B）+ 用户事件捕获阻断 + 焦点撤离；
 * 同时只读观察 [data-e3="confirmed-count"]，为无实测数据分支提供依据。
 */

import { useLayoutEffect, useRef, type ReactNode } from 'react'

const EDITABLE_ROOT = '[data-e2="e2-app"]'
const CONFIRMED_COUNT = '[data-e3="confirmed-count"]'
const USER_EVENTS = [
  'click',
  'pointerdown',
  'pointerup',
  'mousedown',
  'touchstart',
  'keydown',
  'keyup',
  'keypress',
  'input',
  'change',
  'submit',
  'focusin',
] as const

interface Props {
  readonly locked: boolean
  readonly onConfirmedCountChange?: (count: number) => void
  readonly children: ReactNode
}

function releaseLock(editable: HTMLElement | null) {
  if (!editable) return
  editable.removeAttribute('inert')
  editable.removeAttribute('aria-hidden')
  editable.removeAttribute('data-tlw-readonly')
}

export function MeasurementReadOnlyGuard({ locked, onConfirmedCountChange, children }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return

    let editable: HTMLElement | null = null

    const syncLock = () => {
      editable = host.querySelector<HTMLElement>(EDITABLE_ROOT)
      if (!editable) return
      if (locked) {
        editable.setAttribute('inert', '')
        editable.setAttribute('aria-hidden', 'true')
        editable.setAttribute('data-tlw-readonly', 'locked')
        const active = document.activeElement
        if (active instanceof HTMLElement && editable.contains(active)) active.blur()
      } else {
        releaseLock(editable)
      }
    }

    const readConfirmedCount = () => {
      const text = host.querySelector(CONFIRMED_COUNT)?.textContent ?? ''
      const match = text.match(/已确认\s*(\d+)\s*\/\s*10/)
      onConfirmedCountChange?.(match ? Number(match[1]) : 0)
    }

    syncLock()
    readConfirmedCount()

    const observer = new MutationObserver(() => {
      syncLock()
      readConfirmedCount()
    })
    observer.observe(host, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-e2', 'data-e3'],
    })

    /**
     * inert 阻断浏览器级用户交互，但不能保证阻断程序化派发的 DOM 用户型事件
     * （如 element.click() 可经 React 委托改变 activeIndex）。
     * 这里在捕获阶段补一道最小保护：锁定期间阻断发往学生写入子树的
     * click/pointer/key/input/change/submit/focusin 等 DOM 事件；
     * 测量链内部程序状态更新不派发此类事件，故不受影响。
     */
    const blockEditableEvent = (event: Event) => {
      if (!locked) return
      const target = event.target
      if (target instanceof Node && editable?.contains(target)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    for (const type of USER_EVENTS) host.addEventListener(type, blockEditableEvent, true)

    return () => {
      observer.disconnect()
      for (const type of USER_EVENTS) host.removeEventListener(type, blockEditableEvent, true)
      releaseLock(editable)
    }
  }, [locked, onConfirmedCountChange])

  return (
    <div
      ref={hostRef}
      className={`tlw-guard ${locked ? 'tlw-guard-locked' : ''}`}
      data-tlw="measurement-guard"
      data-tlw-readonly={locked ? 'locked' : 'unlocked'}
    >
      {children}
    </div>
  )
}

export default MeasurementReadOnlyGuard
