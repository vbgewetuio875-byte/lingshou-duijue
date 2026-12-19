export const MOVE_PRESS_MS = 450

interface PressEvent {
  button?: number
  pointerId?: number
  currentTarget?: { setPointerCapture?: (id: number) => void }
  preventDefault: () => void
  stopPropagation: () => void
}

export interface MovePressHandlers {
  onPointerDown: (event: Pick<PressEvent, 'button' | 'pointerId' | 'currentTarget'>) => void
  onPointerUp: (event?: { preventDefault?: () => void }) => void
  onPointerCancel: () => void
  onClick: (event: Pick<PressEvent, 'preventDefault' | 'stopPropagation'>) => void
  onContextMenu: (event: Pick<PressEvent, 'preventDefault'>) => void
}

/**
 * 按住约 450ms 打开说明，松手时的点击不再当作使用。
 * 短按仍走 onUse。disabled 时不能使用，但长按仍能看说明。
 */
export function createMovePress(options: {
  onUse: () => void
  onInfo: () => void
  isDisabled?: () => boolean
  holdMs?: number
}): MovePressHandlers {
  const holdMs = options.holdMs ?? MOVE_PRESS_MS
  let timer: ReturnType<typeof setTimeout> | null = null
  let held = false

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  return {
    onPointerDown(event) {
      if (event.button !== undefined && event.button !== 0) return
      if (event.pointerId !== undefined) event.currentTarget?.setPointerCapture?.(event.pointerId)
      clearTimer()
      held = false
      timer = setTimeout(() => {
        timer = null
        held = true
        options.onInfo()
      }, holdMs)
    },
    onPointerUp(event) {
      if (held) event?.preventDefault?.()
      else clearTimer()
    },
    onPointerCancel() {
      clearTimer()
      held = false
    },
    onClick(event) {
      if (held) {
        event.preventDefault()
        event.stopPropagation()
        held = false
        return
      }
      if (options.isDisabled?.()) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      options.onUse()
    },
    onContextMenu(event) {
      event.preventDefault()
    },
  }
}
