import type { MoveData } from '../../data/moves.ts'
import {
  formatOf,
  livingSlots,
  monAt,
  slotCount,
  slotsOf,
  type BattleMon,
  type BattleState,
  type MoveTargetPick,
  type SideId,
} from './model.ts'

export interface Aim {
  side: SideId
  slot: number
  mon: BattleMon
}

function opposite(side: SideId): SideId {
  return side === 'player' ? 'foe' : 'player'
}

export function needsTargetPick(state: BattleState, move: MoveData): boolean {
  if (move.target !== 'foe') return false
  if (formatOf(state) !== 'doubles') return false
  return livingSlots(state.foe).length >= 2
}

export function livingAlly(state: BattleState, side: SideId, slot: number): Aim | null {
  for (const entry of livingSlots(state[side])) {
    if (entry.slot !== slot) return { side, slot: entry.slot, mon: entry.mon }
  }
  return null
}

export function followMeAim(state: BattleState, targetSide: SideId): Aim | null {
  for (const entry of livingSlots(state[targetSide])) {
    if (entry.mon.followMe) return { side: targetSide, slot: entry.slot, mon: entry.mon }
  }
  return null
}

export function redirectIfFainted(state: BattleState, aim: Aim): Aim | null {
  if (!aim.mon.fainted && aim.mon.hp > 0) return aim
  const living = livingSlots(state[aim.side])
  const next = living[0]
  if (!next) return null
  return { side: aim.side, slot: next.slot, mon: next.mon }
}

export function defaultFoeAim(state: BattleState, actorSide: SideId, chosen?: MoveTargetPick): Aim | null {
  const foeSide = opposite(actorSide)
  if (chosen && chosen.side === foeSide) {
    const mon = monAt(state[foeSide], chosen.slot)
    if (mon) {
      const redirected = redirectIfFainted(state, { side: foeSide, slot: chosen.slot, mon })
      if (redirected) return redirected
    }
  }
  const living = livingSlots(state[foeSide])
  const first = living[0]
  return first ? { side: foeSide, slot: first.slot, mon: first.mon } : null
}

export function resolveAims(
  state: BattleState,
  actorSide: SideId,
  actorSlot: number,
  move: MoveData,
  chosen?: MoveTargetPick,
): { aims: Aim[]; failed?: string } {
  const actor = monAt(state[actorSide], actorSlot)
  if (!actor) return { aims: [], failed: '但是失败了！' }

  if (move.target === 'self') {
    return { aims: [{ side: actorSide, slot: actorSlot, mon: actor }] }
  }

  if (move.target === 'ally') {
    const ally = livingAlly(state, actorSide, actorSlot)
    if (!ally) return { aims: [], failed: '没有可以指定的队友！' }
    if (chosen && chosen.side === actorSide) {
      const picked = monAt(state[actorSide], chosen.slot)
      if (picked && !picked.fainted && chosen.slot !== actorSlot) {
        return { aims: [{ side: actorSide, slot: chosen.slot, mon: picked }] }
      }
    }
    return { aims: [ally] }
  }

  if (move.target === 'allySide' || move.target === 'field') {
    return { aims: [{ side: actorSide, slot: actorSlot, mon: actor }] }
  }

  if (move.target === 'allFoes') {
    const aims = livingSlots(state[opposite(actorSide)]).map((entry) => ({
      side: opposite(actorSide),
      slot: entry.slot,
      mon: entry.mon,
    }))
    if (aims.length === 0) return { aims: [], failed: '但是失败了！' }
    return { aims }
  }

  if (move.target === 'allOthers') {
    const aims: Aim[] = []
    for (const side of ['player', 'foe'] as const) {
      for (const entry of livingSlots(state[side])) {
        if (side === actorSide && entry.slot === actorSlot) continue
        aims.push({ side, slot: entry.slot, mon: entry.mon })
      }
    }
    if (aims.length === 0) return { aims: [], failed: '但是失败了！' }
    return { aims }
  }

  const redirectedFollow = followMeAim(state, opposite(actorSide))
  if (redirectedFollow) return { aims: [redirectedFollow] }
  const foe = defaultFoeAim(state, actorSide, chosen)
  if (!foe) return { aims: [], failed: '但是失败了！' }
  return { aims: [foe] }
}

export function isSpread(move: MoveData): boolean {
  return move.target === 'allFoes' || move.target === 'allOthers'
}

export function fieldClock(state: BattleState) {
  if (!state.field) {
    state.field = {
      trickRoom: 0,
      tailwindPlayer: 0,
      tailwindFoe: 0,
      reflectPlayer: 0,
      reflectFoe: 0,
      lightScreenPlayer: 0,
      lightScreenFoe: 0,
    }
  }
  return state.field
}

export function tailwindTurns(state: BattleState, side: SideId): number {
  const field = fieldClock(state)
  return side === 'player' ? field.tailwindPlayer : field.tailwindFoe
}

export function screenFactor(state: BattleState, side: SideId, category: MoveData['category']): { num: number; den: number } | null {
  const field = fieldClock(state)
  const reflect = side === 'player' ? field.reflectPlayer : field.reflectFoe
  const light = side === 'player' ? field.lightScreenPlayer : field.lightScreenFoe
  const active = category === 'physical' ? reflect > 0 : category === 'special' ? light > 0 : false
  if (!active) return null
  if (formatOf(state) === 'doubles') return { num: 2, den: 3 }
  return { num: 1, den: 2 }
}

export function tickField(state: BattleState) {
  const field = fieldClock(state)
  field.trickRoom = Math.max(0, field.trickRoom - 1)
  field.tailwindPlayer = Math.max(0, field.tailwindPlayer - 1)
  field.tailwindFoe = Math.max(0, field.tailwindFoe - 1)
  field.reflectPlayer = Math.max(0, field.reflectPlayer - 1)
  field.reflectFoe = Math.max(0, field.reflectFoe - 1)
  field.lightScreenPlayer = Math.max(0, field.lightScreenPlayer - 1)
  field.lightScreenFoe = Math.max(0, field.lightScreenFoe - 1)
}

export function clearTurnFlags(state: BattleState) {
  for (const side of [state.player, state.foe]) {
    side.wideGuard = false
    for (const mon of side.party) {
      mon.protect = false
      mon.helpingHand = false
      mon.followMe = false
      mon.justEntered = false
      mon.flinch = false
    }
  }
}

export function occupiedIndices(side: BattleState['player']): Set<number> {
  return new Set(slotsOf(side).filter((index) => index >= 0))
}

export function benchIndices(side: BattleState['player']): number[] {
  const used = occupiedIndices(side)
  return side.party.flatMap((mon, index) => (!mon.fainted && !used.has(index) ? [index] : []))
}

export function emptySlots(side: BattleState['player']): number[] {
  return slotsOf(side).flatMap((index, slot) => {
    const mon = index >= 0 ? side.party[index] : undefined
    if (index < 0 || !mon || mon.fainted || mon.hp <= 0) return [slot]
    return []
  })
}

export function slotTotal(state: BattleState): number {
  return slotCount(state)
}
