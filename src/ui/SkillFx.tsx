import { fxFor } from '../../data/fx.ts'
import type { MoveData } from '../../data/moves.ts'
import type { Frame, SideId } from '../engine/model.ts'
import { moveFromLine } from './moveFx.ts'

export function SkillFx({
  frame,
  playerName,
  foeName,
  reduced,
}: {
  frame: Frame | undefined
  playerName: string
  foeName: string
  reduced: boolean
}) {
  if (!frame || reduced) return null
  const message = frame.message
  const move = moveFromLine(message)
  const actor = actorSide(message, playerName, foeName)
  const banner = bannerOf(message, frame)

  return (
    <div className="fx-layer" aria-hidden="true">
      {move && actor && <MoveBurst move={move} actor={actor} />}
      {banner && <div className={`banner ${banner.kind}`}>{banner.text}</div>}
      {message.includes('率先出手') && <div className="coin">天意</div>}
      {(message.includes('落到了自己身上') || message.includes('落到了对手身上')) && <div className="redirect" />}
      {message.includes('没有消失') && <div className="lock-seal">锁</div>}
      {message.includes('的反射！') && <div className="lock-seal reflect-seal">反</div>}
      {message.includes('的欺诈！') && <div className="coin">欺诈</div>}
      {message.includes('的神明！') && <div className="coin">神明</div>}
      {message.includes('挺住了') && <div className="lock-seal endure-seal">守</div>}
      {message.includes('月蝶之庇') && (
        <div className="butterflies">
          <i />
          <i />
          <i />
        </div>
      )}
      {message.includes('提高了') && <div className={`stat-arrow up ${frame.hintSide ?? ''}`}>▲</div>}
      {(message.includes('降低了') || message.includes('下降')) && (
        <div className={`stat-arrow down ${frame.hintSide ?? ''}`}>▼</div>
      )}
    </div>
  )
}

function MoveBurst({ move, actor }: { move: MoveData; actor: SideId }) {
  const fx = fxFor(move.type, move.fx)
  const selfAim = move.target === 'self' || move.target === 'ally' || move.target === 'allySide' || move.target === 'field'
  const aim = selfAim ? actor : actor === 'player' ? 'foe' : 'player'
  if (move.category === 'status') {
    return <div className={`aura ${aim} fx-${fx}`} />
  }
  if (move.category === 'physical') {
    return <div className={`impact fx-${fx} ${aim}`} />
  }
  return (
    <div className={`shot ${actor} fx-${fx}`}>
      {Array.from({ length: 7 }, (_, index) => (
        <i key={index} />
      ))}
    </div>
  )
}

function actorSide(message: string, playerName: string, foeName: string): SideId | null {
  if (!message.includes('使出了')) return null
  if (message.startsWith(playerName)) return 'player'
  if (message.startsWith(foeName)) return 'foe'
  return null
}

function bannerOf(message: string, frame: Frame): { text: string; kind: string } | null {
  if (message.includes('效果拔群')) return { text: '效果拔群', kind: 'super' }
  if (message.includes('效果不好')) return { text: '效果不好', kind: 'weak' }
  if (message.includes('没有效果')) return { text: '没有效果', kind: 'immune' }
  if (message.includes('要害') || frame.crit) return { text: '要害', kind: 'crit' }
  if (message.includes('使出了') && frame.message.includes('使出了')) {
    return null
  }
  return null
}

