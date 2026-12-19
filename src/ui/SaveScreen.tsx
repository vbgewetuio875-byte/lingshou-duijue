import { useState } from 'react'
import { moveById } from '../../data/moves.ts'
import { species } from '../../data/pets.ts'
import { typeById } from '../../data/types.ts'
import { startingMoveIds } from '../engine/learn.ts'
import { categoryLabel } from '../engine/text.ts'
import { MoveHit } from './MoveInfo.tsx'
import { nextSlotCost, runStarterIds, starterOwned, unlockStartSlot } from '../engine/collection.ts'
import { divineClass, TalentBadge, TierMark } from './TalentBadge.tsx'
import { startRun } from '../engine/campaign.ts'
import {
  SAVE_VERSION,
  SLOT_COUNT,
  browserStore,
  deleteSlot,
  emptySlot,
  loadSlot,
  writeSlot,
  type MetaStats,
  type SlotFile,
} from '../engine/save.ts'
import { GachaScreen, PetLab } from './CollectionScreen.tsx'
import { EquipmentShop } from './EquipmentShop.tsx'
import { RelicDex } from './RelicDex.tsx'
import { equipmentById } from '../../data/equipment.ts'
import { assignEquipment } from '../engine/equipment.ts'
import { PetSprite } from './PetSprite.tsx'

export function SaveScreen({ onBack, onOpen }: { onBack: () => void; onOpen: (slot: number) => void }) {
  const [files, setFiles] = useState(() => readAll())
  const [confirm, setConfirm] = useState<number | null>(null)
  const [draft, setDraft] = useState<{ slot: number; name: string; owned: MetaStats['owned'] } | null>(null)
  const [panel, setPanel] = useState<{ slot: number; kind: 'gacha' | 'lab' | 'relics' | 'gear' } | null>(null)

  function refresh() {
    setFiles(readAll())
  }

  if (panel) {
    const file = files[panel.slot]
    if (!file) return null
    const saveMeta = (meta: MetaStats) => {
      const next = { ...file, meta }
      writeSlot(browserStore(), panel.slot, next)
      refresh()
    }
    if (panel.kind === 'gacha') {
      return <GachaScreen meta={file.meta} onBack={() => setPanel(null)} onSave={saveMeta} />
    }
    if (panel.kind === 'relics') {
      return <RelicDex discovered={file.meta.discoveredRelics} onBack={() => setPanel(null)} />
    }
    if (panel.kind === 'gear') {
      return <EquipmentShop meta={file.meta} onBack={() => setPanel(null)} onSave={saveMeta} />
    }
    return <PetLab meta={file.meta} onBack={() => setPanel(null)} onSave={saveMeta} />
  }

  if (draft) {
    const previous = files[draft.slot] ?? emptySlot()
    const ownedIds = draft.owned.map((pet) => pet.speciesId)
    const slots = previous.meta.startSlots
    return (
      <StarterPick
        title={ownedIds.length > 0 ? `最多带 ${slots} 只已拥有的灵兽` : '选一只 1 级的灵兽出发'}
        allowed={ownedIds.length > 0 ? ownedIds : undefined}
        slots={slots}
        points={previous.meta.points}
        talents={Object.fromEntries(draft.owned.map((pet) => [pet.speciesId, pet.talent]))}
        onBack={() => setDraft(null)}
        onUnlock={() => {
          const result = unlockStartSlot(previous.meta.points, previous.meta.startSlots)
          if (!result.ok) return
          writeSlot(browserStore(), draft.slot, {
            ...previous,
            meta: { ...previous.meta, points: result.points, startSlots: result.slots },
          })
          refresh()
        }}
        equipment={previous.meta.equipment}
        loadout={previous.meta.equipmentLoadout}
        onAssign={(speciesId, equipmentId) => {
          const equipmentLoadout = assignEquipment(previous.meta.equipmentLoadout, speciesId, equipmentId)
          writeSlot(browserStore(), draft.slot, { ...previous, meta: { ...previous.meta, equipmentLoadout } })
          refresh()
        }}
        onPick={(speciesIds, name) => {
          const seed = Math.floor(Math.random() * 0x7fffffff) + 1
          const owned =
            previous.meta.owned.length > 0
              ? previous.meta.owned
              : [starterOwned(speciesIds[0] ?? '')]
          const run = startRun(name || draft.name, speciesIds, seed, owned, slots, previous.meta.equipmentLoadout)
          writeSlot(browserStore(), draft.slot, {
            version: SAVE_VERSION,
            name: run.name,
            meta: { ...previous.meta, owned, gachaCursor: previous.meta.gachaCursor || seed },
            run,
          })
          onOpen(draft.slot)
        }}
      />
    )
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>闯关存档</strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">三个档位存在这台设备上。打完一关或领完奖励会自动保存。关掉页面再进来，从存档接着走。</p>
        <div className="slot-list">
          {files.map((file, slot) => {
            const run = file.run
            return (
              <article key={slot} className="slot-card">
                <header>
                  <b>{run ? run.name : `空档 ${slot + 1}`}</b>
                  <small>
                    最好 {file.meta.bestStage} 关 · {file.meta.points} 点 · 出战 {file.meta.startSlots}
                  </small>
                </header>
                {run?.status === 'active' && (
                  <p>
                    第 {run.stage} 关 · 通关 {run.cleared} · {run.party.length} 只灵兽
                  </p>
                )}
                {run?.status === 'ended' && <p>{run.summary || '这趟旅程已经结束。'}</p>}
                {!run && <p>还没有旅程。</p>}
                <div className="command-row">
                  {run?.status === 'active' ? (
                    <button type="button" className="btn" onClick={() => onOpen(slot)}>
                      继续
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setDraft({ slot, name: run?.name || file.name || `旅程${slot + 1}`, owned: file.meta.owned })}
                    >
                      {run ? '再来一次' : '新的旅程'}
                    </button>
                  )}
                  {file.meta.owned.length > 0 && (
                    <>
                      <SlotUnlock
                        points={file.meta.points}
                        slots={file.meta.startSlots}
                        onUnlock={() => {
                          const result = unlockStartSlot(file.meta.points, file.meta.startSlots)
                          if (!result.ok) return
                          writeSlot(browserStore(), slot, {
                            ...file,
                            meta: { ...file.meta, points: result.points, startSlots: result.slots },
                          })
                          refresh()
                        }}
                      />
                      <button type="button" className="btn ghost dark" onClick={() => setPanel({ slot, kind: 'gacha' })}>
                        抽卡
                      </button>
                      <button type="button" className="btn ghost dark" onClick={() => setPanel({ slot, kind: 'lab' })}>
                        强化
                      </button>
                      <button type="button" className="btn ghost dark" onClick={() => setPanel({ slot, kind: 'relics' })}>
                        遗物图鉴
                      </button>
                      <button type="button" className="btn ghost dark" onClick={() => setPanel({ slot, kind: 'gear' })}>
                        装备商店
                      </button>
                    </>
                  )}
                  {(run || file.meta.owned.length > 0) && (
                    <button type="button" className="btn ghost dark" onClick={() => setConfirm(slot)}>
                      删除
                    </button>
                  )}
                </div>
                {confirm === slot && (
                  <div className="confirm">
                    <p>删掉「{run?.name}」？最好成绩也会清掉。</p>
                    <div className="command-row">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          deleteSlot(browserStore(), slot)
                          setConfirm(null)
                          refresh()
                        }}
                      >
                        确认删除
                      </button>
                      <button type="button" className="btn ghost dark" onClick={() => setConfirm(null)}>
                        留下
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function SlotUnlock({ points, slots, onUnlock }: { points: number; slots: number; onUnlock: () => void }) {
  const cost = nextSlotCost(slots)
  return (
    <button type="button" className="btn ghost dark" disabled={cost === null || points < cost} onClick={onUnlock}>
      {cost === null ? '出战位已满（6）' : `扩容 · ${cost} 点 / 余 ${points}`}
    </button>
  )
}

export function StarterPick({
  title,
  onBack,
  onPick,
  allowed,
  slots = 1,
  points = 0,
  onUnlock,
  talents,
  equipment = [],
  loadout = {},
  onAssign,
}: {
  title: string
  onBack: () => void
  onPick: (speciesIds: string[], name: string) => void
  allowed?: string[]
  slots?: number
  points?: number
  onUnlock?: () => void
  talents?: Record<string, string | undefined>
  equipment?: string[]
  loadout?: Record<string, string>
  onAssign?: (speciesId: string, equipmentId: string | null) => void
}) {
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const cost = nextSlotCost(slots)

  function toggle(id: string) {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((pet) => pet !== id)
      if (current.length >= slots) return current
      return [...current, id]
    })
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>
          开局 {picked.length}/{slots}
        </strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">{title}。点选顺序就是出场顺序，不能重复。1 级带着三招，长按招式看说明。</p>
        {onUnlock && (
          <button type="button" className="btn ghost dark" disabled={cost === null || points < cost} onClick={onUnlock}>
            {cost === null ? `出战位已满（6），余额 ${points} 点` : `增加出战位 · ${cost} 点，余额 ${points}`}
          </button>
        )}
        <label className="name-field">
          旅程名字
          <input value={name} maxLength={12} placeholder="比如：夜路" onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="starter-list">
          {runStarterIds(allowed)
            .map((id) => species.find((pet) => pet.id === id))
            .filter((pet) => pet !== undefined)
            .map((pet) => {
              const order = picked.indexOf(pet.id)
              return (
                <button
                  key={pet.id}
                  type="button"
                  className={`${order >= 0 ? 'card on' : 'card'} ${divineClass(pet.id)}`}
                  onClick={() => toggle(pet.id)}
                >
                  <PetSprite id={pet.id} />
                  <span>
                    <b>
                      {order >= 0 ? `${order + 1}. ` : ''}
                      {pet.name} <TierMark speciesId={pet.id} /> {talents?.[pet.id] && <TalentBadge talent={talents[pet.id]} />}
                    </b>
                    <small className="chips tight">
                      {pet.types.map((typeId) => (
                        <i key={typeId} className="type-chip" style={{ background: typeById(typeId)?.color }}>
                          {typeById(typeId)?.name}
                        </i>
                      ))}
                    </small>
                    <span className="move-list">
                      {startingMoveIds(pet.id).map((id) => {
                        const move = moveById(id)
                        if (!move) return null
                        return (
                          <MoveHit key={id} move={move} pp={move.pp} maxPp={move.pp}>
                            <b>{move.name}</b>
                            <span>
                              {typeById(move.type)?.name} · {categoryLabel[move.category]}
                            </span>
                          </MoveHit>
                        )
                      })}
                    </span>
                    {onAssign && (
                      <label className="gear-pick" onClick={(event) => event.stopPropagation()}>
                        装备
                        <select
                          value={loadout[pet.id] ?? ''}
                          onChange={(event) => onAssign(pet.id, event.target.value || null)}
                        >
                          <option value="">不带</option>
                          {equipment.map((id) => {
                            const item = equipmentById(id)
                            const holder = Object.entries(loadout).find(([, gear]) => gear === id)?.[0]
                            const taken = holder && holder !== pet.id ? '（已给别人）' : ''
                            return (
                              <option key={id} value={id}>
                                {item?.name ?? id}
                                {taken}
                              </option>
                            )
                          })}
                        </select>
                      </label>
                    )}
                  </span>
                </button>
              )
            })}
        </div>
        <div className="dock-plain">
          <button
            type="button"
            className="btn block"
            disabled={picked.length === 0}
            onClick={() => onPick(picked, name)}
          >
            带 {picked.length} 只出发
          </button>
        </div>
      </div>
    </section>
  )
}

function readAll(): SlotFile[] {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => {
    const loaded = loadSlot(browserStore(), slot)
    return loaded.ok ? loaded.file : { ...emptySlot(), name: '损坏的存档' }
  })
}
