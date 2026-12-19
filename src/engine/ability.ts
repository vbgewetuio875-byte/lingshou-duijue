import { abilityById, type AbilityStat } from '../../data/abilities.ts'
import { abilityBattleName, abilityStage } from '../../data/abilityAwaken.ts'
import type { MajorStatus } from '../../data/moves.ts'
import { pokeRoundDiv } from './damage.ts'

type Staged = { abilityId: string | null; abilityStage?: number }

function stagedName(ability: { name: string }, mon: Staged): string {
  return abilityBattleName(ability.name, mon.abilityStage)
}

/**
 * 满血：HP ≥ 最大 HP。
 * 低于一半：HP × 2 < 最大 HP。恰好一半（HP × 2 === 最大 HP）不成立。
 */
export function abilityConditionMet(
  hp: number,
  maxHp: number,
  condition: 'hpFull' | 'hpBelowHalf',
): boolean {
  if (maxHp <= 0 || hp <= 0) return false
  if (condition === 'hpFull') return hp >= maxHp
  return hp * 2 < maxHp
}

export interface FieldMon {
  fainted: boolean
  abilityId: string | null
  abilityStage?: number
}

/**
 * 场上活着的携带者若有硬币先后，这一回合招式不再比先制和速度。
 * firstChance 是名单里第一只（玩家）先出手的概率。一阶、二阶是 0.5。
 * 三阶的携带者权重是 3，所以只有一边是三阶时，那一边有 75% 先出手。两边都是三阶则仍是 50%。
 */
export function fieldCoinFlip(mons: readonly FieldMon[]): { name: string; firstChance: number } | null {
  const holders = mons.flatMap((mon, index) => {
    if (mon.fainted) return []
    const ability = abilityById(mon.abilityId)
    if (!ability?.effects.some((effect) => effect.kind === 'turnOrder' && effect.mode === 'coinFlip')) return []
    return [{ mon, index, ability }]
  })
  const first = holders[0]
  if (!first) return null
  const weight = (index: number) => {
    const holder = holders.find((entry) => entry.index === index)
    return holder && abilityStage(holder.mon.abilityStage) >= 3 ? 3 : 1
  }
  const player = weight(0)
  const foe = mons.length > 1 ? weight(1) : 1
  return { name: stagedName(first.ability, first.mon), firstChance: player / (player + foe) }
}

/** 场上活着的携带者若有 randomTarget，返回第一个的概率。双方同时存在时玩家侧优先。 */
export function fieldRandomTarget(
  mons: readonly FieldMon[],
): { name: string; selfTargetChance: number; exempt: (mon: FieldMon) => boolean } | null {
  for (const mon of mons) {
    if (mon.fainted) continue
    const ability = abilityById(mon.abilityId)
    const effect = ability?.effects.find((item) => item.kind === 'randomTarget')
    if (ability && effect && effect.kind === 'randomTarget') {
      return {
        name: stagedName(ability, mon),
        selfTargetChance: effect.selfTargetChance,
        exempt(actor) {
          return actor.abilityId === 'tianyi' && abilityStage(actor.abilityStage) >= 2
        },
      }
    }
  }
  return null
}

/** 这只灵兽造成的负面效果是否会被锁住。只在打中对手时记录。 */
export function persistDebuffSource(
  mon: { abilityId: string | null; name: string },
): { abilityName: string; sourceName: string } | null {
  const ability = abilityById(mon.abilityId)
  if (!ability?.effects.some((effect) => effect.kind === 'persistDebuffs')) return null
  return { abilityName: ability.name, sourceName: mon.name }
}

/** 把已经吃过能力等级的数值，按当前 HP 乘上所有命中的特性倍率。 */
function richMultiplier(stage: number, condition: 'hpFull' | 'hpBelowHalf', listed: number): number {
  if (stage === 2 && condition === 'hpFull') return 1.75
  if (stage === 2 && condition === 'hpBelowHalf') return 2.5
  if (stage >= 3 && condition === 'hpFull') return 2
  if (stage >= 3 && condition === 'hpBelowHalf') return 3
  return listed
}

export function applyAbilityStat(
  mon: { hp: number; maxHp: number; abilityId: string | null; abilityStage?: number },
  stat: AbilityStat,
  staged: number,
): number {
  const ability = abilityById(mon.abilityId)
  if (!ability) return staged
  let value = staged
  const stage = abilityStage(mon.abilityStage)
  for (const effect of ability.effects) {
    if (effect.kind !== 'statMultiplier' || effect.stat !== stat) continue
    if (!abilityConditionMet(mon.hp, mon.maxHp, effect.condition)) continue
    const multiplier = ability.id === 'rich' ? richMultiplier(stage, effect.condition, effect.multiplier) : effect.multiplier
    const numerator = Math.round(multiplier * 100)
    value = pokeRoundDiv(value, numerator, 100)
  }
  return value
}

/** 当前 HP × 3 ≤ 最大 HP，且还活着。恰好三分之一也算。 */
export function hpAtMostThird(hp: number, maxHp: number): boolean {
  return maxHp > 0 && hp > 0 && hp * 3 <= maxHp
}

/** 低血时，该属性招式的最终伤害倍率。没有则返回 null。 */
export function typePowerFactor(
  mon: { hp: number; maxHp: number; abilityId: string | null; abilityStage?: number },
  moveType: string,
  category?: string,
): { num: number; den: number } | null {
  const ability = abilityById(mon.abilityId)
  if (!ability) return null
  const stage = abilityStage(mon.abilityStage)
  if (ability.id === 'flamewill' && stage >= 2 && flamewillType(moveType) && category === 'physical') {
    return { num: stage >= 3 ? 130 : 120, den: 100 }
  }
  for (const effect of ability.effects) {
    if (effect.kind !== 'typePower' || effect.type !== moveType) continue
    if (effect.category && category !== effect.category) continue
    if (ability.id === 'searscale' && stage >= 2) {
      if (!abilityConditionMet(mon.hp, mon.maxHp, 'hpBelowHalf')) continue
      return { num: stage >= 3 ? 200 : 150, den: 100 }
    }
    if (effect.condition === 'hpBelowHalf' && !abilityConditionMet(mon.hp, mon.maxHp, 'hpBelowHalf')) continue
    if (effect.condition === 'hpAtMostThird' && !hpAtMostThird(mon.hp, mon.maxHp)) continue
    const numerator = Math.round(effect.multiplier * 100)
    if (numerator <= 0) continue
    return { num: numerator, den: 100 }
  }
  return null
}

export function statusImmunity(
  mon: { abilityId: string | null; abilityStage?: number; types?: readonly string[] },
  status: MajorStatus,
): { name: string } | null {
  if (mon.types?.includes('steel') && (status === 'poison' || status === 'toxic')) return { name: '钢属性' }
  const ability = abilityById(mon.abilityId)
  if (!ability) return null
  const listed = ability.effects.some((effect) => effect.kind === 'statusImmunity' && effect.status === status)
  const stage3 =
    ability.id === 'deity' &&
    abilityStage(mon.abilityStage) >= 3 &&
    (status === 'paralysis' || status === 'freeze' || status === 'sleep')
  if (!listed && !stage3) return null
  return { name: stagedName(ability, mon) }
}

export function entryStatBoosts(
  mon: { abilityId: string | null; abilityStage?: number },
): { name: string; stat: AbilityStat; stages: number }[] {
  const ability = abilityById(mon.abilityId)
  if (!ability) return []
  const stage = ability.id === 'deity' ? abilityStage(mon.abilityStage) : 1
  return ability.effects.flatMap((effect) =>
    effect.kind === 'entryStat' && effect.stages !== 0
      ? [{ name: stagedName(ability, mon), stat: effect.stat, stages: stage >= 2 ? stage : effect.stages }]
      : [],
  )
}

export function entryStatBoost(
  mon: { abilityId: string | null },
): { name: string; stat: AbilityStat; stages: number } | null {
  return entryStatBoosts(mon)[0] ?? null
}

/** 这只灵兽使用该招式时，特性额外加上的先制度。变化招式在 damagingOnly 时是 0。 */
export function typePriorityBonus(
  mon: { abilityId: string | null; abilityStage?: number },
  move: { type: string; category: string; typeless?: boolean } | null | undefined,
): number {
  if (!move || move.typeless) return 0
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'typePriority')
  if (!ability || !effect || effect.kind !== 'typePriority') return 0
  if (ability.id === 'flamewill' ? !flamewillType(move.type) : move.type !== effect.type) return 0
  const awakened = ability.id === 'flamewill' && abilityStage(mon.abilityStage) >= 2
  if (!awakened && effect.damagingOnly && move.category === 'status') return 0
  return effect.bonus
}

/** 三阶火之意志：本系招式排在一切普通先制之上。两边都有时再比速度。 */
export function absolutePriority(
  mon: { abilityId: string | null; abilityStage?: number },
  move: { type: string; typeless?: boolean } | null | undefined,
): boolean {
  if (!move || move.typeless || mon.abilityId !== 'flamewill') return false
  if (abilityStage(mon.abilityStage) < 3) return false
  return flamewillType(move.type)
}

function flamewillType(type: string): boolean {
  return type === 'flame' || type === 'dark'
}

export interface BoostFromFoeBoost {
  name: string
  stages: number
  selfPhysical: AbilityStat
  selfSpecial: AbilityStat
  foePhysical: AbilityStat
  foeSpecial: AbilityStat
}

/** 对方有强化时，招式使出后给自己加能力。没有这条特性时返回 null。 */
export function boostFromFoeBoostRule(mon: Staged): (BoostFromFoeBoost & { requireFoeBoost: boolean; defend: boolean }) | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'boostFromFoeBoost')
  if (!ability || !effect || effect.kind !== 'boostFromFoeBoost') return null
  const stage = ability.id === 'chenzhi' ? abilityStage(mon.abilityStage) : 1
  return {
    name: stagedName(ability, mon),
    stages: effect.stages,
    selfPhysical: effect.selfPhysical,
    selfSpecial: effect.selfSpecial,
    foePhysical: effect.foePhysical,
    foeSpecial: effect.foeSpecial,
    requireFoeBoost: stage < 3,
    defend: stage < 2,
  }
}

const gambleStats = ['atk', 'def', 'spa', 'spd', 'spe'] as const

export function gambleRule(
  mon: Staged,
): { name: string; up: number; down: number; upCount: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'gambleStages')
  if (!ability || !effect || effect.kind !== 'gambleStages') return null
  const stage = ability.id === 'fraud' ? abilityStage(mon.abilityStage) : 1
  return {
    name: stagedName(ability, mon),
    up: effect.up,
    down: stage >= 2 ? 0 : effect.down,
    upCount: stage >= 3 ? 2 : 1,
  }
}

export function rollGambleStats(rng: { int(min: number, max: number): number }): { up: (typeof gambleStats)[number]; down: (typeof gambleStats)[number] } {
  const upIndex = rng.int(0, gambleStats.length - 1)
  const rest = gambleStats.filter((_, index) => index !== upIndex)
  const down = rest[rng.int(0, rest.length - 1)] ?? 'def'
  return { up: gambleStats[upIndex] ?? 'atk', down }
}

export function endureFullRule(mon: Staged): { name: string; gate: 'full' | 'half' | 'any'; once: boolean } | null {
  const ability = abilityById(mon.abilityId)
  if (!ability?.effects.some((effect) => effect.kind === 'endureFullHp')) return null
  const stage = ability.id === 'nahow' ? abilityStage(mon.abilityStage) : 1
  if (stage >= 3) return { name: stagedName(ability, mon), gate: 'any', once: true }
  if (stage === 2) return { name: stagedName(ability, mon), gate: 'half', once: false }
  return { name: ability.name, gate: 'full', once: false }
}

export function thresholdBoostRule(
  mon: Staged,
): { name: string; belowNum: number; belowDen: number; stats: AbilityStat[]; stages: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'boostOnThreshold')
  if (!ability || !effect || effect.kind !== 'boostOnThreshold' || effect.belowDen <= 0) return null
  const stages = ability.id === 'nahow' && abilityStage(mon.abilityStage) >= 2 ? 2 : effect.stages
  return {
    name: stagedName(ability, mon),
    belowNum: effect.belowNum,
    belowDen: effect.belowDen,
    stats: effect.stats,
    stages,
  }
}

export function benchSaveRule(
  mon: Staged,
): { name: string; stats: AbilityStat[]; stages: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'benchSave')
  if (!ability || !effect || effect.kind !== 'benchSave') return null
  const stage = ability.id === 'moonwing' ? abilityStage(mon.abilityStage) : 1
  return { name: stagedName(ability, mon), stats: effect.stats, stages: stage >= 2 ? stage : effect.stages }
}

/** 每场战斗一次的受伤反弹。返回特性名。 */
export function reflectOnceRule(mon: Staged): { name: string; fullHeal: boolean; fraction: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'reflectOnce')
  if (!ability || !effect || effect.kind !== 'reflectOnce') return null
  const stage = ability.id === 'reflect' ? abilityStage(mon.abilityStage) : 1
  return {
    name: stagedName(ability, mon),
    fullHeal: stage >= 2,
    fraction: stage >= 3 ? 1 : 0.5,
  }
}

/** 出招成功后再使用一个其他技能。selfTargetChance 是追加技能打到自己的概率。 */
export function extraMoveRule(mon: Staged): { name: string; selfTargetChance: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'extraMove')
  if (!ability || !effect || effect.kind !== 'extraMove') return null
  const stage = ability.id === 'sourceless' ? abilityStage(mon.abilityStage) : 1
  const selfTargetChance = stage >= 3 ? 0 : stage === 2 ? 0.25 : effect.selfTargetChance
  return { name: stagedName(ability, mon), selfTargetChance }
}

/** 三阶一坏辈坏：它造成的能力下降再多 1 级。 */
export function deeperDrop(mon: Staged): number {
  if (mon.abilityId !== 'yihuai' || abilityStage(mon.abilityStage) < 3) return 0
  return 1
}

export function contactStatusProc(
  mon: { abilityId: string | null },
): { name: string; status: MajorStatus; chance: number } | null {
  const ability = abilityById(mon.abilityId)
  const effect = ability?.effects.find((item) => item.kind === 'contactStatus')
  if (!ability || !effect || effect.kind !== 'contactStatus') return null
  return { name: ability.name, status: effect.status, chance: effect.chance }
}
