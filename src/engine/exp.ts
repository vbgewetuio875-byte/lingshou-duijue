import { enhanceRules } from '../../data/collection.ts'
import { talentModifier } from './collection.ts'
import { baseExpBySpecies, defaultBaseExp, expCurve } from '../../data/growth.ts'
import { speciesById, type StatBlock } from '../../data/pets.ts'
import type { RunMon } from './runmodel.ts'
import { calcHp, calcStat, fillStatBlock, natureModFor } from './stats.ts'
import { movesLearnedAt } from './learn.ts'
import { moveById } from '../../data/moves.ts'

export function totalExpForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level))
  return safe ** expCurve.power
}

export function baseExpOf(speciesId: string): number {
  return baseExpBySpecies[speciesId] ?? defaultBaseExp
}

/** 打倒一只对手时，队伍里每只灵兽获得的经验。没上场和倒下的也是这一份。 */
export function expFromFoe(speciesId: string, foeLevel: number): number {
  const gain = Math.floor((baseExpOf(speciesId) * Math.max(1, foeLevel)) / expCurve.divisor)
  return Math.max(1, gain)
}

function battleBase(base: number, bonus: number | undefined, talent?: string): number {
  const enhanced = Math.min(enhanceRules.cap, base + (bonus ?? 0))
  return Math.max(1, enhanced + talentModifier(talent))
}

/** bonus 是闯关强化，talent 是天赋。都不传就用图鉴原值，对战模式走这条。 */
export function statsFor(speciesId: string, level: number, bonus?: StatBlock, talent?: string) {
  const species = speciesById(speciesId)
  if (!species) throw new Error(`未知灵兽：${speciesId}`)
  const safe = Math.max(1, Math.min(100, Math.floor(level)))
  const ivs = fillStatBlock(species.ivs, 31)
  const evs = fillStatBlock(species.evs, 0)
  return {
    hp: calcHp(battleBase(species.base.hp, bonus?.hp, talent), safe, ivs.hp, evs.hp),
    atk: calcStat(battleBase(species.base.atk, bonus?.atk, talent), safe, ivs.atk, evs.atk, natureModFor(species.nature, 'atk')),
    def: calcStat(battleBase(species.base.def, bonus?.def, talent), safe, ivs.def, evs.def, natureModFor(species.nature, 'def')),
    spa: calcStat(battleBase(species.base.spa, bonus?.spa, talent), safe, ivs.spa, evs.spa, natureModFor(species.nature, 'spa')),
    spd: calcStat(battleBase(species.base.spd, bonus?.spd, talent), safe, ivs.spd, evs.spd, natureModFor(species.nature, 'spd')),
    spe: calcStat(battleBase(species.base.spe, bonus?.spe, talent), safe, ivs.spe, evs.spe, natureModFor(species.nature, 'spe')),
  }
}

export function maxHpOf(mon: RunMon): number {
  return statsFor(mon.speciesId, mon.level, mon.bonus, mon.talent).hp
}

export interface ExpResult {
  mon: RunMon
  notices: string[]
  pending: string[]
}

/**
 * 加上经验并升级。每升一级都重算能力。
 * 没倒下时，当前体力加上最大体力的增量。倒下的仍然是 0。
 * 空位直接学会；满 4 招的放进 pending，不自动替换。
 */
export function grantExp(mon: RunMon, amount: number, name: string): ExpResult {
  const gain = Math.max(0, Math.floor(amount))
  let next: RunMon = { ...mon, moves: mon.moves.map((slot) => ({ ...slot })), exp: mon.exp + gain }
  const notices = [`${name} 获得了 ${gain} 点经验。`]
  const pending: string[] = []
  while (next.level < 100 && next.exp >= totalExpForLevel(next.level + 1)) {
    const oldMax = statsFor(next.speciesId, next.level, next.bonus, next.talent).hp
    next = { ...next, level: next.level + 1 }
    const newMax = statsFor(next.speciesId, next.level, next.bonus, next.talent).hp
    if (next.hp > 0) next = { ...next, hp: Math.min(newMax, next.hp + (newMax - oldMax)) }
    notices.push(`${name} 升到了 ${next.level} 级！`)
    for (const moveId of movesLearnedAt(next.speciesId, next.level)) {
      if (next.moves.some((slot) => slot.id === moveId)) continue
      const move = moveById(moveId)
      if (!move) continue
      if (next.moves.length < 4) {
        next = {
          ...next,
          moves: [...next.moves, { id: moveId, pp: move.pp, maxPp: move.pp }],
        }
        notices.push(`${name} 学会了 ${move.name}！`)
      } else {
        pending.push(moveId)
      }
    }
  }
  return { mon: next, notices, pending }
}

export function applyMoveChoice(mon: RunMon, moveId: string, replaceIndex: number | null): RunMon {
  if (replaceIndex === null) return mon
  const move = moveById(moveId)
  const slot = mon.moves[replaceIndex]
  if (!move || !slot) return mon
  if (mon.moves.some((known) => known.id === moveId)) return mon
  const moves = mon.moves.map((known, index) =>
    index === replaceIndex ? { id: moveId, pp: move.pp, maxPp: move.pp } : known,
  )
  return { ...mon, moves }
}
