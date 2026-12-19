import { useState } from 'react'
import { runRules } from '../../data/campaign.ts'
import { itemById } from '../../data/items.ts'
import { moveById } from '../../data/moves.ts'
import { speciesById } from '../../data/pets.ts'
import { typeById } from '../../data/types.ts'
import {
  buyItem,
  chooseEvent,
  chooseNode,
  chooseReward,
  createRunBattle,
  eventById,
  finishNode,
  givePet,
  leaveShop,
  repairRun,
  resolveLearn,
  settleBattle,
  surrenderRun,
  spendBattleItem,
  takeRest,
  takeRelic,
  declineRelic,
  replaceRelic,
  applyBagItem,
} from '../engine/campaign.ts'
import { talentById } from '../engine/collection.ts'
import { fieldItemAllowed } from '../engine/items.ts'
import { maxHpOf } from '../engine/exp.ts'
import type { TurnResult } from '../engine/model.ts'
import type { RunState } from '../engine/runmodel.ts'
import { browserStore, loadSlot, storeRun, writeSlot, type SlotFile } from '../engine/save.ts'
import { statusLabel } from '../engine/text.ts'
import { RelicBar } from './RelicBar.tsx'
import { RelicDex } from './RelicDex.tsx'
import { equipmentById } from '../../data/equipment.ts'
import { relicById, relicRarityColor, relicRarityName } from '../../data/relics.ts'
import { BattleScreen } from './BattleScreen.tsx'
import { MoveHit } from './MoveInfo.tsx'
import { PetSprite } from './PetSprite.tsx'
import { TalentBadge } from './TalentBadge.tsx'

type Swap =
  | { source: 'reward'; index: number }
  | { source: 'event'; speciesId: string; level: number; base: RunState }
  | { source: 'bag'; speciesId: string; level: number; base: RunState; consume: string }

export function RunScreen({ slot, onExit }: { slot: number; onExit: () => void }) {
  const loaded = loadSlot(browserStore(), slot)
  const initial = loaded.ok && loaded.file.run ? { ...loaded.file, run: repairRun(loaded.file.run) } : null
  const [file, setFile] = useState<SlotFile | null>(initial)

  if (!loaded.ok) {
    return (
      <section className="team">
        <header className="topbar">
          <button type="button" className="text-btn" onClick={onExit}>
            返回
          </button>
          <strong>存档</strong>
          <span />
        </header>
        <p className="pad hint">{loaded.error}</p>
      </section>
    )
  }

  if (!file?.run) {
    return (
      <section className="team">
        <header className="topbar">
          <button type="button" className="text-btn" onClick={onExit}>
            返回
          </button>
          <strong>存档</strong>
          <span />
        </header>
        <p className="pad hint">这个档位是空的。</p>
      </section>
    )
  }

  const run = file.run

  function update(next: RunState) {
    setFile((current) => {
      if (!current) return current
      const saved = storeRun(current, current.run, next)
      writeSlot(browserStore(), slot, saved)
      return saved
    })
  }

  if (run.phase === 'battle' && run.node) {
    const battle = cachedBattle(slot, run)
    return (
      <BattleScreen
        campaign={{
          opening: battle,
          bag: run.bag,
          relics: run.relics,
          onConsume: (itemId) => update(spendBattleItem(run, itemId)),
          onFinish: (state) => {
            battleCache.delete(cacheKey(slot, run))
            update(settleBattle(run, state))
          },
          onSurrender: () => {
            battleCache.delete(cacheKey(slot, run))
            update(surrenderRun(run))
          },
        }}
        onExit={onExit}
      />
    )
  }

  return <RouteShell file={file} run={run} update={update} onExit={onExit} />
}

function RouteShell({
  file,
  run,
  update,
  onExit,
}: {
  file: SlotFile
  run: RunState
  update: (next: RunState) => void
  onExit: () => void
}) {
  const [bagOpen, setBagOpen] = useState(false)
  const [dexOpen, setDexOpen] = useState(false)
  const [swap, setSwap] = useState<Swap | null>(null)

  function acceptSwap(replaceUid: string | null) {
    if (!swap) return
    if (swap.source === 'reward') {
      const result = chooseReward(run, swap.index, replaceUid ?? 'skip')
      setSwap(null)
      update(result.run)
      return
    }
    const joined = givePet(swap.base, swap.speciesId, swap.level, replaceUid)
    const spent = swap.source === 'bag' ? spendBattleItem(joined.run, swap.consume) : joined.run
    setSwap(null)
    update(swap.source === 'event' ? finishNode(spent) : spent)
  }

  if (dexOpen) {
    return <RelicDex discovered={file.meta.discoveredRelics} onBack={() => setDexOpen(false)} />
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onExit}>
          存档
        </button>
        <strong>
          第 {run.stage} 关 · {run.money} 钱
        </strong>
        <button type="button" className="text-btn" onClick={() => setBagOpen(true)}>
          背包
        </button>
      </header>
      <div className="pad">
        <PartyStrip run={run} />
        <button type="button" className="text-btn" onClick={() => setDexOpen(true)}>
          遗物图鉴
        </button>
        <RelicBar ids={run.relics} />
        {shownNotices(run.notices).map((line, index) => (
          <p key={`${index}-${line}`} className="hint">
            {line}
          </p>
        ))}
        {run.phase === 'route' && <RouteChoices run={run} onChoose={(id) => update(chooseNode(run, id))} />}
        {run.phase === 'reward' && (
          <RewardChoices
            run={run}
            onChoose={(index) => {
              const offer = run.offers[index]
              if (offer?.kind === 'recruit' && run.party.length >= 6) {
                setSwap({ source: 'reward', index })
                return
              }
              update(chooseReward(run, index).run)
            }}
          />
        )}
        {run.phase === 'learn' && <LearnPrompt run={run} onResolve={(index) => update(resolveLearn(run, index))} />}
        {run.phase === 'relic' && (
          <RelicPick
            run={run}
            onTake={(id) => update(takeRelic(run, id))}
            onDecline={() => update(declineRelic(run))}
            onReplace={(id) => update(replaceRelic(run, id))}
          />
        )}
        {run.phase === 'shop' && (
          <ShopView run={run} onBuy={(id) => update(buyItem(run, id))} onLeave={() => update(leaveShop(run))} />
        )}
        {run.phase === 'rest' && (
          <article className="slot-card">
            <b>泉眼</b>
            <p>喝一口。体力回满，异常治好，倒下的也会起来。技能的 PP 不会恢复。</p>
            <button type="button" className="btn" onClick={() => update(takeRest(run))}>
              休息
            </button>
          </article>
        )}
        {run.phase === 'event' && (
          <EventView
            run={run}
            onChoose={(index) => {
              const result = chooseEvent(run, index)
              if (result.needsReplace && result.recruit) {
                setSwap({ source: 'event', ...result.recruit, base: result.run })
                return
              }
              update(result.run)
            }}
          />
        )}
        {run.phase === 'ended' && (
          <article className="slot-card">
            <b>旅程结束</b>
            <p>{run.summary}</p>
            <p className="hint">这个档位最好成绩：{file.meta.bestStage} 关。余额 {file.meta.points} 点。</p>
            {file.meta.lastAward && (
              <div>
                <p>这趟获得 {file.meta.lastAward.points} 点。</p>
                {file.meta.lastAward.lines.map((line) => (
                  <p key={line} className="hint">
                    {line}
                  </p>
                ))}
              </div>
            )}
            <button type="button" className="btn" onClick={onExit}>
              返回存档
            </button>
          </article>
        )}
      </div>
      {bagOpen && (
        <FieldBag
          run={run}
          onClose={() => setBagOpen(false)}
          onUse={(itemId, uid) => {
            const result = applyBagItem(run, itemId, uid)
            if (result.needsReplace && result.recruit) {
              setSwap({ source: 'bag', ...result.recruit, base: result.run, consume: itemId })
              setBagOpen(false)
              return
            }
            update(result.run)
          }}
        />
      )}
      {swap && (
        <ReplaceDialog
          run={swap.source === 'reward' ? run : swap.base}
          speciesId={swapSpecies(run, swap)}
          onPick={(uid) => acceptSwap(uid)}
          onSkip={() => acceptSwap('skip')}
        />
      )}
    </section>
  )
}

function shownNotices(notices: readonly string[]): string[] {
  const exp = notices.filter((line) => line.includes('经验') || line.includes('升到了') || line.includes('学会了'))
  const rest = notices.filter((line) => !line.includes('经验') && !line.includes('升到了') && !line.includes('学会了'))
  const shown = [...exp, ...rest.slice(-4)]
  return shown.length > 0 ? shown : notices.slice(-4)
}

function swapSpecies(run: RunState, swap: Swap): string {
  if (swap.source !== 'reward') return swap.speciesId
  const offer = run.offers[swap.index]
  return offer?.kind === 'recruit' ? offer.speciesId : ''
}

function PartyStrip({ run }: { run: RunState }) {
  return (
    <div className="party-strip">
      {run.party.map((mon) => {
        const species = speciesById(mon.speciesId)
        const maxHp = maxHpOf(mon)
        const ratio = maxHp <= 0 ? 0 : mon.hp / maxHp
        const tone = ratio > 0.5 ? 'high' : ratio > 0.2 ? 'mid' : 'low'
        return (
          <article key={mon.uid} className="mini-mon">
            <PetSprite id={mon.speciesId} fainted={mon.hp <= 0} />
            <span>
              <b>
                {species?.name} Lv.{mon.level} <TalentBadge talent={mon.talent} />
              </b>
              <small className="chips tight">
                {species?.types.map((typeId) => (
                  <i key={typeId} className="type-chip" style={{ background: typeById(typeId)?.color }}>
                    {typeById(typeId)?.name}
                  </i>
                ))}
                {mon.status && <i className={`badge ${mon.status}`}>{statusLabel[mon.status]}</i>}
              </small>
              <span className={`hp ${tone}`}>
                <span style={{ width: `${Math.max(0, Math.min(100, ratio * 100))}%` }} />
              </span>
              <small>
                {mon.hp}/{maxHp}
                {equipmentById(mon.equipmentId) ? ` · ${equipmentById(mon.equipmentId)?.name}` : ''}
              </small>
              <span className="move-list">
                {mon.moves.map((slot) => {
                  const move = moveById(slot.id)
                  if (!move) return null
                  return (
                    <MoveHit key={slot.id} move={move} pp={slot.pp} maxPp={slot.maxPp}>
                      <b>{move.name}</b>
                    </MoveHit>
                  )
                })}
              </span>
            </span>
          </article>
        )
      })}
    </div>
  )
}

function RouteChoices({ run, onChoose }: { run: RunState; onChoose: (id: string) => void }) {
  return (
    <div className="route-list">
      <p className="hint">选一条路。体力和异常会带到下一场，只有泉眼和药品能补。</p>
      {run.choices.map((node) => (
        <button key={node.id} type="button" className={`route-node kind-${node.kind}`} onClick={() => onChoose(node.id)}>
          <b>
            {node.title}
            {(node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') && (
              <i className={`format-tag ${node.format === 'doubles' ? 'doubles' : ''}`}>
                {node.format === 'doubles' ? '双打' : '单打'}
              </i>
            )}
          </b>
          <small>{node.detail}</small>
        </button>
      ))}
    </div>
  )
}

function RewardChoices({ run, onChoose }: { run: RunState; onChoose: (index: number) => void }) {
  return (
    <div className="route-list">
      <p className="hint">三样里拿一样。</p>
      {run.offers.map((offer, index) => (
        <button key={`${offer.kind}-${index}`} type="button" className="route-node reward" onClick={() => onChoose(index)}>
          <b>{offerLabel(offer)}</b>
          <small>{offerDetail(offer)}</small>
        </button>
      ))}
    </div>
  )
}

function offerLabel(offer: RunState['offers'][number]): string {
  if (offer.kind === 'money') return `${offer.amount} 钱`
  if (offer.kind === 'item') return itemById(offer.itemId)?.name ?? offer.itemId
  return speciesById(offer.speciesId)?.name ?? offer.speciesId
}

function offerDetail(offer: RunState['offers'][number]): string {
  if (offer.kind === 'money') return '放进口袋。'
  if (offer.kind === 'item') return itemById(offer.itemId)?.description ?? ''
  const talent = offer.talent ? ` · ${talentById(offer.talent).name}` : ''
  const stay = offer.talent ? '只在这一趟里。' : ''
  return `Lv.${offer.level}${talent} 加入队伍。满员时要换下一只。${stay}`
}

function LearnPrompt({ run, onResolve }: { run: RunState; onResolve: (index: number | null) => void }) {
  const prompt = run.learns[0]
  const mon = run.party.find((entry) => entry.uid === prompt?.uid)
  const move = moveById(prompt?.moveId ?? '')
  const species = speciesById(mon?.speciesId ?? '')
  if (!prompt || !mon || !move) return null
  return (
    <article className="slot-card">
      <b>
        {species?.name} 想学会 {move.name}
      </b>
      <p>{move.description}</p>
      <p className="hint">已经会 4 招了。选一个忘掉，或者不学。</p>
      <div className="party-list">
        {mon.moves.map((slot, index) => {
          const known = moveById(slot.id)
          if (!known) return null
          return (
            <MoveHit
              key={slot.id}
              tag="button"
              className="party-row"
              move={known}
              pp={slot.pp}
              maxPp={slot.maxPp}
              onUse={() => onResolve(index)}
              note={`短按会忘掉这一招，换成 ${move.name}。`}
            >
              <span>
                <b>忘掉 {known.name}</b>
                <small>换成 {move.name}</small>
              </span>
            </MoveHit>
          )
        })}
      </div>
      <button type="button" className="btn ghost dark" onClick={() => onResolve(null)}>
        不学了
      </button>
    </article>
  )
}

function RelicPick({
  run,
  onTake,
  onDecline,
  onReplace,
}: {
  run: RunState
  onTake: (id: string) => void
  onDecline: () => void
  onReplace: (id: string) => void
}) {
  if (run.pendingRelic) {
    const incoming = relicById(run.pendingRelic)
    return (
      <div className="route-list">
        <p className="hint">已经带了 {runRules.relicMax} 件。选一件卸下，换上新的。也可以放下新的这件。</p>
        <button type="button" className="route-node" onClick={onDecline}>
          <b>放下 {incoming?.name ?? '新遗物'}</b>
          <small>不换，继续原来的 {runRules.relicMax} 件。</small>
        </button>
        {run.relics.map((id) => {
          const relic = relicById(id)
          const old = itemById(id)
          const color = relic ? relicRarityColor[relic.rarity] : '#9aa3ad'
          return (
            <button key={id} type="button" className="route-node" style={{ borderColor: color }} onClick={() => onReplace(id)}>
              <b>卸下 {relic?.name ?? old?.name ?? id}</b>
              <small>
                {relic ? relicRarityName[relic.rarity] : '旧式'} · {relic?.description ?? old?.description}
              </small>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div className="route-list">
      <p className="hint">选一件遗物带走。带满 {runRules.relicMax} 件时，要再选一件卸下。</p>
      {run.relicOffer.map((id) => {
        const relic = relicById(id)
        if (!relic) return null
        return (
          <button key={id} type="button" className="route-node" style={{ borderColor: relicRarityColor[relic.rarity] }} onClick={() => onTake(id)}>
            <b>
              {relic.name} · {relicRarityName[relic.rarity]}
            </b>
            <small>{relic.description}</small>
          </button>
        )
      })}
      <button type="button" className="btn ghost dark" onClick={onDecline}>
        都不拿
      </button>
    </div>
  )
}

function ShopView({ run, onBuy, onLeave }: { run: RunState; onBuy: (id: string) => void; onLeave: () => void }) {
  return (
    <div className="route-list">
      <p className="hint">摊位。遗物最多带 {runRules.relicMax} 件。买旧式遗物时，满了就不能再买。</p>
      {run.shop.map((entry) => {
        const item = itemById(entry.itemId)
        const heldFull = item?.use === 'held' && run.relics.length >= runRules.relicMax
        return (
          <button
            key={entry.itemId}
            type="button"
            className="route-node shop"
            disabled={run.money < entry.price || heldFull}
            onClick={() => onBuy(entry.itemId)}
          >
            <b>
              {item?.name} · {entry.price} 钱
            </b>
            <small>{item?.description}</small>
          </button>
        )
      })}
      <button type="button" className="btn ghost dark" onClick={onLeave}>
        离开摊位
      </button>
    </div>
  )
}

function EventView({ run, onChoose }: { run: RunState; onChoose: (index: number) => void }) {
  const event = eventById(run.eventId)
  if (!event) return <p className="hint">这场奇遇是空的。</p>
  return (
    <article className="slot-card">
      <b>{event.title}</b>
      <p>{event.text}</p>
      <div className="command-row">
        {event.options.map((option, index) => (
          <button key={option.label} type="button" className="btn" onClick={() => onChoose(index)}>
            {option.label}
          </button>
        ))}
      </div>
    </article>
  )
}

function FieldBag({
  run,
  onClose,
  onUse,
}: {
  run: RunState
  onClose: () => void
  onUse: (itemId: string, uid: string) => void
}) {
  const [itemId, setItemId] = useState<string | null>(null)
  const item = itemId ? itemById(itemId) : undefined
  return (
    <div className="sheet-back" onClick={onClose} role="presentation">
      <div className="sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="背包">
        <header className="sheet-head">
          <h2>{item ? `对谁用 ${item.name}` : '背包'}</h2>
          <button type="button" className="text-btn" onClick={onClose}>
            关闭
          </button>
        </header>
        {!item && run.bag.length === 0 && <p className="hint dark">背包是空的。开局的伤药用掉就没了。</p>}
        {!item && (
          <div className="party-list">
            {run.bag.map((stack) => {
              const entry = itemById(stack.id)
              if (!entry) return null
              const allowed = fieldItemAllowed(entry)
              return (
                <button
                  key={stack.id}
                  type="button"
                  className="party-row"
                  disabled={!allowed || (entry.effect.kind !== 'recruit' && run.party.length === 0)}
                  onClick={() => {
                    if (entry.effect.kind === 'recruit') onUse(stack.id, run.party[0]?.uid ?? '')
                    else setItemId(stack.id)
                  }}
                >
                  <span>
                    <b>
                      {entry.name} ×{stack.count}
                    </b>
                    <small>{allowed ? entry.description : '只能在战斗中使用。'}</small>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {item && item.effect.kind !== 'recruit' && (
          <div className="party-list">
            {run.party.map((mon) => (
              <button key={mon.uid} type="button" className="party-row" onClick={() => onUse(item.id, mon.uid)}>
                <span>
                  <b>{speciesById(mon.speciesId)?.name}</b>
                  <small>
                    {mon.hp}/{maxHpOf(mon)}
                    {mon.status ? ` · ${statusLabel[mon.status]}` : ''}
                  </small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ReplaceDialog({
  run,
  speciesId,
  onPick,
  onSkip,
}: {
  run: RunState
  speciesId: string
  onPick: (uid: string) => void
  onSkip: () => void
}) {
  const name = speciesById(speciesId)?.name ?? '新灵兽'
  return (
    <div className="sheet-back" role="presentation">
      <div className="sheet" role="dialog" aria-label="队伍已满">
        <header className="sheet-head">
          <h2>队伍满了</h2>
        </header>
        <p className="hint dark">{name} 想加入。换下一只，或者不带。</p>
        <div className="party-list">
          {run.party.map((mon) => (
            <button key={mon.uid} type="button" className="party-row" onClick={() => onPick(mon.uid)}>
              <span>
                <b>换下 {speciesById(mon.speciesId)?.name}</b>
                <small>Lv.{mon.level}</small>
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="btn ghost dark block" onClick={onSkip}>
          不带了
        </button>
      </div>
    </div>
  )
}

const battleCache = new Map<string, TurnResult>()

function cacheKey(slot: number, run: RunState): string {
  return `${slot}:${run.node?.id ?? ''}`
}

function cachedBattle(slot: number, run: RunState): TurnResult {
  const key = cacheKey(slot, run)
  const found = battleCache.get(key)
  if (found) return found
  const created = createRunBattle(run)
  battleCache.set(key, created)
  return created
}
