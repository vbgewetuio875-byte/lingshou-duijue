import { moveById } from '../../data/moves.ts'
import { speciesById, type SpeciesData, type StatBlock } from '../../data/pets.ts'
import {
  activeMon,
  fillOpeningSlots,
  zeroStages,
  type BattleFormat,
  type BattleMon,
  type BattleState,
  type Side,
} from './model.ts'
import { abilityStage, type AbilityStage } from '../../data/abilityAwaken.ts'
import { calcHp, calcStat, fillStatBlock, natureModFor } from './stats.ts'

export function monFromSpecies(species: SpeciesData, level: number, stage?: number): BattleMon {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(level)))
  const ivs = fillStatBlock(species.ivs, 31)
  const evs = fillStatBlock(species.evs, 0)
  const stats: StatBlock = {
    hp: calcHp(species.base.hp, safeLevel, ivs.hp, evs.hp),
    atk: calcStat(species.base.atk, safeLevel, ivs.atk, evs.atk, natureModFor(species.nature, 'atk')),
    def: calcStat(species.base.def, safeLevel, ivs.def, evs.def, natureModFor(species.nature, 'def')),
    spa: calcStat(species.base.spa, safeLevel, ivs.spa, evs.spa, natureModFor(species.nature, 'spa')),
    spd: calcStat(species.base.spd, safeLevel, ivs.spd, evs.spd, natureModFor(species.nature, 'spd')),
    spe: calcStat(species.base.spe, safeLevel, ivs.spe, evs.spe, natureModFor(species.nature, 'spe')),
  }
  return {
    speciesId: species.id,
    name: species.name,
    types: [...species.types],
    level: safeLevel,
    stats,
    maxHp: stats.hp,
    hp: stats.hp,
    moves: species.moves.slice(0, 4).map((id) => {
      const move = moveById(id)
      const pp = move?.pp ?? 1
      return { id, pp, maxPp: pp }
    }),
    status: null,
    statusCounter: 0,
    confusion: 0,
    flinch: false,
    movedThisTurn: false,
    stages: zeroStages(),
    fainted: false,
    abilityId: species.ability ?? null,
    abilityStage: abilityStage(stage) === 1 ? undefined : (abilityStage(stage) as AbilityStage),
    debuffLock: null,
  }
}

export function partyFromIds(ids: readonly string[], level: number, stages?: Readonly<Record<string, number>>): Side {
  const party = ids.map((id) => {
    const pet = speciesById(id)
    if (!pet) throw new Error(`未知灵兽：${id}`)
    return monFromSpecies(pet, level, stages?.[id])
  })
  if (party.length === 0) throw new Error('队伍是空的')
  const side: Side = { party, active: 0 }
  fillOpeningSlots(side, 'singles')
  return side
}

export function partyFromIdsFormat(
  ids: readonly string[],
  level: number,
  format: BattleFormat,
  stages?: Readonly<Record<string, number>>,
): Side {
  const side = partyFromIds(ids, level, stages)
  fillOpeningSlots(side, format)
  return side
}

/** 测试和工具用的空白灵兽。没写的能力默认 100，HP 默认 80。 */
export function makeMon(overrides: Partial<BattleMon> = {}): BattleMon {
  const stats = {
    hp: 80,
    atk: 100,
    def: 100,
    spa: 100,
    spd: 100,
    spe: 100,
    ...overrides.stats,
  }
  const maxHp = overrides.maxHp ?? stats.hp
  return {
    speciesId: overrides.speciesId ?? 'test',
    name: overrides.name ?? '测试兽',
    types: overrides.types ?? ['plain'],
    level: overrides.level ?? 50,
    stats: { ...stats, hp: maxHp },
    maxHp,
    hp: overrides.hp ?? maxHp,
    moves: overrides.moves ?? [],
    status: overrides.status ?? null,
    statusCounter: overrides.statusCounter ?? 0,
    confusion: overrides.confusion ?? 0,
    flinch: overrides.flinch ?? false,
    movedThisTurn: overrides.movedThisTurn ?? false,
    stages: overrides.stages ?? zeroStages(),
    fainted: overrides.fainted ?? false,
    abilityId: overrides.abilityId ?? null,
    ...(overrides.abilityStage ? { abilityStage: overrides.abilityStage } : {}),
    ...(overrides.endureUsed ? { endureUsed: true } : {}),
    debuffLock: overrides.debuffLock ?? null,
    ...(overrides.uid ? { uid: overrides.uid } : {}),
    ...(overrides.appeared ? { appeared: overrides.appeared } : {}),
    ...(overrides.typeBoosts ? { typeBoosts: overrides.typeBoosts } : {}),
    ...(overrides.equipmentId ? { equipmentId: overrides.equipmentId } : {}),
  }
}

export function makeBattle(player: BattleMon, foe: BattleMon, seed = 1): BattleState {
  return {
    player: { party: [player], active: 0, slots: [0] },
    foe: { party: [foe], active: 0, slots: [0] },
    turn: 1,
    phase: 'battle',
    winner: null,
    seed,
    log: [],
    format: 'singles',
  }
}

export function makeDoublesBattle(
  player: BattleMon[],
  foe: BattleMon[],
  seed = 1,
): BattleState {
  const playerSide: Side = { party: player, active: 0 }
  const foeSide: Side = { party: foe, active: 0 }
  fillOpeningSlots(playerSide, 'doubles')
  fillOpeningSlots(foeSide, 'doubles')
  for (const mon of [...playerSide.party, ...foeSide.party]) mon.justEntered = true
  return {
    player: playerSide,
    foe: foeSide,
    turn: 1,
    phase: 'battle',
    winner: null,
    seed,
    log: [],
    format: 'doubles',
    field: {
      trickRoom: 0,
      tailwindPlayer: 0,
      tailwindFoe: 0,
      reflectPlayer: 0,
      reflectFoe: 0,
      lightScreenPlayer: 0,
      lightScreenFoe: 0,
    },
  }
}

export function livingCount(side: Side): number {
  return side.party.filter((mon) => !mon.fainted).length
}

export { activeMon }
