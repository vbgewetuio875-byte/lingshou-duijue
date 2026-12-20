import {
  relicById,
  relicWeights,
  relics,
  type RelicEffect,
  type RelicRarity,
} from '../../data/relics.ts'
import { relicMods } from './items.ts'
import type { MoveData } from '../../data/moves.ts'
import type { Rng } from './rng.ts'

export interface RelicMods {
  typePower: { type: string; percent: number }[]
  allPower: number
  expPercent: number
  moneyPercent: number
  healAfter: number
  healAfterFraction: number
  startStages: { stat: 'atk' | 'def' | 'spa' | 'spd' | 'spe'; stages: number }[]
  critStage: number
  lowPower: { maxPower: number; bonus: number }[]
  exclusivePower: number
  contact: { status: 'burn' | 'poison' | 'paralysis'; chance: number }[]
  guardOnce: boolean
  foeFaintHeal: number
  foeFaintFraction: number
  endTurnFraction: number
  ppAfter: number
  switchStages: number
  recruitLevel: number
  damageReduce: number
  winMoney: number
  ppOnMove: number
  statusWard: number
  switchHeal: number
  lowHpPower: number
  firstStrike: number
  statusHunt: number
  endTurnCure: boolean
  flinchWard: boolean
  critHeal: number
  recoilReduce: number
  doublesPairPower: number
  spreadPower: number
  statDropWard: number
  doublesDamageReduce: number
  allyFaintBoost: boolean
  purifyOnce: boolean
  multiHitPower: number
  voluntarySwitchSpe: number
  doublesStartGuard: boolean
  statusMoveHeal: number
  underlevelPower: number
  doublesArmy: number
  reviveFainted: number
  critMultiplier: { num: number; den: number } | null
}

export function emptyRelicMods(): RelicMods {
  return {
    typePower: [],
    allPower: 0,
    expPercent: 0,
    moneyPercent: 0,
    healAfter: 0,
    healAfterFraction: 0,
    startStages: [],
    critStage: 0,
    lowPower: [],
    exclusivePower: 0,
    contact: [],
    guardOnce: false,
    foeFaintHeal: 0,
    foeFaintFraction: 0,
    endTurnFraction: 0,
    ppAfter: 0,
    switchStages: 0,
    recruitLevel: 0,
    damageReduce: 0,
    winMoney: 0,
    ppOnMove: 0,
    statusWard: 0,
    switchHeal: 0,
    lowHpPower: 0,
    firstStrike: 0,
    statusHunt: 0,
    endTurnCure: false,
    flinchWard: false,
    critHeal: 0,
    recoilReduce: 0,
    doublesPairPower: 0,
    spreadPower: 0,
    statDropWard: 0,
    doublesDamageReduce: 0,
    allyFaintBoost: false,
    purifyOnce: false,
    multiHitPower: 0,
    voluntarySwitchSpe: 0,
    doublesStartGuard: false,
    statusMoveHeal: 0,
    underlevelPower: 0,
    doublesArmy: 0,
    reviveFainted: 0,
    critMultiplier: null,
  }
}

/** 新遗物和商店旧遗物叠在一起。不认识的 id 跳过。 */
export function collectRelicMods(ids: readonly string[]): RelicMods {
  const mods = emptyRelicMods()
  const old = relicMods(ids)
  mods.expPercent += old.expPercent
  mods.moneyPercent += old.moneyPercent
  mods.healAfter += old.heal
  for (const id of ids) {
    const relic = relicById(id)
    if (!relic) continue
    for (const effect of relic.effects) applyEffect(mods, effect)
  }
  return mods
}

function applyEffect(mods: RelicMods, effect: RelicEffect) {
  switch (effect.kind) {
    case 'typePower':
      mods.typePower.push({ type: effect.type, percent: effect.percent })
      break
    case 'allPower':
      mods.allPower += effect.percent
      break
    case 'exp':
      mods.expPercent += effect.percent
      break
    case 'money':
      mods.moneyPercent += effect.percent
      break
    case 'healAfter':
      mods.healAfter += effect.amount
      break
    case 'healAfterFraction':
      mods.healAfterFraction += effect.fraction
      break
    case 'startStage':
      mods.startStages.push({ stat: effect.stat, stages: effect.stages })
      break
    case 'critStage':
      mods.critStage += effect.amount
      break
    case 'lowPower':
      mods.lowPower.push({ maxPower: effect.maxPower, bonus: effect.bonus })
      break
    case 'exclusivePower':
      mods.exclusivePower += effect.percent
      break
    case 'contactStatus':
      mods.contact.push({ status: effect.status, chance: effect.chance })
      break
    case 'guardOnce':
      mods.guardOnce = true
      break
    case 'foeFaintHeal':
      mods.foeFaintHeal += effect.amount
      break
    case 'foeFaintFraction':
      mods.foeFaintFraction += effect.fraction
      break
    case 'endTurnHeal':
      mods.endTurnFraction += effect.fraction
      break
    case 'ppAfter':
      mods.ppAfter += effect.amount
      break
    case 'switchStages':
      mods.switchStages += effect.stages
      break
    case 'recruitLevel':
      mods.recruitLevel += effect.amount
      break
    case 'damageReduce':
      mods.damageReduce += effect.percent
      break
    case 'winMoney':
      mods.winMoney += effect.amount
      break
    case 'ppOnMove':
      mods.ppOnMove += effect.amount
      break
    case 'statusWard':
      mods.statusWard += effect.chance
      break
    case 'switchHeal':
      mods.switchHeal += effect.fraction
      break
    case 'lowHpPower':
      mods.lowHpPower += effect.percent
      break
    case 'firstStrike':
      mods.firstStrike += effect.percent
      break
    case 'statusHunt':
      mods.statusHunt += effect.percent
      break
    case 'endTurnCure':
      mods.endTurnCure = true
      break
    case 'flinchWard':
      mods.flinchWard = true
      break
    case 'critHeal':
      mods.critHeal += effect.fraction
      break
    case 'recoilReduce':
      mods.recoilReduce += effect.percent
      break
    case 'doublesPairPower':
      mods.doublesPairPower += effect.percent
      break
    case 'spreadPower':
      mods.spreadPower += effect.percent
      break
    case 'statDropWard':
      mods.statDropWard += effect.chance
      break
    case 'doublesDamageReduce':
      mods.doublesDamageReduce += effect.percent
      break
    case 'allyFaintBoost':
      mods.allyFaintBoost = true
      break
    case 'purifyOnce':
      mods.purifyOnce = true
      break
    case 'multiHitPower':
      mods.multiHitPower += effect.percent
      break
    case 'voluntarySwitchSpe':
      mods.voluntarySwitchSpe += effect.stages
      break
    case 'doublesStartGuard':
      mods.doublesStartGuard = true
      break
    case 'statusMoveHeal':
      mods.statusMoveHeal += effect.fraction
      break
    case 'underlevelPower':
      mods.underlevelPower += effect.percent
      break
    case 'doublesArmy':
      mods.doublesArmy += effect.percent
      break
    case 'reviveFainted':
      mods.reviveFainted = Math.max(mods.reviveFainted, effect.fraction)
      break
    case 'critMultiplier':
      mods.critMultiplier = { num: effect.num, den: effect.den }
      break
    default:
      break
  }
}

export function rollRarity(rng: Rng, table: Record<RelicRarity, number>): RelicRarity {
  const order: RelicRarity[] = ['common', 'rare', 'epic', 'legendary']
  const total = order.reduce((sum, rarity) => sum + table[rarity], 0)
  let roll = rng.int(1, Math.max(1, total))
  for (const rarity of order) {
    roll -= table[rarity]
    if (roll <= 0) return rarity
  }
  return 'common'
}

/** 抽 count 件还没带上的遗物。某一档空了就往更低的档找。 */
export function rollRelicChoices(
  rng: Rng,
  table: Record<RelicRarity, number>,
  owned: readonly string[],
  count = 3,
): string[] {
  const used = new Set(owned)
  const picked: string[] = []
  for (let index = 0; index < count; index += 1) {
    const rarity = rollRarity(rng, table)
    const id = takeFrom(rng, rarity, used)
    if (!id) break
    used.add(id)
    picked.push(id)
  }
  return picked
}

function takeFrom(rng: Rng, rarity: RelicRarity, used: Set<string>): string | null {
  const order: RelicRarity[] = ['legendary', 'epic', 'rare', 'common']
  const start = order.indexOf(rarity)
  const sequence = start < 0 ? order : [rarity, ...order.filter((item) => item !== rarity)]
  for (const band of sequence) {
    const pool = relics.filter((relic) => relic.rarity === band && !used.has(relic.id))
    if (pool.length === 0) continue
    return rng.pick(pool).id
  }
  return null
}

export function relicPowerBonus(ids: readonly string[] | undefined, power: number): number {
  if (!ids || power <= 0) return power
  let next = power
  for (const rule of collectRelicMods(ids).lowPower) {
    if (next <= rule.maxPower) next += rule.bonus
  }
  return next
}

export function relicDamageMultiplier(
  ids: readonly string[] | undefined,
  move: MoveData,
  speciesId: string,
): { num: number; den: number } | null {
  if (!ids || ids.length === 0) return null
  const mods = collectRelicMods(ids)
  let num = 100
  let den = 100
  for (const bonus of mods.typePower) {
    if (bonus.type !== move.type) continue
    num *= 100 + bonus.percent
    den *= 100
  }
  if (mods.allPower) {
    num *= 100 + mods.allPower
    den *= 100
  }
  if (mods.exclusivePower && move.exclusive === speciesId) {
    num *= 100 + mods.exclusivePower
    den *= 100
  }
  if (num === den) return null
  return { num, den }
}

export { relicWeights }
