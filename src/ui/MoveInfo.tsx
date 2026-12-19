import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { MoveData } from '../../data/moves.ts'
import { typeById } from '../../data/types.ts'
import { moveDescription } from '../engine/moveText.ts'
import { categoryLabel } from '../engine/text.ts'
import { createMovePress, type MovePressHandlers } from './movePress.ts'

/** 长按刚打开说明时，松手那一下不要把弹层关掉。 */
let ignoreBackdropUntil = 0

export function markMoveInfoOpened() {
  ignoreBackdropUntil = Date.now() + 500
}

export function useMovePress(onUse: () => void, onInfo: () => void, disabled = false): MovePressHandlers {
  const bag = useRef({ onUse, onInfo, disabled })
  bag.current = { onUse, onInfo, disabled }
  const press = useRef<MovePressHandlers | null>(null)
  if (!press.current) {
    press.current = createMovePress({
      onUse: () => bag.current.onUse(),
      onInfo: () => {
        markMoveInfoOpened()
        bag.current.onInfo()
      },
      isDisabled: () => bag.current.disabled,
    })
  }
  return press.current
}

export function MoveInfoSheet({
  move,
  pp,
  maxPp,
  priority = 0,
  note,
  onClose,
}: {
  move: MoveData
  pp: number
  maxPp: number
  priority?: number
  note?: string
  onClose: () => void
}) {
  const type = typeById(move.type)
  const power =
    move.category === 'status'
      ? '—'
      : move.effects.some((effect) => effect.kind === 'fixedDamage')
        ? '固定'
        : String(move.power)
  const accuracy = move.accuracy === null ? '必中' : String(move.accuracy)
  return (
    <div
      className="sheet-back"
      role="presentation"
      onClick={() => {
        if (Date.now() < ignoreBackdropUntil) return
        onClose()
      }}
    >
      <div className="sheet move-info" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={move.name}>
        <header className="sheet-head">
          <h2>{move.name}</h2>
          <button type="button" className="text-btn" onClick={onClose}>
            关闭
          </button>
        </header>
        <p className="chips tight">
          <i className="type-chip" style={{ background: type?.color ?? '#c4b8a5' }}>
            {type?.name ?? move.type}
          </i>
          <i className="badge">{categoryLabel[move.category]}</i>
          {move.exclusive && <i className="badge awaken">专属</i>}
        </p>
        <dl className="move-facts">
          <div>
            <dt>威力</dt>
            <dd>{power}</dd>
          </div>
          <div>
            <dt>命中</dt>
            <dd>{accuracy}</dd>
          </div>
          <div>
            <dt>PP</dt>
            <dd>
              {pp}/{maxPp}
            </dd>
          </div>
          {priority !== 0 && (
            <div>
              <dt>先制</dt>
              <dd>{priority > 0 ? `+${priority}` : priority}</dd>
            </div>
          )}
        </dl>
        <p>{moveDescription(move)}</p>
        {note && <p className="hint">{note}</p>}
      </div>
    </div>
  )
}

export function MoveHit({
  tag: Tag = 'div',
  className,
  move,
  pp,
  maxPp,
  priority = 0,
  disabled = false,
  onUse,
  note,
  children,
}: {
  tag?: 'div' | 'li' | 'button' | 'span'
  className?: string
  move: MoveData
  pp: number
  maxPp: number
  priority?: number
  disabled?: boolean
  onUse?: () => void
  note?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const press = useMovePress(() => onUse?.(), () => setOpen(true), disabled)
  const buttonProps = Tag === 'button' ? { type: 'button' as const } : {}
  const sheet = open
    ? createPortal(
        <MoveInfoSheet move={move} pp={pp} maxPp={maxPp} priority={priority} note={note} onClose={() => setOpen(false)} />,
        document.body,
      )
    : null
  return (
    <>
      <Tag className={className} {...buttonProps} {...press}>
        {children}
      </Tag>
      {sheet}
    </>
  )
}
