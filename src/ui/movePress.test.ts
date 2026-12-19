import { afterEach, describe, expect, it, vi } from 'vitest'
import { moves } from '../../data/moves.ts'
import { moveById } from '../../data/moves.ts'
import { moveDescription } from '../engine/moveText.ts'
import { createMovePress, MOVE_PRESS_MS } from './movePress.ts'

function click() {
  return { prevented: false, stopped: false, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true } }
}

describe('长按招式', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('按住 450ms 只打开说明，不会使用招式', () => {
    vi.useFakeTimers()
    let used = 0
    let info = 0
    const press = createMovePress({
      onUse: () => {
        used += 1
      },
      onInfo: () => {
        info += 1
      },
    })
    press.onPointerDown({})
    vi.advanceTimersByTime(MOVE_PRESS_MS)
    expect(info).toBe(1)
    expect(used).toBe(0)
    press.onPointerUp()
    const event = click()
    press.onClick(event)
    expect(used).toBe(0)
    expect(info).toBe(1)
    expect(event.stopped).toBe(true)
  })

  it('短按仍然使用招式', () => {
    vi.useFakeTimers()
    let used = 0
    let info = 0
    const press = createMovePress({
      onUse: () => {
        used += 1
      },
      onInfo: () => {
        info += 1
      },
    })
    press.onPointerDown({})
    vi.advanceTimersByTime(MOVE_PRESS_MS - 1)
    press.onPointerUp()
    press.onClick(click())
    expect(used).toBe(1)
    expect(info).toBe(0)
  })

  it('不能使用时，长按仍能看说明', () => {
    vi.useFakeTimers()
    let used = 0
    let info = 0
    const press = createMovePress({
      onUse: () => {
        used += 1
      },
      onInfo: () => {
        info += 1
      },
      isDisabled: () => true,
    })
    press.onPointerDown({})
    vi.advanceTimersByTime(MOVE_PRESS_MS)
    press.onPointerUp()
    press.onClick(click())
    expect(info).toBe(1)
    expect(used).toBe(0)
  })

  it('每招都有说明，占位文案会按效果补上', () => {
    for (const move of moves) {
      const text = moveDescription(move)
      expect(text.startsWith('占位')).toBe(false)
      expect(text.length).toBeGreaterThan(0)
    }
    expect(moveDescription(moveById('poisonfang')!)).toContain('30%')
    expect(moveDescription(moveById('poisonfang')!)).toContain('中毒')
    expect(moveDescription(moveById('liekiss')!)).toContain('混乱')
    expect(moveDescription(moveById('shadebite')!)).not.toContain('占位')
  })
})
