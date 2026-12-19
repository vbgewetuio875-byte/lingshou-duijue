import { useEffect, useState } from 'react'
import { abilityById } from '../../data/abilities.ts'
import { moveById } from '../../data/moves.ts'
import { presetFoeIds, species, speciesById } from '../../data/pets.ts'
import { typeById } from '../../data/types.ts'
import { monFromSpecies } from '../engine/mon.ts'
import { createRng } from '../engine/rng.ts'
import { typePriorityBonus } from '../engine/ability.ts'
import { categoryLabel } from '../engine/text.ts'
import { SLOT_COUNT, browserStore, loadSlot } from '../engine/save.ts'
import { PetSprite } from './PetSprite.tsx'
import { divineClass, TierMark } from './TalentBadge.tsx'
import { MoveHit } from './MoveInfo.tsx'
import { TypeChart } from './TypeChart.tsx'

export interface BattleSetup {
  playerIds: string[]
  foeIds: string[]
  level: number
  seed: number
  stages?: Record<string, number>
  format?: 'singles' | 'doubles'
}

const statRows = [
  ['hp', 'HP'],
  ['atk', '攻击'],
  ['def', '防御'],
  ['spa', '特攻'],
  ['spd', '特防'],
  ['spe', '速度'],
] as const

export function TeamScreen({
  onBack,
  onStart,
}: {
  onBack: () => void
  onStart: (setup: BattleSetup) => void
}) {
  const [level, setLevel] = useState(50)
  const [mode, setMode] = useState<'preset' | 'random'>('preset')
  const [format, setFormat] = useState<'singles' | 'doubles'>('singles')
  const [party, setParty] = useState<string[]>(['fox', 'deer', 'bird'])
  const [chart, setChart] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 1600)
    return () => window.clearTimeout(id)
  }, [toast])

  function toggle(id: string) {
    setParty((current) => {
      if (current.includes(id)) return current.filter((pet) => pet !== id)
      if (current.length >= 6) {
        setToast('队伍已满，最多 6 只。')
        return current
      }
      return [...current, id]
    })
  }

  function begin() {
    if (party.length === 0) {
      setToast('先选至少一只灵兽。')
      return
    }
    const seed = Math.floor(Math.random() * 0x7fffffff) + 1
    const foeCount = format === 'doubles' ? Math.max(2, party.length) : party.length
    const foeIds = mode === 'preset' ? (format === 'doubles' ? [...presetFoeIds, 'fox'].slice(0, Math.max(2, presetFoeIds.length)) : [...presetFoeIds]) : randomIds(foeCount, seed)
    onStart({ playerIds: party, foeIds, level, seed, stages: ownedAbilityStages(), format })
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>编成队伍</strong>
        <button type="button" className="text-btn" onClick={() => setChart(true)}>
          克制
        </button>
      </header>

      <div className="team-controls">
        <div className="stepper" aria-label="对战等级">
          <button type="button" onClick={() => setLevel((value) => Math.max(1, value - 1))} aria-label="降低等级">
            −
          </button>
          <span>Lv.{level}</span>
          <button type="button" onClick={() => setLevel((value) => Math.min(100, value + 1))} aria-label="提高等级">
            +
          </button>
        </div>
        <div className="quick-levels">
          {[5, 50, 100].map((value) => (
            <button
              key={value}
              type="button"
              className={level === value ? 'chip on' : 'chip'}
              onClick={() => setLevel(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="segmented" role="tablist" aria-label="赛制">
          <button type="button" className={format === 'singles' ? 'on' : ''} onClick={() => setFormat('singles')}>
            单打
          </button>
          <button type="button" className={format === 'doubles' ? 'on' : ''} onClick={() => setFormat('doubles')}>
            双打
          </button>
        </div>
        <div className="segmented" role="tablist" aria-label="对手">
          <button type="button" className={mode === 'preset' ? 'on' : ''} onClick={() => setMode('preset')}>
            预设对手
          </button>
          <button type="button" className={mode === 'random' ? 'on' : ''} onClick={() => setMode('random')}>
            随机对手
          </button>
        </div>
        <p className="hint">
          {mode === 'preset'
            ? `预设：${presetFoeIds.map((id) => speciesById(id)?.name ?? id).join('、')}。`
            : '随机抽取与我方相同数量的灵兽。'}
          {format === 'doubles' ? '双打时前两只分别站左位和右位。' : '选择顺序就是出场顺序，第一只先上场。'}
        </p>
      </div>

      <div className="cards">
        {species.map((pet) => {
          const selected = party.indexOf(pet.id)
          const battle = monFromSpecies(pet, level)
          const ability = abilityById(pet.ability)
          return (
            <button
              key={pet.id}
              type="button"
              className={`${selected >= 0 ? 'card selected' : 'card'} ${divineClass(pet.id)}`}
              onClick={() => toggle(pet.id)}
              aria-pressed={selected >= 0}
            >
              {selected >= 0 && <span className="order">{selected + 1}</span>}
              <div className="card-top">
                <PetSprite id={pet.id} />
                <div>
                  <h2>
                    {pet.name} <TierMark speciesId={pet.id} />
                  </h2>
                  <div className="chips">
                    {pet.types.map((typeId) => {
                      const type = typeById(typeId)
                      return (
                        <span key={typeId} className="type-chip" style={{ background: type?.color }}>
                          {type?.name ?? typeId}
                        </span>
                      )
                    })}
                  </div>
                  <p>{pet.blurb}</p>
                  {ability && (
                    <p className="ability">
                      <b>{ability.name}</b>
                      <span>{ability.description}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="stats">
                {statRows.map(([key, label]) => (
                  <div className="stat" key={key}>
                    <span>{label}</span>
                    <i>
                      <b style={{ width: `${Math.min(100, (pet.base[key] / 160) * 100)}%` }} />
                    </i>
                    <em>{battle.stats[key]}</em>
                  </div>
                ))}
              </div>
              <ul className="move-list">
                {pet.moves.map((id) => {
                  const move = moveById(id)
                  if (!move) return null
                  const type = typeById(move.type)
                  const priority = move.priority + typePriorityBonus({ abilityId: pet.ability ?? null }, move)
                  return (
                    <MoveHit key={id} tag="li" move={move} pp={move.pp} maxPp={move.pp} priority={priority}>
                      <b>
                        {move.name}
                        {move.exclusive ? ' 专属' : ''}
                        {priority > 0 ? ` 先+${priority}` : ''}
                      </b>
                      <span>
                        {type?.name} · {categoryLabel[move.category]} · PP {move.pp}
                      </span>
                    </MoveHit>
                  )
                })}
              </ul>
            </button>
          )
        })}
      </div>

      <div className="dock-plain">
        <div className="tray" aria-label="已选队伍">
          {Array.from({ length: 6 }, (_, index) => {
            const id = party[index]
            const pet = id ? speciesById(id) : undefined
            return (
              <div key={index} className={pet ? 'slot filled' : 'slot'}>
                {pet ? <PetSprite id={pet.id} /> : <span>{index === 0 ? '先锋' : index + 1}</span>}
              </div>
            )
          })}
        </div>
        <button type="button" className="btn block" onClick={begin} disabled={party.length === 0}>
          开始对决 · {party.length}/6
        </button>
        {toast && <p className="toast">{toast}</p>}
      </div>
      {chart && <TypeChart onClose={() => setChart(false)} />}
    </section>
  )
}

function ownedAbilityStages(): Record<string, number> {
  const stages: Record<string, number> = {}
  for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
    const loaded = loadSlot(browserStore(), slot)
    if (!loaded.ok) continue
    for (const pet of loaded.file.meta.owned) {
      const stage = pet.abilityStage ?? 1
      stages[pet.speciesId] = Math.max(stages[pet.speciesId] ?? 1, stage)
    }
  }
  return stages
}

function randomIds(count: number, seed: number): string[] {
  const rng = createRng(seed)
  const ids = species.map((pet) => pet.id)
  for (let index = ids.length - 1; index > 0; index -= 1) {
    const swap = rng.int(0, index)
    const current = ids[index]
    ids[index] = ids[swap] ?? current
    ids[swap] = current
  }
  return ids.slice(0, Math.max(1, Math.min(count, ids.length)))
}
