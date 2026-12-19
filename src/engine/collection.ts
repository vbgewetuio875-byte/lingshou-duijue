import { abilityAwakenRules, abilityStage, type AbilityStage } from '../../data/abilityAwaken.ts'
import {
  awakenRules,
  collectionRules,
  enhanceRules,
  gachaRules,
  pointRules,
  startSlotRules,
  talentRules,
  type StatKey,
} from '../../data/collection.ts'
import { species, speciesById, type StatBlock } from '../../data/pets.ts'
import type { Rng } from './rng.ts'

export interface OwnedPet {
  speciesId: string
  bonus: StatBlock
  /** 缺省时当作平凡。旧档迁移也是平凡。 */
  talent?: string
  /** 缺省或 false 表示还没觉醒。旧档也是没觉醒。 */
  awakened?: boolean
  /** 特性阶。缺省是一阶。只有 2 和 3 会写进存档。 */
  abilityStage?: 2 | 3
}

export function zeroBonus(): StatBlock {
  return { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
}

export function talentById(id: string | undefined) {
  return talentRules.tiers.find((tier) => tier.id === id) ?? talentRules.tiers.find((tier) => tier.id === talentRules.starter)!
}

export function talentModifier(id: string | undefined): number {
  return talentById(id).modifier
}

export function talentRank(id: string | undefined): number {
  const index = talentRules.tiers.findIndex((tier) => tier.id === (id ?? talentRules.starter))
  return index < 0 ? talentRules.tiers.findIndex((tier) => tier.id === talentRules.starter) : index
}

export function rollTalent(rng: Rng): string {
  const roll = rng.next()
  let cursor = 0
  for (const tier of talentRules.tiers) {
    cursor += tier.rate
    if (roll < cursor) return tier.id
  }
  return talentRules.tiers[talentRules.tiers.length - 1]!.id
}

export function starterOwned(speciesId: string): OwnedPet {
  return { speciesId, bonus: zeroBonus(), talent: talentRules.starter }
}

export interface PointAward {
  cleared: number
  total: number
  lines: string[]
}

/** 按已通关关数结算点数。0 关是 0 点。 */
export function pointsForClear(cleared: number): PointAward {
  const stages = Math.max(0, Math.floor(cleared))
  const lines: string[] = []
  const base = stages * pointRules.perStage
  if (stages > 0) lines.push(`通关 ${stages} 关，每关 ${pointRules.perStage} 点，共 ${base} 点。`)
  let bonus = 0
  for (const mark of pointRules.milestones) {
    if (mark.every <= 0) continue
    const hits = Math.floor(stages / mark.every)
    if (hits <= 0) continue
    const gain = hits * mark.bonus
    bonus += gain
    lines.push(`每 ${mark.every} 关额外 ${mark.bonus} 点 × ${hits}，共 ${gain} 点。`)
  }
  const total = base + bonus
  if (stages === 0) lines.push('还没有通关，没有点数。')
  return { cleared: stages, total, lines }
}

export function baseTotal(speciesId: string): number {
  const pet = speciesById(speciesId)
  if (!pet) return 0
  const base = pet.base
  return base.hp + base.atk + base.def + base.spa + base.spd + base.spe
}

export function tierForTotal(total: number): (typeof gachaRules.tiers)[number] {
  const ladder = gachaRules.tiers.filter((tier) => tier.maxTotal > 0)
  const found = ladder.find((tier) => total <= tier.maxTotal)
  return found ?? ladder[ladder.length - 1]!
}

function designedTier(): (typeof gachaRules.tiers)[number] {
  return gachaRules.tiers.find((tier) => tier.name === '绝品') ?? pityTier()
}

export function tierOf(speciesId: string): (typeof gachaRules.tiers)[number] {
  const pet = speciesById(speciesId)
  if (pet?.gachaTier) {
    const named = gachaRules.tiers.find((tier) => tier.id === pet.gachaTier)
    if (named) return named
  }
  if (pet?.userDesigned) return designedTier()
  return tierForTotal(baseTotal(speciesId))
}

/** 表里最高的一档。保底不看这个，神品比绝品高，但保底仍是绝品。 */
export function topTier() {
  return gachaRules.tiers[gachaRules.tiers.length - 1]!
}

export function pityTier(): (typeof gachaRules.tiers)[number] {
  return gachaRules.tiers.find((tier) => tier.pity) ?? designedTier()
}

export function gachaWeightSum(): number {
  return gachaRules.tiers.reduce((sum, tier) => sum + tier.weight, 0)
}

/** 把权重写成百分数。100/20000 是 0.5%。 */
export function gachaRateText(weight: number, sum = gachaWeightSum()): string {
  const milli = Math.round((weight * 100000) / sum)
  const whole = Math.floor(milli / 1000)
  const frac = String(milli % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '')
  return frac.length > 0 ? `${whole}.${frac}%` : `${whole}%`
}

export function speciesInTier(tierId: string): string[] {
  return species.filter((pet) => tierOf(pet.id).id === tierId).map((pet) => pet.id)
}

export function owns(owned: readonly OwnedPet[], speciesId: string): boolean {
  return owned.some((pet) => pet.speciesId === speciesId)
}

export function canStartWith(owned: readonly OwnedPet[], speciesId: string): boolean {
  return owns(owned, speciesId)
}

/**
 * 出发时能选的灵兽。
 * 还没有图鉴时，是全部灵兽去掉只能抽卡的那些，这是建档时的一次选择。
 * 已经拥有之后，抽到的也能带上，和别的已拥有灵兽一样。
 */
export function runStarterIds(ownedIds?: readonly string[]): string[] {
  if (ownedIds && ownedIds.length > 0) {
    const owned = new Set(ownedIds)
    return species.filter((pet) => owned.has(pet.id)).map((pet) => pet.id)
  }
  return species.filter((pet) => !pet.gachaOnly).map((pet) => pet.id)
}

export function awakenPet(
  state: { points: number; owned: OwnedPet[] },
  speciesId: string,
): { ok: true; state: { points: number; owned: OwnedPet[] } } | { ok: false; error: string } {
  const pet = state.owned.find((entry) => entry.speciesId === speciesId)
  if (!pet) return { ok: false, error: '还没有这只灵兽。' }
  if (pet.awakened) return { ok: false, error: '已经觉醒过了。' }
  if (!awakenRules.tiers.includes(tierOf(speciesId).id)) return { ok: false, error: '只有绝品和神品可以觉醒。' }
  if (state.points < awakenRules.cost) return { ok: false, error: '点数不够。' }
  return {
    ok: true,
    state: {
      points: state.points - awakenRules.cost,
      owned: state.owned.map((entry) => (entry.speciesId === speciesId ? { ...entry, awakened: true } : entry)),
    },
  }
}

export function abilityAwakenBlock(pet: OwnedPet, points: number): string | null {
  if (!awakenRules.tiers.includes(tierOf(pet.speciesId).id)) return '只有绝品和神品可以觉醒特性。'
  const stage = abilityStage(pet.abilityStage)
  if (stage >= 3) return null
  const cost = stage === 1 ? abilityAwakenRules.stage2Cost : abilityAwakenRules.stage3Cost
  if (stage === 2 && !abilityAwakenRules.stage3Talents.includes(pet.talent ?? talentRules.starter)) {
    return '三阶需要精英或卓越天赋。'
  }
  if (points < cost) return '点数不够。'
  return null
}

/** 特性升一阶。一阶升二阶花 1000。二阶升三阶花 2000，而且天赋要是精英或卓越。 */
export function advanceAbility(
  state: { points: number; owned: OwnedPet[] },
  speciesId: string,
): { ok: true; state: { points: number; owned: OwnedPet[] } } | { ok: false; error: string } {
  const pet = state.owned.find((entry) => entry.speciesId === speciesId)
  if (!pet) return { ok: false, error: '还没有这只灵兽。' }
  const stage = abilityStage(pet.abilityStage)
  if (stage >= 3) return { ok: false, error: '特性已经是三阶。' }
  const block = abilityAwakenBlock(pet, state.points)
  if (block) return { ok: false, error: block }
  const next: AbilityStage = stage === 1 ? 2 : 3
  const cost = stage === 1 ? abilityAwakenRules.stage2Cost : abilityAwakenRules.stage3Cost
  return {
    ok: true,
    state: {
      points: state.points - cost,
      owned: state.owned.map((entry) => (entry.speciesId === speciesId ? { ...entry, abilityStage: next } : entry)),
    },
  }
}

export interface GachaCard {
  speciesId: string
  tierId: string
  tierName: string
  talent: string
  duplicate: boolean
  /** 重复且新天赋更高时，已拥有的那只被升档。 */
  upgraded: boolean
  refund: number
}

export interface GachaState {
  points: number
  pity: number
  owned: OwnedPet[]
}

/** 抽 1 张或 10 张。点数不够时原样返回。十连只收 tenCost。 */
export function drawPets(
  state: GachaState,
  count: 1 | 10,
  rng: Rng,
): { state: GachaState; cards: GachaCard[]; error?: string } {
  const cost = count === 10 ? gachaRules.tenCost : gachaRules.cost
  if (state.points < cost) return { state, cards: [], error: '点数不够。' }
  let points = state.points - cost
  let pity = state.pity
  const owned = state.owned.map((pet) => ({ ...pet, bonus: { ...pet.bonus } }))
  const cards: GachaCard[] = []
  const guaranteed = pityTier()
  for (let n = 0; n < count; n += 1) {
    const forced = pity + 1 >= gachaRules.pity
    const tier = forced ? guaranteed : rollTier(rng)
    const pool = speciesInTier(tier.id)
    const speciesId = rng.pick(pool.length > 0 ? pool : species.map((pet) => pet.id))
    const talent = rollTalent(rng)
    const duplicate = owns(owned, speciesId)
    const refund = duplicate ? Math.floor(gachaRules.cost * gachaRules.duplicateRefund) : 0
    let upgraded = false
    if (duplicate) {
      points += refund
      const kept = owned.find((pet) => pet.speciesId === speciesId)
      if (kept && talentRank(talent) > talentRank(kept.talent)) {
        kept.talent = talent
        upgraded = true
      }
    } else {
      owned.push({ speciesId, bonus: zeroBonus(), talent })
    }
    pity = tier.id === guaranteed.id ? 0 : pity + 1
    cards.push({ speciesId, tierId: tier.id, tierName: tier.name, talent, duplicate, upgraded, refund })
  }
  return { state: { points, pity, owned }, cards }
}

export function rollGachaTier(rng: Rng): (typeof gachaRules.tiers)[number] {
  return rollTier(rng)
}

function rollTier(rng: Rng): (typeof gachaRules.tiers)[number] {
  const sum = gachaWeightSum()
  const roll = rng.next() * sum
  let cursor = 0
  for (const tier of gachaRules.tiers) {
    cursor += tier.weight
    if (roll < cursor) return tier
  }
  return gachaRules.tiers[gachaRules.tiers.length - 1]!
}

export function enhancedBase(speciesId: string, bonus: StatBlock | undefined): StatBlock {
  const pet = speciesById(speciesId)
  const base = pet?.base ?? zeroBonus()
  const extra = bonus ?? zeroBonus()
  return {
    hp: capStat(base.hp + extra.hp),
    atk: capStat(base.atk + extra.atk),
    def: capStat(base.def + extra.def),
    spa: capStat(base.spa + extra.spa),
    spd: capStat(base.spd + extra.spd),
    spe: capStat(base.spe + extra.spe),
  }
}

function capStat(value: number): number {
  return Math.max(1, Math.min(enhanceRules.cap, Math.floor(value)))
}

/** 强化封顶之后再加上天赋。结果至少为 1，可以超过 150。 */
export function finalBase(speciesId: string, bonus: StatBlock | undefined, talent?: string): StatBlock {
  const enhanced = enhancedBase(speciesId, bonus)
  const mod = talentModifier(talent)
  const apply = (value: number) => Math.max(1, value + mod)
  return {
    hp: apply(enhanced.hp),
    atk: apply(enhanced.atk),
    def: apply(enhanced.def),
    spa: apply(enhanced.spa),
    spd: apply(enhanced.spd),
    spe: apply(enhanced.spe),
  }
}

/** 把当前这项种族值再加 1 要花的点数。current 是已经加上强化后的值。 */
export function enhanceCost(current: number): number {
  return enhanceRules.baseCost + enhanceRules.perPoint * current
}

export function enhanceStat(
  state: GachaState,
  speciesId: string,
  stat: StatKey,
): { state: GachaState; ok: boolean; cost: number; error?: string } {
  const pet = speciesById(speciesId)
  const owned = state.owned.find((entry) => entry.speciesId === speciesId)
  if (!pet || !owned) return { state, ok: false, cost: 0, error: '还没有这只灵兽。' }
  const current = enhancedBase(speciesId, owned.bonus)[stat]
  if (current >= enhanceRules.cap) return { state, ok: false, cost: 0, error: '这项已经到 150。' }
  const cost = enhanceCost(current)
  if (state.points < cost) return { state, ok: false, cost, error: '点数不够。' }
  const nextOwned = state.owned.map((entry) =>
    entry.speciesId === speciesId ? { ...entry, bonus: { ...entry.bonus, [stat]: entry.bonus[stat] + 1 } } : entry,
  )
  return { state: { ...state, points: state.points - cost, owned: nextOwned }, ok: true, cost }
}

/**
 * 路上招募要不要进永久图鉴。默认不进。
 * rules 传进来是为了测试开关，游戏里用 data 里的默认值。
 */
/** 再解锁一个出战位要多少点。已经满了就返回 null。 */
export function nextSlotCost(slots: number): number | null {
  const current = Math.max(1, Math.floor(slots))
  if (current >= startSlotRules.max) return null
  return startSlotRules.step * current
}

export function unlockStartSlot(
  points: number,
  slots: number,
): { points: number; slots: number; ok: boolean; cost: number; error?: string } {
  const current = Math.max(1, Math.min(startSlotRules.max, Math.floor(slots)))
  const cost = nextSlotCost(current)
  if (cost === null) return { points, slots: startSlotRules.max, ok: false, cost: 0, error: '出战位已经满了。' }
  if (points < cost) return { points, slots: current, ok: false, cost, error: '点数不够。' }
  return { points: points - cost, slots: current + 1, ok: true, cost }
}

export function grantRecruit(
  owned: readonly OwnedPet[],
  speciesId: string,
  becomeOwned = collectionRules.recruitBecomesOwned,
): OwnedPet[] {
  if (!becomeOwned || owns(owned, speciesId) || !speciesById(speciesId)) return owned.map((pet) => ({ ...pet, bonus: { ...pet.bonus } }))
  return [...owned.map((pet) => ({ ...pet, bonus: { ...pet.bonus } })), { speciesId, bonus: zeroBonus() }]
}
