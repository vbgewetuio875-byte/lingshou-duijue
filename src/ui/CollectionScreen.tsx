import { useState } from 'react'
import { abilityAwakenRules, abilityBattleName, abilityStage, abilityStageDescription, abilityStageText } from '../../data/abilityAwaken.ts'
import { abilityById } from '../../data/abilities.ts'
import { awakenRules, enhanceRules, gachaRules, statKeys, statLabels, type StatKey } from '../../data/collection.ts'
import { learnsets } from '../../data/learnsets.ts'
import { moveById } from '../../data/moves.ts'
import { speciesById } from '../../data/pets.ts'
import { typeById } from '../../data/types.ts'
import {
  abilityAwakenBlock,
  advanceAbility,
  awakenPet,
  drawPets,
  enhanceCost,
  enhanceStat,
  enhancedBase,
  finalBase,
  gachaRateText,
  gachaWeightSum,
  speciesInTier,
  talentById,
  tierOf,
  type GachaCard,
} from '../engine/collection.ts'
import { exclusiveMoveId } from '../engine/learn.ts'
import { rngFromState } from '../engine/rng.ts'
import type { MetaStats } from '../engine/save.ts'
import { MoveHit } from './MoveInfo.tsx'
import { AbilityNote, PetSprite } from './PetSprite.tsx'
import { categoryLabel } from '../engine/text.ts'
import { typePriorityBonus } from '../engine/ability.ts'
import { divineClass, TalentBadge, TierMark } from './TalentBadge.tsx'

export function GachaScreen({
  meta,
  onBack,
  onSave,
}: {
  meta: MetaStats
  onBack: () => void
  onSave: (meta: MetaStats) => void
}) {
  const [cards, setCards] = useState<GachaCard[] | null>(null)
  const [note, setNote] = useState('')
  const left = Math.max(0, gachaRules.pity - meta.pity)

  function pull(count: 1 | 10) {
    const box = { seed: meta.gachaCursor >>> 0 || 1 }
    const result = drawPets(meta, count, rngFromState(box))
    if (result.error) {
      setNote(result.error)
      return
    }
    setNote('')
    setCards(result.cards)
    onSave({ ...meta, ...result.state, gachaCursor: box.seed })
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>抽卡 · {meta.points} 点</strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">
          单抽 {gachaRules.cost} 点，十连 {gachaRules.tenCost} 点。再 {left} 次必出绝品。重复的退回 {Math.floor(gachaRules.cost * gachaRules.duplicateRefund)} 点。保底只出绝品，不出神品。
        </p>
        <ul className="rate-table" aria-label="抽卡概率">
          {[...gachaRules.tiers].reverse().map((tier) => (
            <li key={tier.id} className={`rate-row tier-${tier.id}`}>
              <b>{tier.name}</b>
              <span>
                {gachaRateText(tier.weight, gachaWeightSum())}
                {tier.id === 'divine' && speciesInTier(tier.id).length > 1 && (
                  <small>
                    {speciesInTier(tier.id)
                      .map((id) => {
                        const share = tier.weight / speciesInTier(tier.id).length
                        return `${speciesById(id)?.name ?? id} ${gachaRateText(share, gachaWeightSum())}`
                      })
                      .join(' · ')}
                  </small>
                )}
              </span>
            </li>
          ))}
        </ul>
        {note && <p className="hint">{note}</p>}
        <div className="command-row">
          <button type="button" className="btn" disabled={meta.points < gachaRules.cost} onClick={() => pull(1)}>
            抽一张
          </button>
          <button type="button" className="btn" disabled={meta.points < gachaRules.tenCost} onClick={() => pull(10)}>
            十连
          </button>
        </div>
        {cards && (
          <div className="gacha-grid">
            {cards.map((card, index) => {
              const pet = speciesById(card.speciesId)
              return (
                <article key={`${card.speciesId}-${index}`} className="gacha-flip" style={{ animationDelay: `${index * 90}ms` }}>
                  <div className="gacha-inner">
                    <div className="gacha-back">?</div>
                    <div className={`gacha-front tier-${card.tierId}`}>
                      {card.tierId === 'divine' && <TierMark speciesId={card.speciesId} />}
                      <PetSprite id={card.speciesId} />
                      <b>{pet?.name}</b>
                      <TalentBadge talent={card.talent} />
                      <small>
                        {card.tierName}
                        {card.duplicate
                          ? ` · 重复 +${card.refund}${card.upgraded ? ` · 天赋升为${talentById(card.talent).name}` : ''}`
                          : ' · 新入队'}
                      </small>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function AbilityAwakenRow({
  points,
  speciesId,
  talent,
  stage,
  onAwaken,
}: {
  points: number
  speciesId: string
  talent: string | undefined
  stage: 2 | 3 | undefined
  onAwaken: () => void
}) {
  const allowed = awakenRules.tiers.includes(tierOf(speciesId).id)
  const ability = abilityById(speciesById(speciesId)?.ability)
  const text = ability ? abilityStageText[ability.id] : undefined
  if (!allowed || !ability || !text) return null
  const current = abilityStage(stage)
  const next = current === 1 ? text.stage2 : current === 2 ? text.stage3 : ''
  const cost = current === 1 ? abilityAwakenRules.stage2Cost : abilityAwakenRules.stage3Cost
  const block = abilityAwakenBlock({ speciesId, bonus: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, talent, abilityStage: stage }, points)
  return (
    <div className="enhance-row ability-awaken">
      <span>
        特性 · {abilityBattleName(ability.name, current)}
        <small> 当前：{abilityStageDescription(ability.id, current, ability.description)}</small>
        {current < 3 && <small> 下一阶：{next}</small>}
        {current === 2 && block && <small> {block}</small>}
      </span>
      {current >= 3 ? (
        <span className="badge divine">三阶</span>
      ) : (
        <button type="button" className="btn" disabled={Boolean(block)} onClick={onAwaken}>
          {cost} 点
        </button>
      )}
    </div>
  )
}

function AwakenRow({
  points,
  speciesId,
  awakened,
  onAwaken,
}: {
  points: number
  speciesId: string
  awakened: boolean
  onAwaken: () => void
}) {
  const allowed = awakenRules.tiers.includes(tierOf(speciesId).id)
  const move = moveById(exclusiveMoveId(speciesId) ?? '')
  if (!allowed || !move) return null
  return (
    <div className="enhance-row">
      <span>
        专属 · {move.name}
        <small> {awakened ? '开局就会这招' : `觉醒后开局学会，花费 ${awakenRules.cost} 点`}</small>
      </span>
      {awakened ? (
        <span className="badge awaken">已觉醒</span>
      ) : (
        <button type="button" className="btn" disabled={points < awakenRules.cost} onClick={onAwaken}>
          {awakenRules.cost} 点
        </button>
      )}
    </div>
  )
}

export function PetLab({
  meta,
  onBack,
  onSave,
}: {
  meta: MetaStats
  onBack: () => void
  onSave: (meta: MetaStats) => void
}) {
  const [picked, setPicked] = useState(meta.owned[0]?.speciesId ?? '')
  const owned = meta.owned.find((pet) => pet.speciesId === picked) ?? meta.owned[0]
  const pet = speciesById(owned?.speciesId ?? '')
  const current = owned && pet ? enhancedBase(owned.speciesId, owned.bonus) : null
  const finals = owned && pet ? finalBase(owned.speciesId, owned.bonus, owned.talent) : null
  const talentMod = talentById(owned?.talent).modifier

  function raise(stat: StatKey) {
    if (!owned) return
    const result = enhanceStat(meta, owned.speciesId, stat)
    if (!result.ok) return
    onSave({ ...meta, ...result.state })
  }

  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>强化 · {meta.points} 点</strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">
          每项种族值最高 {enhanceRules.cap}。从当前值再加 1 要花 {enhanceRules.baseCost} + 当前值 × {enhanceRules.perPoint} 点。只在这个存档的闯关里生效。
        </p>
        <div className="starter-list">
          {meta.owned.map((entry) => {
            const species = speciesById(entry.speciesId)
            return (
              <button
                key={entry.speciesId}
                type="button"
                className={`${entry.speciesId === owned?.speciesId ? 'card on' : 'card'} ${divineClass(entry.speciesId)}`}
                onClick={() => setPicked(entry.speciesId)}
              >
                <PetSprite id={entry.speciesId} />
                <span>
                  <b>
                    {species?.name} <TierMark speciesId={entry.speciesId} />
                  </b>
                  <small>
                    {tierOf(entry.speciesId).name} · <TalentBadge talent={entry.talent} />
                  </small>
                </span>
              </button>
            )
          })}
        </div>
        {current && finals && pet && owned && (
          <div className={`slot-card ${pet ? divineClass(pet.id) : ''}`}>
            <p>
              <TalentBadge talent={owned.talent} />
              <span className="hint">
                {' '}
                天赋 {talentMod >= 0 ? `+${talentMod}` : talentMod}，加在 150 上限之后。
              </span>
            </p>
            {statKeys.map((stat) => {
              const value = current[stat]
              const cost = enhanceCost(value)
              const capped = value >= 150
              return (
                <div key={stat} className="enhance-row">
                  <span>
                    {statLabels[stat]} {finals[stat]}
                    <small>
                      {' '}
                      原 {pet.base[stat]} · 强化 {value} · 天赋 {talentMod >= 0 ? `+${talentMod}` : talentMod}
                    </small>
                  </span>
                  <button type="button" className="btn" disabled={capped || meta.points < cost} onClick={() => raise(stat)}>
                    {capped ? '已满' : `${cost} 点`}
                  </button>
                </div>
              )
            })}
            <AbilityNote abilityId={pet.ability} stage={owned.abilityStage} />
            <AbilityAwakenRow
              points={meta.points}
              speciesId={owned.speciesId}
              talent={owned.talent}
              stage={owned.abilityStage}
              onAwaken={() => {
                const result = advanceAbility(meta, owned.speciesId)
                if (!result.ok) return
                onSave({ ...meta, ...result.state })
              }}
            />
            <AwakenRow
              points={meta.points}
              speciesId={owned.speciesId}
              awakened={owned.awakened === true}
              onAwaken={() => {
                const result = awakenPet(meta, owned.speciesId)
                if (!result.ok) return
                onSave({ ...meta, ...result.state })
              }}
            />
            <small className="chips tight">
              {pet.types.map((typeId) => (
                <i key={typeId} className="type-chip" style={{ background: typeById(typeId)?.color }}>
                  {typeById(typeId)?.name}
                </i>
              ))}
            </small>
            <p className="hint">长按招式看说明。</p>
            <ul className="move-list">
              {(learnsets[pet.id] ?? []).map((row) => {
                const move = moveById(row.move)
                if (!move) return null
                const priority = move.priority + typePriorityBonus({ abilityId: pet.ability ?? null }, move)
                const type = typeById(move.type)
                return (
                  <MoveHit key={`${row.level}-${row.move}`} tag="li" move={move} pp={move.pp} maxPp={move.pp} priority={priority}>
                    <b>
                      Lv.{row.level} {move.name}
                      {move.exclusive ? ' 专属' : ''}
                    </b>
                    <span>
                      {type?.name} · {categoryLabel[move.category]} · PP {move.pp}
                    </span>
                  </MoveHit>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
