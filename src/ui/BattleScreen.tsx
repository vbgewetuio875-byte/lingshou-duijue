import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MoveCategory } from '../../data/moves.ts'
import { itemById } from '../../data/items.ts'
import { moveById, type MoveData } from '../../data/moves.ts'
import { abilityById } from '../../data/abilities.ts'
import { abilityBattleName } from '../../data/abilityAwaken.ts'
import { equipmentById } from '../../data/equipment.ts'
import { benchSaveRule, typePriorityBonus } from '../engine/ability.ts'
import { typeById } from '../../data/types.ts'
import { battleItemAllowed, battleTargetMode } from '../engine/items.ts'
import { createBattle, resolveTurn, submitReplacement } from '../engine/battle.ts'
import { effectivenessOf } from '../engine/effectiveness.ts'
import {
  activeMon,
  effectiveStages,
  formatOf,
  livingSlots,
  monAt,
  stageEntries,
  type Action,
  type BattleMon,
  type BattleState,
  type Frame,
  type SideId,
  type TurnResult,
} from '../engine/model.ts'
import { needsTargetPick } from '../engine/targets.ts'
import { categoryLabel, statShort, statusLabel } from '../engine/text.ts'
import { MoveInfoSheet, useMovePress } from './MoveInfo.tsx'
import type { BattleSetup } from './TeamScreen.tsx'
import { AbilityNote, PetSprite } from './PetSprite.tsx'
import { moveFromLine, richActive } from './moveFx.ts'
import { RelicBar } from './RelicBar.tsx'
import { SkillFx } from './SkillFx.tsx'

export interface CampaignLaunch {
  opening: TurnResult
  bag: { id: string; count: number }[]
  onConsume: (itemId: string) => void
  onFinish: (state: BattleState) => void
  relics?: readonly string[]
  onSurrender?: () => void
}

export function BattleScreen({
  setup,
  campaign,
  onExit,
  onRematch,
}: {
  setup?: BattleSetup
  campaign?: CampaignLaunch
  onExit: () => void
  onRematch?: () => void
}) {
  const [opening] = useState(() => {
    if (campaign) return campaign.opening
    if (!setup) throw new Error('缺少对战')
    return createBattle(setup.playerIds, setup.foeIds, setup.level, setup.seed, setup.stages, setup.format ?? 'singles')
  })
  const [committed, setCommitted] = useState<BattleState>(opening.state)
  const [queue, setQueue] = useState<Frame[]>(opening.frames)
  const [cursor, setCursor] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [sheet, setSheet] = useState<'switch' | 'log' | 'bag' | null>(null)
  const [note, setNote] = useState('')
  const [pendingItem, setPendingItem] = useState<string | null>(null)
  const [abilitySide, setAbilitySide] = useState<SideId | null>(null)
  const [surrenderOpen, setSurrenderOpen] = useState(false)
  const [commandSlot, setCommandSlot] = useState(0)
  const [queued, setQueued] = useState<Action[]>([])
  const [pickMove, setPickMove] = useState<number | null>(null)
  const reduced = useReducedMotion()

  const atEnd = queue.length === 0 || cursor >= queue.length - 1
  const busy = !atEnd

  useEffect(() => {
    if (!busy) return
    const current = queue[cursor]
    const hint = current?.hint
    const text = current?.message ?? ''
    const heavy = Boolean(current?.crit) || (current?.effectiveness ?? 1) > 1
    let delay = 620
    if (hint === 'faint') delay = 1080
    else if (hint === 'hit') delay = heavy ? 980 : 820
    else if (hint === 'switch') delay = 780
    else if (text.includes('使出了')) delay = 920
    else if (text.includes('效果') || text.includes('要害')) delay = 760
    delay /= speed
    const id = window.setTimeout(() => {
      setCursor((current) => Math.min(queue.length - 1, current + 1))
    }, delay)
    return () => window.clearTimeout(id)
  }, [busy, cursor, queue, speed])

  const frame = queue[Math.min(cursor, Math.max(0, queue.length - 1))]
  const view = busy && frame ? frame.state : committed
  const message = (busy ? frame?.message : queue[queue.length - 1]?.message) ?? ''
  const doubles = formatOf(view) === 'doubles'
  const commandSlots = livingSlots(committed.player)
  const actingSlot = commandSlots[Math.min(commandSlot, Math.max(0, commandSlots.length - 1))]?.slot ?? 0
  const player = monAt(view.player, actingSlot) ?? activeMon(view.player)
  const foe = activeMon(view.foe)
  const mustSwitch = !busy && committed.phase === 'playerMustSwitch'
  const ended = !busy && committed.phase === 'ended'

  function play(result: TurnResult) {
    if (result.frames.length === 0) return
    setCommitted(result.state)
    setQueue(result.frames)
    setCursor(0)
    setSheet(null)
  }

  function act(action: Action) {
    if (busy || committed.phase !== 'battle') return
    if (formatOf(committed) !== 'doubles') {
      play(resolveTurn(committed, action))
      return
    }
    const next = [...queued, { ...action, slot: actingSlot }]
    if (next.length >= commandSlots.length) {
      setQueued([])
      setCommandSlot(0)
      setPickMove(null)
      play(resolveTurn(committed, next))
      return
    }
    setQueued(next)
    setCommandSlot((value) => value + 1)
    setPickMove(null)
    setSheet(null)
  }

  function chooseMove(index: number) {
    const mon = monAt(committed.player, actingSlot)
    const move = mon ? moveById(mon.moves[index]?.id ?? '') : undefined
    if (move && formatOf(committed) === 'doubles' && needsTargetPick(committed, move)) {
      setPickMove(index)
      return
    }
    if (move && formatOf(committed) === 'doubles' && move.target === 'ally') {
      const ally = livingSlots(committed.player).find((entry) => entry.slot !== actingSlot)
      act({ kind: 'move', index, target: ally ? { side: 'player', slot: ally.slot } : undefined })
      return
    }
    act({ kind: 'move', index })
  }

  function replace(index: number) {
    if (busy) return
    play(submitReplacement(committed, index))
  }

  function castItem(itemId: string, target: number) {
    if (!campaign || busy || committed.phase !== 'battle') return
    if (formatOf(committed) === 'doubles') {
      campaign.onConsume(itemId)
      setNote('')
      setSheet(null)
      act({ kind: 'item', itemId, target, slot: actingSlot })
      return
    }
    const result = resolveTurn(committed, { kind: 'item', itemId, target })
    if (result.frames.length === 0) {
      setNote('现在用不了。')
      return
    }
    campaign.onConsume(itemId)
    setNote('')
    setSheet(null)
    play(result)
  }

  const typed = useTypewriter(message, busy && !reduced)
  const noPp = player.moves.every((slot) => slot.pp <= 0)
  const occupied = new Set((view.player.slots ?? [view.player.active]).filter((index) => index >= 0))
  const canSwitch = view.player.party.some((mon, index) => !occupied.has(index) && !mon.fainted)

  return (
    <section className="battle">
      <header className="topbar light">
        <span>
          第 {view.turn} 回合 · {doubles ? '双打' : '单打'}
        </span>
        <button type="button" className="text-btn" onClick={() => setSpeed((value) => (value === 1 ? 2 : 1))}>
          {speed === 1 ? '1×' : '2×'}
        </button>
        <button type="button" className="text-btn" onClick={() => setSheet('log')}>
          记录
        </button>
      </header>
      {campaign?.relics && campaign.relics.length > 0 && <RelicBar ids={campaign.relics} />}

      <div className={`stage ${doubles ? 'doubles' : ''} ${shakeClass(busy ? frame : undefined)}`}>
        <FieldTags state={view} />
        {doubles ? (
          <>
            <div className="slot-row foe">
              {[0, 1].map((slot) => {
                const mon = monAt(view.foe, slot)
                if (!mon) return <div key={slot} className="slot-card empty">空位</div>
                return (
                  <button
                    key={slot}
                    type="button"
                    className={`slot-card foe ${pickMove !== null ? 'targetable' : ''}`}
                    onClick={() => {
                      if (pickMove === null) return
                      act({ kind: 'move', index: pickMove, target: { side: 'foe', slot } })
                    }}
                  >
                    <Fighter mon={mon} side="foe" frame={busy ? frame : undefined} compact />
                    <InfoCard mon={mon} align="foe" compact onAbility={() => setAbilitySide('foe')} />
                  </button>
                )
              })}
            </div>
            <div className="slot-row player">
              {[0, 1].map((slot) => {
                const mon = monAt(view.player, slot)
                if (!mon) return <div key={slot} className="slot-card empty">空位</div>
                return (
                  <div key={slot} className={`slot-card player ${!busy && slot === actingSlot ? 'acting' : ''}`}>
                    <Fighter mon={mon} side="player" frame={busy ? frame : undefined} compact rich={richGlow(busy ? frame : undefined, mon, foe)} />
                    <InfoCard mon={mon} align="player" compact onAbility={() => setAbilitySide('player')} />
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <InfoCard mon={foe} align="foe" onAbility={() => setAbilitySide('foe')} />
            <Fighter mon={foe} side="foe" frame={busy ? frame : undefined} />
            <Fighter mon={player} side="player" frame={busy ? frame : undefined} rich={richGlow(busy ? frame : undefined, player, foe)} />
            <InfoCard mon={player} align="player" onAbility={() => setAbilitySide('player')} />
          </>
        )}
        <SkillFx frame={busy ? frame : undefined} playerName={player.name} foeName={foe.name} reduced={reduced} />
      </div>
      <button
        type="button"
        className="logline"
        onClick={() => {
          if (!busy) return
          setCursor(Math.max(0, queue.length - 1))
        }}
      >
        <span>{reduced || !busy ? message : typed}</span>
        {busy && <small>点击跳过</small>}
      </button>

      <div className="command">
        {mustSwitch || ended ? (
          <p className="hint dark">{mustSwitch ? '这只灵兽倒下了，换一只上来。' : '对决结束。'}</p>
        ) : noPp ? (
          <button type="button" className="btn block" disabled={busy} onClick={() => act({ kind: 'move', index: -1 })}>
            挣扎
          </button>
        ) : (
          <>
            <div className="moves">
              {player.moves.map((slot, index) => {
                const move = moveById(slot.id)
                if (!move) return null
                return (
                  <MoveButton
                    key={slot.id}
                    move={move}
                    pp={slot.pp}
                    maxPp={slot.maxPp}
                    foeTypes={foe.types}
                    priorityBonus={typePriorityBonus(player, move)}
                    disabled={busy || slot.pp <= 0}
                    onClick={() => chooseMove(index)}
                  />
                )
              })}
            </div>
            <p className="hint dark">
              {doubles
                ? `${actingSlot === 0 ? '左位' : '右位'} · ${player.name} 选择指令。长按看说明。`
                : '长按招式看说明，松手不会出招。'}
            </p>
            {doubles && queued.length > 0 && (
              <button
                type="button"
                className="btn ghost dark block"
                onClick={() => {
                  setQueued([])
                  setCommandSlot(0)
                  setPickMove(null)
                }}
              >
                返回修改左位
              </button>
            )}
            {pickMove !== null && <p className="hint dark">点选要攻击的对手。</p>}
          </>
        )}
        {!mustSwitch && !ended && (
          <div className="command-row">
            <button
              type="button"
              className="btn ghost dark block"
              disabled={busy || !canSwitch}
              onClick={() => setSheet('switch')}
            >
              更换灵兽
            </button>
            {campaign && (
              <button type="button" className="btn ghost dark block" disabled={busy} onClick={() => setSheet('bag')}>
                背包
              </button>
            )}
            <button type="button" className="btn ghost dark block" disabled={busy || ended} onClick={() => setSurrenderOpen(true)}>
              投降
            </button>
          </div>
        )}
        {note && <p className="hint dark">{note}</p>}
      </div>

      {sheet === 'switch' && !mustSwitch && (
        <PartySheet
          title="换谁上场？"
          party={committed.player.party}
          active={slotsActive(committed)}
          occupied={committed.player.slots ?? [committed.player.active]}
          allowCancel
          onClose={() => setSheet(null)}
          onPick={(index) => act({ kind: 'switch', index, slot: actingSlot })}
        />
      )}
      {mustSwitch && (
        <PartySheet
          title="选择下一只出战的灵兽"
          party={committed.player.party}
          active={slotsActive(committed)}
          occupied={committed.player.slots ?? [committed.player.active]}
          onPick={replace}
        />
      )}
      {sheet === 'bag' && campaign && (
        <BagSheet
          bag={campaign.bag}
          party={view.player.party}
          active={view.player.active}
          pendingItem={pendingItem}
          onClose={() => {
            setPendingItem(null)
            setSheet(null)
          }}
          onPick={(itemId, mode) => {
            if (mode === 'active') castItem(itemId, view.player.active)
            else setPendingItem(itemId)
          }}
          onTarget={(index) => {
            if (pendingItem) castItem(pendingItem, index)
          }}
        />
      )}
      {sheet === 'log' && (
        <div className="sheet-back" onClick={() => setSheet(null)} role="presentation">
          <div className="sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="战斗记录">
            <header className="sheet-head">
              <h2>战斗记录</h2>
              <button type="button" className="text-btn" onClick={() => setSheet(null)}>
                关闭
              </button>
            </header>
            <ol className="full-log">
              {view.log.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
      {abilitySide && (
        <div className="sheet-back" onClick={() => setAbilitySide(null)} role="presentation">
          <div className="sheet ability-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="特性">
            <header className="sheet-head">
              <h2>{abilitySide === 'player' ? player.name : foe.name}</h2>
              <button type="button" className="text-btn" onClick={() => setAbilitySide(null)}>
                关闭
              </button>
            </header>
            <AbilityNote
              abilityId={(abilitySide === 'player' ? player : foe).abilityId}
              stage={(abilitySide === 'player' ? player : foe).abilityStage}
            />
            {!(abilitySide === 'player' ? player : foe).abilityId && <p className="hint dark">这只灵兽没有特性。</p>}
          </div>
        </div>
      )}
      {surrenderOpen && !ended && (
        <div className="sheet-back" role="presentation">
          <div className="sheet result" role="dialog" aria-label="认输">
            <h2>确定要认输吗？</h2>
            <p>{campaign ? '本次闯关将结束。' : '这场对决将判负。'}</p>
            <button
              type="button"
              className="btn block"
              onClick={() => {
                setSurrenderOpen(false)
                if (campaign?.onSurrender) {
                  campaign.onSurrender()
                  return
                }
                setCommitted((prev) => ({
                  ...prev,
                  phase: 'ended',
                  winner: 'foe',
                  log: [...prev.log, '你认输了。'],
                }))
                setCursor(Number.MAX_SAFE_INTEGER)
              }}
            >
              认输
            </button>
            <button type="button" className="btn ghost dark block" onClick={() => setSurrenderOpen(false)}>
              继续战斗
            </button>
          </div>
        </div>
      )}
      {ended && (
        <div className="sheet-back" role="presentation">
          <div className="sheet result" role="dialog" aria-label="对决结果">
            <div className={committed.winner === 'player' ? 'seal win' : 'seal'}>
              {committed.winner === 'player' ? '胜' : committed.winner === 'foe' ? '负' : '平'}
            </div>
            <h2>
              {committed.winner === 'player'
                ? '你赢得了对决'
                : committed.winner === 'foe'
                  ? '你的灵兽全部倒下了'
                  : '这一局是平局'}
            </h2>
            {campaign ? (
              <button type="button" className="btn block" onClick={() => campaign.onFinish(committed)}>
                {committed.winner === 'player' ? '领取战果' : '结束旅程'}
              </button>
            ) : (
              <>
                <button type="button" className="btn block" onClick={onRematch}>
                  再战一场
                </button>
                <button type="button" className="btn ghost dark block" onClick={onExit}>
                  返回编队
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function reflectReady(mon: BattleMon): boolean {
  return abilityById(mon.abilityId)?.effects.some((effect) => effect.kind === 'reflectOnce') ?? false
}

function slotsActive(state: BattleState): number {
  return state.player.slots?.[0] ?? state.player.active
}

function FieldTags({ state }: { state: BattleState }) {
  const field = state.field
  if (!field) return null
  const tags: string[] = []
  if (field.trickRoom > 0) tags.push(`戏法空间 ${field.trickRoom}`)
  if (field.tailwindPlayer > 0) tags.push(`我方顺风 ${field.tailwindPlayer}`)
  if (field.tailwindFoe > 0) tags.push(`敌方顺风 ${field.tailwindFoe}`)
  if (field.reflectPlayer > 0) tags.push(`我方反射壁 ${field.reflectPlayer}`)
  if (field.reflectFoe > 0) tags.push(`敌方反射壁 ${field.reflectFoe}`)
  if (field.lightScreenPlayer > 0) tags.push(`我方光墙 ${field.lightScreenPlayer}`)
  if (field.lightScreenFoe > 0) tags.push(`敌方光墙 ${field.lightScreenFoe}`)
  if (tags.length === 0) return null
  return (
    <div className="field-tags">
      {tags.map((tag) => (
        <span key={tag}>{tag}</span>
      ))}
    </div>
  )
}

function InfoCard({
  mon,
  align,
  onAbility,
  compact = false,
}: {
  mon: BattleMon
  align: 'player' | 'foe'
  onAbility: () => void
  compact?: boolean
}) {
  const ratio = mon.maxHp <= 0 ? 0 : mon.hp / mon.maxHp
  const tone = ratio > 0.5 ? 'high' : ratio > 0.2 ? 'mid' : 'low'
  const stages = stageEntries(effectiveStages(mon))
  return (
    <article className={`info-card ${align}${compact ? ' compact' : ''}`} {...pressAbility(onAbility)}>
      <div className="mon-name">
        <strong>{mon.name}</strong>
        <span>
          Lv.{mon.level}
          {equipmentById(mon.equipmentId) ? ` · ${equipmentById(mon.equipmentId)?.name}` : ''}
        </span>
      </div>
      <div className="chips tight">
        {mon.types.map((typeId) => {
          const type = typeById(typeId)
          return (
            <span key={typeId} className="type-chip" style={{ background: type?.color }}>
              {type?.name ?? typeId}
            </span>
          )
        })}
        {mon.status && <span className={`badge ${mon.status}`}>{statusLabel[mon.status]}</span>}
        {mon.confusion > 0 && <span className="badge confusion">混乱</span>}
        {mon.abilityId && (
          <button type="button" className="badge ability-btn" onClick={onAbility}>
            {abilityBattleName(abilityById(mon.abilityId)?.name ?? '特性', mon.abilityStage)}
          </button>
        )}
        {reflectReady(mon) && (
          <span className={mon.reflectUsed ? 'badge reflect-spent' : 'badge reflect-ready'}>
            {mon.reflectUsed ? '反射已用' : '反射待命'}
          </span>
        )}
        {benchSaveRule(mon) && (
          <span className={mon.benchSaveUsed ? 'badge reflect-spent' : 'badge reflect-ready'}>
            {mon.benchSaveUsed ? '月蝶已用' : '月蝶待命'}
          </span>
        )}
      </div>
      <div className={`hp ${tone}`} role="meter" aria-valuenow={mon.hp} aria-valuemin={0} aria-valuemax={mon.maxHp} aria-label={`${mon.name}的体力`}>
        <span style={{ width: `${Math.max(0, Math.min(100, ratio * 100))}%` }} />
      </div>
      <div className="hp-num">
        {mon.hp} / {mon.maxHp}
      </div>
      {stages.length > 0 && (
        <div className="stages">
          {stages.map((entry) => (
            <span key={entry.stat} className={entry.value > 0 ? 'up pop-stat' : 'down pop-stat'}>
              {statShort[entry.stat]}
              {entry.value > 0 ? `+${entry.value}` : entry.value}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}

function Fighter({
  mon,
  side,
  frame,
  rich,
  compact = false,
}: {
  mon: BattleMon
  side: SideId
  frame: Frame | undefined
  rich?: boolean
  compact?: boolean
}) {
  const struck = frame?.hint === 'hit' && frame.hintSide === side
  const faint = frame?.hint === 'faint' && frame.hintSide === side
  const enter = frame?.hint === 'switch' && frame.hintSide === side
  const lunge = Boolean(frame && moveLunge(frame, mon.name))
  const hard = Boolean(frame?.crit) || (frame?.effectiveness ?? 1) > 1
  const pose = [
    mon.fainted || faint ? 'faint' : '',
    enter ? 'enter' : '',
    struck ? (hard ? 'hit-hard' : 'hit') : '',
    lunge ? `lunge ${side}` : '',
    mon.status ? `st-${mon.status}` : '',
    mon.confusion > 0 ? 'st-confusion' : '',
    rich ? 'rich' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={`fighter ${side} ${pose}${compact ? ' compact' : ''}`} key={struck || lunge || enter || faint ? `${side}-${frame?.message}` : side}>
      <PetSprite id={mon.speciesId} fainted={mon.fainted || Boolean(faint)} />
      <i className="platform" />
      {frame?.hintSide === side && frame.delta !== undefined && frame.delta !== 0 && (
        <b key={`${frame.message}-${frame.delta}`} className={frame.delta > 0 ? 'floater heal' : `floater ${hard ? 'big' : ''}`}>
          {frame.delta > 0 ? `+${frame.delta}` : frame.delta}
        </b>
      )}
    </div>
  )
}

function moveLunge(frame: Frame, name: string): boolean {
  if (!frame.message.includes('使出了') || !frame.message.startsWith(name)) return false
  const matched = frame.message.match(/使出了(.+)！/)
  const move = matched?.[1] ? moveFromLine(frame.message) : undefined
  return move?.category === 'physical'
}

function shakeClass(frame: Frame | undefined): string {
  if (frame?.hint !== 'hit') return ''
  const hard = Boolean(frame.crit) || (frame.effectiveness ?? 1) > 1
  return hard ? 'shake-hard' : 'shake'
}

function richGlow(frame: Frame | undefined, player: BattleMon, foe: BattleMon): boolean {
  if (!frame) return false
  const actor = frame.message.startsWith(player.name) ? player : frame.message.startsWith(foe.name) ? foe : null
  if (!actor) return false
  return richActive(frame.message, actor.hp >= actor.maxHp && actor.abilityId === 'rich')
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduced(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [])
  return reduced
}

function useTypewriter(text: string, enabled: boolean): string {
  const [count, setCount] = useState(text.length)
  useEffect(() => {
    if (!enabled) {
      setCount(text.length)
      return
    }
    setCount(0)
    let index = 0
    const id = window.setInterval(() => {
      index += 1
      setCount(index)
      if (index >= text.length) window.clearInterval(id)
    }, 26)
    return () => window.clearInterval(id)
  }, [text, enabled])
  return text.slice(0, count)
}

function pressAbility(open: () => void) {
  let timer = 0
  return {
    onPointerDown: () => {
      timer = window.setTimeout(open, 420)
    },
    onPointerUp: () => window.clearTimeout(timer),
    onPointerLeave: () => window.clearTimeout(timer),
  }
}

function MoveButton({
  move,
  pp,
  maxPp,
  foeTypes,
  priorityBonus = 0,
  disabled,
  onClick,
}: {
  move: MoveData
  pp: number
  maxPp: number
  foeTypes: string[]
  priorityBonus?: number
  disabled: boolean
  onClick: () => void
}) {
  const [open, setOpen] = useState(false)
  const type = typeById(move.type)
  const mark = effectivenessMark(move, foeTypes)
  const priority = move.priority + priorityBonus
  const press = useMovePress(onClick, () => setOpen(true), disabled)
  const power =
    move.category === 'status'
      ? '变化'
      : move.effects.some((effect) => effect.kind === 'fixedDamage')
        ? '固定'
        : String(move.power)
  return (
    <button
      type="button"
      className={move.exclusive ? `move exclusive${disabled ? ' is-disabled' : ''}` : `move${disabled ? ' is-disabled' : ''}`}
      style={{ ['--type' as string]: type?.color ?? '#c4b8a5' }}
      aria-disabled={disabled || undefined}
      {...press}
    >
      <span className="move-name">
        {move.name}
        {move.exclusive && <small className="exclusive-tag">专属</small>}
        {priority > 0 && <small>先+{priority}</small>}
        {mark && <small className={mark === '拔群' ? 'good' : mark === '无效' ? 'bad' : 'mid'}>{mark}</small>}
      </span>
      <span className="move-meta">
        <CategoryIcon category={move.category} />
        {type?.name} · {categoryLabel[move.category]} · {power}
      </span>
      <span className="move-pp">
        PP {pp}/{maxPp}
      </span>
      {open &&
        createPortal(
          <MoveInfoSheet move={move} pp={pp} maxPp={maxPp} priority={priority} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </button>
  )
}

function CategoryIcon({ category }: { category: MoveCategory }) {
  if (category === 'physical') {
    return (
      <svg className="cat-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2 13 8 2l2 4 4-2-5 10Z" />
      </svg>
    )
  }
  if (category === 'special') {
    return (
      <svg className="cat-icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="2.2" />
        <path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2M3.2 3.2l1.6 1.6M11.2 11.2l1.6 1.6M12.8 3.2 11.2 4.8M4.8 11.2 3.2 12.8" />
      </svg>
    )
  }
  return (
    <svg className="cat-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5" fill="none" />
      <circle cx="8" cy="8" r="1.6" />
    </svg>
  )
}

function effectivenessMark(move: MoveData, foeTypes: string[]): string | null {
  if (move.target === 'self' || move.typeless) return null
  const value = effectivenessOf(move.type, foeTypes).value
  if (value === 0) return '无效'
  if (value > 1) return '拔群'
  if (value < 1) return '微弱'
  return null
}

function BagSheet({
  bag,
  party,
  active,
  pendingItem,
  onClose,
  onPick,
  onTarget,
}: {
  bag: { id: string; count: number }[]
  party: BattleMon[]
  active: number
  pendingItem: string | null
  onClose: () => void
  onPick: (itemId: string, mode: 'active' | 'party' | 'fainted') => void
  onTarget: (index: number) => void
}) {
  const pending = pendingItem ? itemById(pendingItem) : undefined
  const mode = pending ? battleTargetMode(pending) : null
  const usable = bag.filter((stack) => {
    const item = itemById(stack.id)
    return item && battleItemAllowed(item)
  })
  return (
    <div className="sheet-back" onClick={onClose} role="presentation">
      <div className="sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="背包">
        <header className="sheet-head">
          <h2>{pending ? `对谁用 ${pending.name}` : '背包'}</h2>
          <button type="button" className="text-btn" onClick={onClose}>
            关闭
          </button>
        </header>
        {!pending && usable.length === 0 && <p className="hint dark">没有能在战斗里用的道具。</p>}
        {!pending && (
          <div className="party-list">
            {usable.map((stack) => {
              const item = itemById(stack.id)
              const target = item ? battleTargetMode(item) : null
              if (!item || !target) return null
              return (
                <button key={stack.id} type="button" className="party-row" onClick={() => onPick(stack.id, target)}>
                  <span>
                    <b>
                      {item.name} ×{stack.count}
                    </b>
                    <small>{item.description}</small>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {pending && mode && mode !== 'active' && (
          <div className="party-list">
            {party.map((mon, index) => {
              const disabled = mode === 'fainted' ? mon.hp > 0 : mon.hp <= 0
              return (
                <button key={mon.uid ?? `${mon.speciesId}-${index}`} type="button" className="party-row" disabled={disabled} onClick={() => onTarget(index)}>
                  <span>
                    <b>{mon.name}</b>
                    <small>
                      {mon.hp}/{mon.maxHp}
                      {index === active ? ' · 在场' : ''}
                      {mon.hp <= 0 ? ' · 倒下' : ''}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function PartySheet({
  title,
  party,
  active,
  occupied,
  allowCancel = false,
  onClose,
  onPick,
}: {
  title: string
  party: BattleMon[]
  active: number
  occupied?: number[]
  allowCancel?: boolean
  onClose?: () => void
  onPick: (index: number) => void
}) {
  return (
    <div className="sheet-back" onClick={allowCancel ? onClose : undefined} role="presentation">
      <div className="sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <header className="sheet-head">
          <h2>{title}</h2>
          {allowCancel && onClose && (
            <button type="button" className="text-btn" onClick={onClose}>
              取消
            </button>
          )}
        </header>
        <div className="party-list">
          {party.map((mon, index) => {
            const onField = occupied ? occupied.includes(index) : index === active
            const disabled = mon.fainted || onField
            return (
              <button key={`${mon.speciesId}-${index}`} type="button" className="party-row" disabled={disabled} onClick={() => onPick(index)}>
                <PetSprite id={mon.speciesId} fainted={mon.fainted} />
                <span>
                  <b>{mon.name}</b>
                  <small>
                    {mon.hp}/{mon.maxHp}
                    {mon.status ? ` · ${statusLabel[mon.status]}` : ''}
                    {mon.fainted ? ' · 倒下' : onField ? ' · 在场' : ''}
                    {benchSaveRule(mon) ? (mon.benchSaveUsed ? ' · 月蝶已用' : ' · 月蝶待命') : ''}
                  </small>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
