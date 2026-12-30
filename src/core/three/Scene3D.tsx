import { useEffect, useRef } from 'react'
import { createThreeStage } from './stage'
import type { ThreeStage } from './stage'
import type { StageOptions } from './types'

interface Scene3DProps {
  onStageReady?: (stage: ThreeStage | null) => void
  options?: StageOptions
  className?: string
  ariaLabel?: string
}

/** React 场景容器：负责挂载/卸载与 WebGL 资源生命周期 */
export default function Scene3D({
  onStageReady,
  options,
  className,
  ariaLabel = '三维物理实验场景',
}: Scene3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const readyRef = useRef(onStageReady)
  const optionsRef = useRef(options)

  useEffect(() => {
    readyRef.current = onStageReady
    optionsRef.current = options
  }, [onStageReady, options])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let stage: ThreeStage | null = null
    try {
      stage = createThreeStage(host, optionsRef.current)
      readyRef.current?.(stage)
    } catch (error) {
      host.setAttribute('data-three-error', error instanceof Error ? error.message : String(error))
    }
    return () => {
      readyRef.current?.(null)
      stage?.dispose()
    }
  }, [])

  return (
    <div
      ref={hostRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
      data-three-host="true"
    />
  )
}
