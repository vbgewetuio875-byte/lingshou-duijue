import { moveById, type MoveData, type MoveEffect, type StageStat } from '../../data/moves.ts'
import {
  applyAbilityStat,
  contactStatusProc,
  entryStatBoosts,
  benchSaveRule,
  boostFromFoeBoostRule,
  endureFullRule,
  gambleRule,
  extraMoveRule,
  reflectOnceRule,
  absolutePriority,
  deeperDrop,
  typePriorityBonus,
  fieldCoinFlip,
  fieldRandomTarget,
  persistDebuffSource,
  statusImmunity,
  thresholdBoostRule,
  typePowerFactor,
} from './ability.ts'
import { chooseAiActions, chooseAiReplacement } from './ai.ts'
import { itemById } from '../../data/items.ts'
import { relicById } from '../../data/relics.ts'
import { computeDamage, critDenominator, pokeRoundDiv, rollMultiHit, scaleFloor } from './damage.ts'
import { collectRelicMods, relicDamageMultiplier, relicPowerBonus } from './relics.ts'
import { equipmentEffect, equipmentTypePercent } from '../../data/equipment.ts'
import { abilityStage } from '../../data/abilityAwaken.ts'
import { applyBattleItem } from './items.ts'
import { effectivenessOf } from './effectiveness.ts'
import {
  activeMon,
  emptyField,
  fieldMons,
  fillOpeningSlots,
  formatOf,
  hasLockedDebuff,
  livingSlots,
  lockMessage,
  monAt,
  slotsOf,
  stageOf,
  syncActive,
  zeroStages,
  type Action,
  type BattleFormat,
  type BattleMon,
  type BattleState,
  type Frame,
  type FrameHint,
  type Side,
  type SideId,
  type TurnResult,
} from './model.ts'
import { partyFromIdsFormat } from './mon.ts'
import {
  benchIndices,
  clearTurnFlags,
  emptySlots,
  isSpread,
  resolveAims,
  screenFactor,
  tailwindTurns,
  tickField,
  type Aim,
} from './targets.ts'
import { effectiveSpeed, orderActions, type OrderItem } from './order.ts'
import { rngFromState, type Rng } from './rng.ts'
import { applyResidual, resolveInterrupt } from './status.ts'
import { hitThreshold } from './stats.ts'
import { inflictedText, stageCapText, stageChangeText, statusLabel } from './text.ts'

/**
 * 一个回合：
 * 1. 双方同时选招或换场。换场永远先于招式，按下场灵兽的速度排序。
 * 2. 招式按先制度，然后按速度。平手随机。
 * 3. 每个动作：畏缩 / 睡眠 / 冰冻 / 混乱 / 麻痹 → 扣 PP → 命中 → 属性免疫 → 伤害 → 追加效果。
 * 4. 回合结束：较快的一方先结算烧伤、中毒、剧毒。
 * 5. 倒下的一方若还有灵兽，玩家手动换上，对手自动换上。换场发生在下一回合行动之前。
 */

const STRUGGLE: MoveData = {
  id: 'struggle',
  name: '挣扎',
  description: '没有技能可用时硬撑出来的一击。',
  type: 'plain',
  category: 'physical',
  power: 50,
  accuracy: null,
  pp: 1,
  priority: 0,
  target: 'foe',
  typeless: true,
  effects: [{ kind: 'recoil', fraction: 1 / 4 }],
}

interface StepExtra {
  hintSide?: SideId
  delta?: number
  effectiveness?: number
  crit?: boolean
}

function createLog(state: BattleState) {
  const frames: Frame[] = []
  return {
    frames,
    step(message: string, hint: FrameHint, extra?: StepExtra) {
      state.log.push(message)
      frames.push({
        message,
        hint,
        hintSide: extra?.hintSide,
        delta: extra?.delta,
        effectiveness: extra?.effectiveness,
        crit: extra?.crit,
        state: structuredClone(state),
      })
    },
    patchLast() {
      const last = frames[frames.length - 1]
      if (!last) return
      frames[frames.length - 1] = { ...last, state: structuredClone(state) }
    },
  }
}

type Log = ReturnType<typeof createLog>

function itemLegal(state: BattleState, side: SideId, action: Extract<Action, { kind: 'item' }>): boolean {
  if (side !== 'player') return false
  const item = itemById(action.itemId)
  if (!item) return false
  const mon = state.player.party[action.target]
  if (!mon) return false
  if (item.effect.kind === 'statStage') {
    const slot = action.slot ?? 0
    const actorIndex = slotsOf(state.player)[slot] ?? state.player.active
    if (action.target !== actorIndex) return false
  }
  return applyBattleItem(structuredClone(mon), item).ok
}

function runItem(state: BattleState, side: SideId, itemId: string, target: number, log: Log) {
  const item = itemById(itemId)
  const mon = state[side].party[target]
  if (!item || !mon) return
  const outcome = applyBattleItem(mon, item)
  if (!outcome.ok) return
  log.step(outcome.message, outcome.hint ?? 'neutral', { hintSide: side, delta: outcome.delta })
}

function opposite(side: SideId): SideId {
  return side === 'player' ? 'foe' : 'player'
}

function outOfPp(mon: BattleMon): boolean {
  return mon.moves.length === 0 || mon.moves.every((slot) => slot.pp <= 0)
}

function actorAt(state: BattleState, side: SideId, slot = 0): BattleMon {
  return monAt(state[side], slot) ?? activeMon(state[side])
}

function speedOf(state: BattleState, side: SideId, mon: BattleMon): number {
  let speed = effectiveSpeed(mon)
  const gear = side === 'player' ? equipmentEffect(mon.equipmentId) : null
  if (gear?.kind === 'speedPercent') speed = Math.max(1, Math.floor((speed * (100 + gear.percent)) / 100))
  return tailwindTurns(state, side) > 0 ? speed * 2 : speed
}

export function isLegal(state: BattleState, side: SideId, action: Action): boolean {
  if (state.phase !== 'battle') return false
  const slot = action.slot ?? 0
  const mon = monAt(state[side], slot)
  if (!mon || mon.fainted) return false
  if (action.kind === 'switch') {
    const next = state[side].party[action.index]
    const occupied = slotsOf(state[side]).includes(action.index)
    return Boolean(next && !next.fainted && !occupied)
  }
  if (action.kind === 'item') return itemLegal(state, side, action)
  if (action.index === -1) return outOfPp(mon)
  const moveSlot = mon.moves[action.index]
  return Boolean(moveSlot && moveSlot.pp > 0 && moveById(moveSlot.id))
}

function toOrder(state: BattleState, side: SideId, action: Action): OrderItem {
  const slot = action.slot ?? 0
  const mon = actorAt(state, side, slot)
  if (action.kind === 'switch') {
    return { side, slot, kind: 'switch', index: action.index, priority: 0, speed: speedOf(state, side, mon) }
  }
  if (action.kind === 'item') {
    return {
      side,
      slot,
      kind: 'item',
      index: action.target,
      itemId: action.itemId,
      priority: 6,
      speed: speedOf(state, side, mon),
    }
  }
  const move = lookupMove(mon, action.index)
  return {
    side,
    slot,
    kind: 'move',
    index: action.index,
    targetSide: action.target?.side,
    targetSlot: action.target?.slot,
    priority: (move?.priority ?? 0) + typePriorityBonus(mon, move),
    priorityClass: absolutePriority(mon, move) ? 1 : 0,
    speed: speedOf(state, side, mon),
  }
}

function lookupMove(mon: BattleMon, index: number): MoveData | null {
  if (outOfPp(mon)) return STRUGGLE
  const slot = mon.moves[index]
  if (!slot || slot.pp <= 0) return null
  return moveById(slot.id) ?? null
}

export function openFromSides(
  player: Side,
  foe: Side,
  seed: number,
  relics: readonly string[] = [],
  format: BattleFormat = 'singles',
): TurnResult {
  fillOpeningSlots(player, format)
  fillOpeningSlots(foe, format)
  const state: BattleState = {
    player,
    foe,
    turn: 1,
    phase: 'battle',
    winner: null,
    seed: seed >>> 0,
    log: [],
    relics: [...relics],
    relicGuardUsed: false,
    format,
    field: emptyField(),
  }
  const log = createLog(state)
  log.step(format === 'doubles' ? '双打对决开始！' : '对决开始！', 'neutral')
  for (const entry of livingSlots(state.foe)) {
    entry.mon.justEntered = true
    log.step(`对手派出了 ${entry.mon.name}！`, 'switch', { hintSide: 'foe' })
    applyEntryBoost(state, entry.mon, 'foe', log)
  }
  for (const entry of livingSlots(state.player)) {
    entry.mon.justEntered = true
    if (entry.mon.uid) entry.mon.appeared = true
    log.step(`去吧！${entry.mon.name}！`, 'switch', { hintSide: 'player' })
    applyEntryBoost(state, entry.mon, 'player', log)
  }
  applyRelicStart(state, log)
  return { state, frames: log.frames }
}

export function createBattle(
  playerIds: readonly string[],
  foeIds: readonly string[],
  level: number,
  seed: number,
  playerStages?: Readonly<Record<string, number>>,
  format: BattleFormat = 'singles',
): TurnResult {
  return openFromSides(
    partyFromIdsFormat(playerIds, level, format, playerStages),
    partyFromIdsFormat(foeIds, level, format),
    seed,
    [],
    format,
  )
}

function livingPlayerActions(state: BattleState): number[] {
  return livingSlots(state.player).map((entry) => entry.slot)
}

export function resolveTurn(prev: BattleState, playerAction: Action | readonly Action[]): TurnResult {
  const actions = Array.isArray(playerAction) ? [...playerAction] : [playerAction]
  const needed = livingPlayerActions(prev)
  if (needed.length === 0) return { state: prev, frames: [] }
  if (formatOf(prev) === 'singles') {
    const only = actions[0]
    if (!only || !isLegal(prev, 'player', only)) return { state: prev, frames: [] }
  } else {
    if (actions.length !== needed.length) return { state: prev, frames: [] }
    for (let i = 0; i < needed.length; i += 1) {
      const action = actions[i]
      const slot = needed[i]
      if (!action || slot === undefined) return { state: prev, frames: [] }
      if (!isLegal(prev, 'player', { ...action, slot })) return { state: prev, frames: [] }
    }
  }
  const state = structuredClone(prev)
  const rng = rngFromState(state)
  const foeActions = chooseAiActions(state, rng)
  const playerReady =
    formatOf(state) === 'singles'
      ? actions.map((action) => ({ ...action, slot: action.slot ?? 0 }))
      : actions.map((action, index) => ({ ...action, slot: needed[index] ?? action.slot ?? 0 }))
  return playTurn(state, playerReady, foeActions, rng)
}

/** 测试可以直接指定双方行动。会修改传入的 state。 */
export function resolveBoth(
  state: BattleState,
  playerAction: Action | readonly Action[],
  foeAction: Action | readonly Action[],
  rng: Rng,
): TurnResult {
  const playerActions = (Array.isArray(playerAction) ? playerAction : [playerAction]).map((action) => ({
    ...action,
    slot: action.slot ?? 0,
  }))
  const foeActions = (Array.isArray(foeAction) ? foeAction : [foeAction]).map((action) => ({
    ...action,
    slot: action.slot ?? 0,
  }))
  return playTurn(state, playerActions, foeActions, rng)
}

export function submitReplacement(prev: BattleState, partyIndex: number): TurnResult {
  if (prev.phase !== 'playerMustSwitch') return { state: prev, frames: [] }
  const next = prev.player.party[partyIndex]
  if (!next || next.fainted) return { state: prev, frames: [] }
  if (slotsOf(prev.player).includes(partyIndex)) return { state: prev, frames: [] }
  const state = structuredClone(prev)
  const rng = rngFromState(state)
  const log = createLog(state)
  const slot = state.switchSlots?.[0] ?? emptySlots(state.player)[0] ?? 0
  switchTo(state, 'player', partyIndex, log, 'forced', slot)
  const remain = benchIndices(state.player).length > 0 ? emptySlots(state.player) : []
  state.switchSlots = remain
  fillFoeSlots(state, rng, log)
  if ((state.switchSlots?.length ?? 0) > 0 && benchIndices(state.player).length > 0) {
    state.phase = 'playerMustSwitch'
    log.step('选择下一只出战的灵兽。', 'neutral')
  } else {
    state.switchSlots = []
    state.phase = living(state.player) === 0 || living(state.foe) === 0 ? state.phase : 'battle'
    if (living(state.player) === 0 || living(state.foe) === 0) syncOutcome(state, rng, log)
    else state.phase = 'battle'
  }
  log.patchLast()
  return { state, frames: log.frames }
}

function playTurn(state: BattleState, playerActions: Action[], foeActions: Action[], rng: Rng): TurnResult {
  const log = createLog(state)
  for (const side of [state.player, state.foe]) {
    side.wideGuard = false
    for (const mon of side.party) {
      mon.movedThisTurn = false
      mon.protect = false
      mon.helpingHand = false
      mon.followMe = false
    }
  }

  const leads = formatOf(state) === 'singles'
    ? [activeMon(state.player), activeMon(state.foe)]
    : [...fieldMons(state.player), ...fieldMons(state.foe)]
  const coin = formatOf(state) === 'singles' ? fieldCoinFlip(leads) : null
  const ordered = orderActions(
    [...playerActions.map((action) => toOrder(state, 'player', action)), ...foeActions.map((action) => toOrder(state, 'foe', action))],
    rng,
    {
      coinFlipMoves: Boolean(coin),
      moveFirstChance: coin?.firstChance,
      trickRoom: (state.field?.trickRoom ?? 0) > 0,
    },
  )
  const moveActions = ordered.filter((action) => action.kind === 'move')
  if (coin && moveActions.length >= 2) {
    const first = moveActions[0]
    if (first) {
      log.step(`${coin.name}无视速度和先制度，由${actorAt(state, first.side, first.slot ?? 0).name}率先出手！`, 'neutral')
    }
  }

  for (const action of ordered) {
    const slot = action.slot ?? 0
    const mon = monAt(state[action.side], slot)
    if (!mon || mon.fainted) continue
    if (action.kind === 'switch') {
      const next = state[action.side].party[action.index]
      if (!next || next.fainted || slotsOf(state[action.side]).includes(action.index)) continue
      switchTo(state, action.side, action.index, log, 'voluntary', slot)
      continue
    }
    if (action.kind === 'item') {
      runItem(state, action.side, action.itemId ?? '', action.index, log)
      mon.movedThisTurn = true
      continue
    }
    runMove(state, action.side, action.index, rng, log, false, undefined, slot, {
      side: action.targetSide ?? (action.side === 'player' ? 'foe' : 'player'),
      slot: action.targetSlot ?? 0,
    })
  }

  finishTurn(state, rng, log)
  return { state, frames: log.frames }
}

function finishTurn(state: BattleState, rng: Rng, log: Log) {
  const actors = (['player', 'foe'] as const)
    .flatMap((side) =>
      livingSlots(state[side]).map((entry) => ({
        side,
        slot: entry.slot,
        mon: entry.mon,
        speed: speedOf(state, side, entry.mon),
        tie: rng.next(),
      })),
    )
    .filter((entry) => !entry.mon.fainted && entry.mon.hp > 0)
    .sort((a, b) => b.speed - a.speed || a.tie - b.tie)

  for (const actor of actors) {
    if (actor.mon.fainted || actor.mon.hp <= 0) continue
    const hpBeforeResidual = actor.mon.hp
    const residual = applyResidual(actor.mon)
    if (!residual.message || residual.damage <= 0) continue
    log.step(residual.message, 'hit', { hintSide: actor.side, delta: -residual.damage })
    if (actor.mon.hp <= 0) {
      if (!rescueBench(state, actor.side, actor.mon, hpBeforeResidual, log, rng)) faintMon(state, actor.side, actor.mon, log)
    } else if (actor.mon.hp < hpBeforeResidual) {
      noteThreshold(actor.mon, hpBeforeResidual, actor.mon.hp, actor.side, log, rng)
    }
  }
  healRelicTurn(state, log)
  healSpring(state, log)
  tickField(state)
  clearTurnFlags(state)

  syncOutcome(state, rng, log)
  if (state.phase !== 'ended') state.turn += 1
  log.patchLast()
}

function syncOutcome(state: BattleState, rng: Rng, log: Log) {
  const playerAlive = living(state.player)
  const foeAlive = living(state.foe)
  if (playerAlive === 0 && foeAlive === 0) {
    state.phase = 'ended'
    state.winner = 'draw'
    log.step('双方同时倒下，这一局是平局。', 'neutral')
    return
  }
  if (playerAlive === 0) {
    state.phase = 'ended'
    state.winner = 'foe'
    log.step('你的灵兽全部倒下了……', 'neutral')
    return
  }
  if (foeAlive === 0) {
    state.phase = 'ended'
    state.winner = 'player'
    reviveFallen(state, log)
    log.step('你赢得了对决！', 'neutral')
    return
  }
  fillFoeSlots(state, rng, log)
  const playerEmpty = emptySlots(state.player).filter(() => benchIndices(state.player).length > 0)
  if (playerEmpty.length > 0) {
    state.switchSlots = playerEmpty
    state.phase = 'playerMustSwitch'
    log.step('选择下一只出战的灵兽。', 'neutral')
    return
  }
  state.switchSlots = []
  state.phase = 'battle'
}

function fillFoeSlots(state: BattleState, rng: Rng, log: Log) {
  for (const slot of emptySlots(state.foe)) {
    const bench = benchIndices(state.foe)
    if (bench.length === 0) {
      const slots = slotsOf(state.foe)
      slots[slot] = -1
      state.foe.slots = slots
      continue
    }
    const pick = chooseAiReplacement(state, rng)
    const index = bench.includes(pick) ? pick : bench[0]
    if (index === undefined) continue
    switchTo(state, 'foe', index, log, 'forced', slot)
  }
  syncActive(state.foe)
}

function living(side: BattleState['player']): number {
  return side.party.filter((mon) => !mon.fainted).length
}

function switchTo(
  state: BattleState,
  side: SideId,
  index: number,
  log: Log,
  reason: 'voluntary' | 'forced',
  slot = 0,
) {
  const bench = state[side]
  const slots = slotsOf(bench)
  const outgoingIndex = slots[slot] ?? bench.active
  const outgoing = outgoingIndex >= 0 ? bench.party[outgoingIndex] : undefined
  const incoming = bench.party[index]
  if (!incoming) return
  if (outgoing && !outgoing.fainted) {
    scrubFieldExit(outgoing, log)
    outgoing.movedThisTurn = true
  }
  slots[slot] = index
  bench.slots = [...slots]
  if (slot === 0) bench.active = index
  syncActive(bench)
  if (incoming.uid) incoming.appeared = true
  incoming.justEntered = true
  incoming.protectStreak = 0
  scrubFieldExit(incoming, log)

  if (side === 'player') {
    if (reason === 'voluntary' && outgoing && !outgoing.fainted) {
      log.step(`${outgoing.name}，回来吧！`, 'switch', { hintSide: side })
    }
    log.step(`去吧！${incoming.name}！`, 'switch', { hintSide: side })
  } else {
    if (reason === 'voluntary' && outgoing && !outgoing.fainted) {
      log.step(`${outgoing.name} 被收回了！`, 'switch', { hintSide: side })
    }
    log.step(`对手派出了 ${incoming.name}！`, 'switch', { hintSide: side })
  }
  applyEntryBoost(state, incoming, side, log)
  if (reason === 'voluntary' && side === 'player') {
    healOnSwitch(state, incoming, log)
    const stages = collectRelicMods(state.relics ?? []).voluntarySwitchSpe
    if (stages > 0 && !incoming.fainted) {
      log.step('换位符发动了！', 'status', { hintSide: 'player' })
      shiftStage(incoming, 'spe', stages, 'player', log, null)
    }
  }
  if (reason === 'forced') applyRelicSwitch(state, incoming, side, log)
}

function healOnSwitch(state: BattleState, mon: BattleMon, log: Log) {
  const fraction = collectRelicMods(state.relics ?? []).switchHeal
  if (fraction <= 0 || mon.fainted || mon.hp <= 0 || mon.hp >= mon.maxHp) return
  const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp * fraction)))
  mon.hp += gained
  log.step(`${mon.name} 被归位恢复了 ${gained} 点体力！`, 'heal', { hintSide: 'player', delta: gained })
}

function gearBlocksStatus(mon: BattleMon, side: SideId, status: string): boolean {
  if (side !== 'player') return false
  const gear = equipmentEffect(mon.equipmentId)
  return gear?.kind === 'statusImmune' && gear.statuses.includes(status as 'poison' | 'toxic' | 'burn')
}

function purifyIfNeeded(state: BattleState, mon: BattleMon, side: SideId, log: Log) {
  if (side !== 'player' || !mon.status || state.purifyUsed) return
  if (!collectRelicMods(state.relics ?? []).purifyOnce) return
  state.purifyUsed = true
  mon.status = null
  mon.statusCounter = 0
  log.step(`净化露解除了 ${mon.name} 的异常！`, 'status', { hintSide: side })
}

function wardPlayerStatus(state: BattleState, side: SideId, rng: Rng): boolean {
  if (side !== 'player') return false
  const chance = collectRelicMods(state.relics ?? []).statusWard
  if (chance <= 0) return false
  return rng.int(1, 100) <= chance
}

function applyEntryBoost(state: BattleState, mon: BattleMon, side: SideId, log: Log) {
  const boosts = entryStatBoosts(mon)
  if (boosts.length > 0 && !mon.fainted) {
    log.step(`${mon.name}的${boosts[0]?.name}！`, 'status', { hintSide: side })
    for (const boost of boosts) shiftStage(mon, boost.stat, boost.stages, side, log, null)
  }
  cureImmuneStatus(mon, side, log)
  const gamble = gambleRule(mon)
  if (gamble && !mon.fainted) rollGamble(mon, gamble, rngFromState(state), side, log)
}

function cureImmuneStatus(mon: BattleMon, side: SideId, log: Log) {
  if (!mon.status || mon.fainted) return
  if (gearBlocksStatus(mon, side, mon.status)) {
    const label = statusLabel[mon.status]
    mon.status = null
    mon.statusCounter = 0
    log.step(`${mon.name} 的净身符治好了${label}！`, 'status', { hintSide: side })
    return
  }
  const immune = statusImmunity(mon, mon.status)
  if (!immune) return
  const label = statusLabel[mon.status]
  mon.status = null
  mon.statusCounter = 0
  log.step(`${mon.name}的${immune.name}治好了${label}！`, 'status', { hintSide: side })
}

function rollGamble(
  mon: BattleMon,
  rule: { name: string; up: number; down: number; upCount: number },
  rng: Rng,
  side: SideId,
  log: Log,
) {
  const pool = ['atk', 'def', 'spa', 'spd', 'spe'] as const
  const ups: (typeof pool)[number][] = []
  const rest = [...pool]
  const count = Math.min(rule.upCount, rest.length)
  for (let index = 0; index < count; index += 1) {
    const picked = rest.splice(rng.int(0, rest.length - 1), 1)[0]
    if (picked) ups.push(picked)
  }
  const down = rule.down > 0 ? rest[rng.int(0, Math.max(0, rest.length - 1))] : undefined
  log.step(`${mon.name}的${rule.name}！`, 'status', { hintSide: side })
  for (const stat of ups) shiftStage(mon, stat, rule.up, side, log, null)
  if (down && rule.down > 0) shiftStage(mon, down, -rule.down, side, log, null)
}

function applyRelicStart(state: BattleState, log: Log) {
  const mods = collectRelicMods(state.relics ?? [])
  for (const entry of livingSlots(state.player)) {
    const mon = entry.mon
    if (mon.fainted) continue
    for (const boost of mods.startStages) {
      const relic = (state.relics ?? []).map((id) => relicById(id)).find((item) => item?.effects.some((effect) => effect.kind === 'startStage' && effect.stat === boost.stat))
      if (relic) log.step(`${relic.name}发动了！`, 'status', { hintSide: 'player' })
      shiftStage(mon, boost.stat, boost.stages, 'player', log, null)
    }
  }
  if (formatOf(state) === 'doubles' && mods.doublesStartGuard) {
    log.step('双生印发动了！', 'status', { hintSide: 'player' })
    for (const entry of livingSlots(state.player)) {
      shiftStage(entry.mon, 'def', 1, 'player', log, null)
      shiftStage(entry.mon, 'spd', 1, 'player', log, null)
    }
  }
}

function applyRelicSwitch(state: BattleState, mon: BattleMon, side: SideId, log: Log) {
  const stages = collectRelicMods(state.relics ?? []).switchStages
  if (stages <= 0 || mon.fainted || side !== 'player') return
  const relic = (state.relics ?? []).map((id) => relicById(id)).find((item) => item?.effects.some((effect) => effect.kind === 'switchStages'))
  if (relic) log.step(`${relic.name}发动了！`, 'status', { hintSide: side })
  for (const stat of ['atk', 'def', 'spa', 'spd', 'spe'] as const) {
    shiftStage(mon, stat, stages, side, log, null)
  }
}

function faintMon(state: BattleState, side: SideId, mon: BattleMon, log: Log) {
  if (mon.fainted) return
  mon.hp = 0
  mon.fainted = true
  mon.status = null
  mon.statusCounter = 0
  mon.confusion = 0
  mon.flinch = false
  mon.protect = false
  mon.stages = zeroStages()
  mon.debuffLock = null
  log.step(`${mon.name} 倒下了！`, 'faint', { hintSide: side })
  if (side === 'foe') healOnFoeFaint(state, log)
  if (side === 'player' && formatOf(state) === 'doubles' && collectRelicMods(state.relics ?? []).allyFaintBoost) {
    log.step('援护铃发动了！', 'status', { hintSide: 'player' })
    for (const entry of livingSlots(state.player)) {
      if (entry.mon === mon) continue
      shiftStage(entry.mon, 'atk', 1, 'player', log, null)
      shiftStage(entry.mon, 'spa', 1, 'player', log, null)
    }
  }
}

function healRelicTurn(state: BattleState, log: Log) {
  const mods = collectRelicMods(state.relics ?? [])
  for (const entry of livingSlots(state.player)) {
    const mon = entry.mon
    if (!mon.fainted && mon.hp > 0 && mon.hp < mon.maxHp && mods.endTurnFraction > 0) {
      const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp * mods.endTurnFraction)))
      mon.hp += gained
      log.step(`${mon.name} 被潮息恢复了 ${gained} 点体力！`, 'heal', { hintSide: 'player', delta: gained })
    }
    if (mods.endTurnCure && !mon.fainted && mon.status) {
      mon.status = null
      mon.statusCounter = 0
      log.step(`清露治好了 ${mon.name} 的异常！`, 'status', { hintSide: 'player' })
    }
    const gear = equipmentEffect(mon.equipmentId)
    if (gear?.kind === 'endTurnHeal' && !mon.fainted && mon.hp > 0 && mon.hp < mon.maxHp) {
      const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp * gear.fraction)))
      mon.hp += gained
      log.step(`${mon.name} 被回春珠恢复了 ${gained} 点体力！`, 'heal', { hintSide: 'player', delta: gained })
    }
  }
}

function healSpring(state: BattleState, log: Log) {
  for (const side of ['player', 'foe'] as const) {
    for (const entry of livingSlots(state[side])) {
      const mon = entry.mon
      if (mon.abilityId !== 'spring' || mon.fainted || mon.hp <= 0 || mon.hp >= mon.maxHp) continue
      const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp / 16)))
      mon.hp += gained
      log.step(`${mon.name}的源源不息恢复了 ${gained} 点体力！`, 'heal', { hintSide: side, delta: gained })
    }
  }
}

function defenseStageFor(move: MoveData, target: BattleMon, stat: 'def' | 'spd'): number {
  const stage = stageOf(target, stat)
  return move.ignorePositiveDefense ? Math.min(0, stage) : stage
}

function noteGodforce(mon: BattleMon, foe: BattleMon, side: SideId, log: Log) {
  if (mon.abilityId !== 'godforce' || mon.godforceUsed || mon.fainted || mon.hp <= 0) return
  mon.godforceUsed = true
  const rank = abilityStage(mon.abilityStage)
  const stages = foe.level > mon.level ? rank * 2 : rank
  log.step(`${mon.name}的神之力！`, 'status', { hintSide: side })
  for (const stat of ['atk', 'def', 'spa', 'spd', 'spe'] as const) shiftStage(mon, stat, stages, side, log, null)
}

/** 会扣体力的招式伤害。连续攻击每一击各算一次。反作用和异常伤害不进这里。 */
function noteSpringHit(mon: BattleMon, side: SideId, log: Log) {
  if (mon.abilityId !== 'spring') return
  const hits = (mon.springHits ?? 0) + 1
  mon.springHits = hits
  const stage = abilityStage(mon.abilityStage)
  if (hits === 1 && !mon.fainted && mon.hp > 0) {
    const boost = stage >= 3 ? 2 : 1
    log.step(`${mon.name}的源源不息！`, 'status', { hintSide: side })
    shiftStage(mon, 'def', boost, side, log, null)
    shiftStage(mon, 'spd', boost, side, log, null)
  }
  if (hits === 3 && stage < 2 && !mon.fainted && mon.hp > 0) {
    mon.springLock = 2
    log.step(`${mon.name}停住了，接下来 2 回合无法行动！`, 'status', { hintSide: side })
  }
}

function reviveFallen(state: BattleState, log: Log) {
  const fraction = collectRelicMods(state.relics ?? []).reviveFainted
  if (fraction <= 0) return
  for (const mon of state.player.party) {
    if (!mon.fainted && mon.hp > 0) continue
    mon.fainted = false
    mon.hp = Math.max(1, Math.floor(mon.maxHp * fraction))
    mon.status = null
    mon.statusCounter = 0
    log.step(`长明灯让 ${mon.name} 以 ${mon.hp} 点体力复活了！`, 'heal', { hintSide: 'player', delta: mon.hp })
  }
}

function healOnFoeFaint(state: BattleState, log: Log) {
  const mods = collectRelicMods(state.relics ?? [])
  for (const entry of livingSlots(state.player)) {
    const ally = entry.mon
    if (ally.fainted || ally.hp <= 0) continue
    let heal = mods.foeFaintHeal
    if (mods.foeFaintFraction > 0) heal += Math.max(1, Math.floor(ally.maxHp * mods.foeFaintFraction))
    if (heal <= 0 || ally.hp >= ally.maxHp) continue
    const gained = Math.min(ally.maxHp - ally.hp, heal)
    ally.hp += gained
    const relic = (state.relics ?? []).map((id) => relicById(id)).find((item) =>
      item?.effects.some((effect) => effect.kind === 'foeFaintHeal' || effect.kind === 'foeFaintFraction'),
    )
    log.step(`${relic?.name ?? '遗物'}让 ${ally.name} 恢复了 ${gained} 点体力！`, 'heal', { hintSide: 'player', delta: gained })
  }
}

function scrubFieldExit(mon: BattleMon, log: Log) {
  mon.stages = zeroStages()
  mon.flinch = false
  mon.burrowed = false
  if (!mon.debuffLock?.confusion) mon.confusion = 0
  if (mon.status === 'toxic' && !mon.debuffLock?.status) mon.statusCounter = 1
  if (hasLockedDebuff(mon) && mon.debuffLock) {
    log.step(lockMessage(mon.debuffLock), 'neutral')
  }
}

function resetVolatileStages(mon: BattleMon, log: Log) {
  mon.stages = zeroStages()
  if (hasLockedDebuff(mon) && mon.debuffLock) {
    log.step(lockMessage(mon.debuffLock), 'neutral')
  }
}

function cureStatusAndConfusion(mon: BattleMon, log: Log) {
  let blocked = false
  if (mon.status) {
    if (mon.debuffLock?.status) blocked = true
    else {
      mon.status = null
      mon.statusCounter = 0
    }
  }
  if (mon.confusion > 0) {
    if (mon.debuffLock?.confusion) blocked = true
    else mon.confusion = 0
  }
  if (blocked && mon.debuffLock) log.step(lockMessage(mon.debuffLock), 'neutral')
}

interface Incoming {
  dealt: number
  survival: 'none' | 'endure' | 'bench' | 'guard'
  saver: BattleMon | null
}

function findBenchSaver(state: BattleState, side: SideId, victim: BattleMon): BattleMon | null {
  const party = state[side].party
  if (!slotsOf(state[side]).some((index) => index >= 0 && party[index] === victim)) return null
  for (const mon of party) {
    if (mon === victim || mon.fainted || mon.benchSaveUsed) continue
    if (slotsOf(state[side]).includes(party.indexOf(mon))) continue
    if (benchSaveRule(mon)) return mon
  }
  return null
}

/** 直接伤害可以满血硬撑。任何致命伤都可以被替补守护挡住。返回实际扣掉的体力。 */
function applyIncoming(state: BattleState, side: SideId, mon: BattleMon, amount: number, direct: boolean): Incoming {
  if (amount <= 0 || mon.fainted || mon.hp <= 0) return { dealt: 0, survival: 'none', saver: null }
  if (direct && side === 'player') {
    const mods = collectRelicMods(state.relics ?? [])
    let reduce = mods.damageReduce
    if (formatOf(state) === 'doubles') reduce += mods.doublesDamageReduce
    const gear = equipmentEffect(mon.equipmentId)
    if (gear?.kind === 'damageReduce') reduce += gear.percent
    if (reduce > 0) amount = Math.max(1, Math.floor((amount * (100 - Math.min(90, reduce))) / 100))
  }
  const lethal = amount >= mon.hp
  const endure = endureFullRule(mon)
  const aboveGate =
    endure?.gate === 'full'
      ? mon.hp === mon.maxHp
      : endure?.gate === 'half'
        ? mon.hp * 2 >= mon.maxHp
        : endure?.gate === 'any'
  if (lethal && direct && endure && aboveGate && mon.hp > 1 && !(endure.once && mon.endureUsed)) {
    if (endure.once) mon.endureUsed = true
    const dealt = mon.hp - 1
    mon.hp = 1
    return { dealt, survival: 'endure', saver: null }
  }
  if (lethal) {
    const saver = findBenchSaver(state, side, mon)
    if (saver) {
      const dealt = mon.hp > 1 ? mon.hp - 1 : 0
      mon.hp = 1
      saver.benchSaveUsed = true
      return { dealt, survival: 'bench', saver }
    }
    if (direct && side === 'player' && collectRelicMods(state.relics ?? []).guardOnce && !state.relicGuardUsed && mon.hp > 1) {
      state.relicGuardUsed = true
      const dealt = mon.hp - 1
      mon.hp = 1
      return { dealt, survival: 'guard', saver: null }
    }
    const dealt = mon.hp
    mon.hp = 0
    return { dealt, survival: 'none', saver: null }
  }
  mon.hp -= amount
  return { dealt: amount, survival: 'none', saver: null }
}

function announceIncoming(mon: BattleMon, side: SideId, before: number, incoming: Incoming, log: Log, rng: Rng) {
  if (incoming.survival === 'endure') {
    const rule = endureFullRule(mon)
    if (rule) log.step(`${mon.name}的${rule.name}！挺住了！`, 'status', { hintSide: side })
  }
  if (incoming.survival === 'guard') {
    log.step(`不灭芯保住了 ${mon.name}，留下了 1 点体力！`, 'status', { hintSide: side })
  }
  if (incoming.survival === 'bench' && incoming.saver) {
    const rule = benchSaveRule(incoming.saver)
    if (rule) {
      log.step(`${incoming.saver.name}的${rule.name}！`, 'status', { hintSide: side })
      for (const stat of rule.stats) shiftStage(mon, stat, rule.stages, side, log, null)
    }
  }
  if (mon.hp > 0) noteThreshold(mon, before, mon.hp, side, log, rng)
}

function noteThreshold(mon: BattleMon, before: number, after: number, side: SideId, log: Log, rng: Rng) {
  const rule = thresholdBoostRule(mon)
  if (rule && after > 0 && mon.maxHp > 0) {
    const wasAbove = before * rule.belowDen >= mon.maxHp * rule.belowNum
    const nowBelow = after * rule.belowDen < mon.maxHp * rule.belowNum
    if (wasAbove && nowBelow) {
      log.step(`${mon.name}的${rule.name}！`, 'status', { hintSide: side })
      for (const stat of rule.stats) shiftStage(mon, stat, rule.stages, side, log, null)
    }
  }
  noteGamble(mon, before, after, side, log, rng)
}

function noteGamble(mon: BattleMon, before: number, after: number, side: SideId, log: Log, rng: Rng) {
  const rule = gambleRule(mon)
  if (!rule || mon.gambleLowUsed || after <= 0 || mon.maxHp <= 0) return
  if (!(before * 2 >= mon.maxHp && after * 2 < mon.maxHp)) return
  mon.gambleLowUsed = true
  rollGamble(mon, rule, rng, side, log)
}

function rescueBench(state: BattleState, side: SideId, mon: BattleMon, before: number, log: Log, rng: Rng): boolean {
  if (mon.hp > 0 || before <= 0) {
    if (mon.hp > 0 && mon.hp < before) noteThreshold(mon, before, mon.hp, side, log, rng)
    return false
  }
  const saver = findBenchSaver(state, side, mon)
  if (!saver) return false
  mon.hp = 1
  saver.benchSaveUsed = true
  const rule = benchSaveRule(saver)
  if (rule) {
    log.step(`${saver.name}的${rule.name}！`, 'status', { hintSide: side })
    for (const stat of rule.stats) shiftStage(mon, stat, rule.stages, side, log, null)
  }
  noteThreshold(mon, before, mon.hp, side, log, rng)
  return true
}

function chooseAim(
  state: BattleState,
  move: MoveData,
  actor: BattleMon,
  rng: Rng,
  log: Log,
  preset?: 'self' | 'foe',
): 'self' | 'foe' {
  const base: 'self' | 'foe' = preset ?? (move.target === 'self' ? 'self' : 'foe')
  const rule = fieldRandomTarget(
    formatOf(state) === 'singles'
      ? [activeMon(state.player), activeMon(state.foe)]
      : [...fieldMons(state.player), ...fieldMons(state.foe)],
  )
  if (!rule || rule.exempt(actor)) return base
  const aim = rng.next() < rule.selfTargetChance ? 'self' : 'foe'
  if (aim !== base) {
    log.step(
      aim === 'self' ? `${rule.name}使攻击落到了自己身上！` : `${rule.name}使这招落到了对手身上！`,
      'neutral',
    )
  }
  return aim
}

function followsAim(move: MoveData, effectTarget: 'self' | 'foe'): boolean {
  return move.target === 'self' ? effectTarget === 'self' : effectTarget === 'foe'
}

function runMove(
  state: BattleState,
  side: SideId,
  index: number,
  rng: Rng,
  log: Log,
  fromExtra = false,
  aimPreset?: 'self' | 'foe',
  actorSlot = 0,
  chosen?: { side: SideId; slot: number },
) {
  const mon = actorAt(state, side, actorSlot)
  mon.movedThisTurn = true
  const foeSide = opposite(side)

  const hpBeforeInterrupt = mon.hp
  const interrupt = resolveInterrupt(mon, rng)
  for (const event of interrupt.events) {
    log.step(event.message, event.selfDamage ? 'hit' : 'status', {
      hintSide: side,
      delta: event.selfDamage ? -event.selfDamage : undefined,
    })
  }
  if (mon.hp <= 0) {
    if (!rescueBench(state, side, mon, hpBeforeInterrupt, log, rng)) faintMon(state, side, mon, log)
  } else if (mon.hp < hpBeforeInterrupt) {
    noteThreshold(mon, hpBeforeInterrupt, mon.hp, side, log, rng)
  }
  if (!interrupt.canMove || mon.fainted) {
    if (mon.burrowed) {
      mon.burrowed = false
      log.step(`${mon.name} 从地下回到了地面。`, 'status', { hintSide: side })
    }
    return
  }

  let move = lookupMove(mon, index)
  let releasing = false
  if (mon.burrowed) {
    mon.burrowed = false
    releasing = true
    move = moveById('dig') ?? move
    log.step(`${mon.name} 钻出来了！`, 'neutral')
  }
  if (!move) {
    log.step('但是失败了！', 'neutral')
    return
  }
  if (!releasing && move.id !== 'struggle') {
    const slot = mon.moves[index]
    if (!slot) return
    slot.pp -= 1
    if (side === 'player') {
      const back = collectRelicMods(state.relics ?? []).ppOnMove
      if (back > 0) slot.pp = Math.min(slot.maxPp, slot.pp + back)
    }
  }
  if (!releasing && move.effects.some((effect) => effect.kind === 'burrow')) {
    mon.burrowed = true
    if (!fromExtra) log.step(`${mon.name} 使出了${move.name}！`, 'neutral')
    log.step(`${mon.name} 钻入了地下！`, 'status', { hintSide: side })
    return
  }
  if (!fromExtra && !releasing) log.step(`${mon.name} 使出了${move.name}！`, 'neutral')

  if (move.effects.some((effect) => effect.kind === 'fakeOut') && !mon.justEntered) {
    mon.protectStreak = 0
    log.step('但是失败了！', 'neutral')
    applyHuilan(mon, move, side, log)
    if (!fromExtra) tryExtraMove(state, side, index, rng, log, actorSlot)
    return
  }

  if (runUtilityMove(state, mon, move, side, actorSlot, rng, log)) {
    applyHuilan(mon, move, side, log)
    healAfterStatusMove(state, mon, move, side, log)
    if (!fromExtra) tryExtraMove(state, side, index, rng, log, actorSlot)
    return
  }

  mon.protectStreak = 0
  let aims: Aim[]
  if (aimPreset === 'self') {
    aims = [{ side, slot: actorSlot, mon }]
  } else if (move.target === 'foe' || move.target === 'self') {
    const aim = chooseAim(state, move, mon, rng, log, aimPreset)
    if (aim === 'self') aims = [{ side, slot: actorSlot, mon }]
    else {
      const resolved = resolveAims(state, side, actorSlot, { ...move, target: 'foe' }, chosen)
      if (resolved.failed || resolved.aims.length === 0) {
        log.step(resolved.failed ?? '但是失败了！', 'neutral')
        applyHuilan(mon, move, side, log)
        if (!fromExtra) tryExtraMove(state, side, index, rng, log, actorSlot)
        return
      }
      aims = resolved.aims
    }
  } else {
    const resolved = resolveAims(state, side, actorSlot, move, chosen)
    if (resolved.failed || resolved.aims.length === 0) {
      log.step(resolved.failed ?? '但是失败了！', 'neutral')
      applyHuilan(mon, move, side, log)
      if (!fromExtra) tryExtraMove(state, side, index, rng, log, actorSlot)
      return
    }
    aims = resolved.aims
  }

  const hittable = aims.filter((aim) => !blockedByGuard(state, move, mon, side, aim))
  const spread = isSpread(move) && hittable.length >= 2
  let struck = false
  let lastTarget = aims[0]?.mon ?? mon
  let lastSide: SideId = aims[0]?.side ?? foeSide

  for (const aim of aims) {
    lastTarget = aim.mon
    lastSide = aim.side
    const targetSide = aim.side
    const target = aim.mon
    if (blockedByGuard(state, move, mon, side, aim)) {
      log.step(`${target.name} 守住了攻击！`, 'miss', { hintSide: targetSide })
      continue
    }

  if (target.burrowed && target !== mon && aim.side !== side) {
    log.step(`${target.name} 钻在地下，没有打中！`, 'miss', { hintSide: targetSide })
  } else if (move.category === 'status' && move.power === 0 && !move.effects.some((effect) => effect.kind === 'fixedDamage')) {
    struck = runStatusMove(state, mon, target, move, side, targetSide, rng, log)
  } else if (!accuracyHits(move, mon, target, rng)) {
    log.step(`${mon.name} 的攻击没有命中！`, 'miss', { hintSide: targetSide })
  } else {
  struck = true
  const eff = move.typeless ? { num: 1, den: 1, value: 1 } : effectivenessOf(move.type, target.types)
  if (eff.num === 0) {
    log.step(`对 ${target.name} 没有效果……`, 'miss', { hintSide: targetSide })
  } else {

  if (move.type === 'flame' && target.status === 'freeze') {
    target.status = null
    target.statusCounter = 0
    log.step(`${target.name} 解冻了！`, 'status', { hintSide: targetSide })
  }

  const fixed = move.effects.find((effect) => effect.kind === 'fixedDamage')
  const multi = move.effects.find((effect) => effect.kind === 'multiHit')
  let totalDealt = 0

  if (move.category !== 'status' && (move.power > 0 || fixed)) {
    if (!fixed && eff.value > 1) log.step('效果拔群！', 'neutral')
    else if (!fixed && eff.value > 0 && eff.value < 1) log.step('效果不好……', 'neutral')

    const hitMin = multi && multi.kind === 'multiHit' ? multi.min : 1
    const hitMax = multi && multi.kind === 'multiHit' ? multi.max : 1
    const hits = fixed ? 1 : rollMultiHit(hitMin, hitMax, (min, max) => rng.int(min, max))
    let landed = 0
    for (let hit = 0; hit < hits; hit += 1) {
      if (target.fainted) break
      let crit = false
      let amount = 0
      if (fixed && fixed.kind === 'fixedDamage') {
        amount = fixed.amount === 'level' ? mon.level : fixed.amount
      } else {
        const playerMods = side === 'player' ? collectRelicMods(state.relics ?? []) : null
        const gear = side === 'player' ? equipmentEffect(mon.equipmentId) : null
        const critBonus = (playerMods?.critStage ?? 0) + (gear?.kind === 'critStage' ? gear.amount : 0)
        crit = rollCrit(move, rng, critBonus)
        if (move.critAfterTarget && target !== mon && target.movedThisTurn) crit = true
        const category = move.category === 'special' ? 'special' : 'physical'
        const attackStat = category === 'physical' ? 'atk' : 'spa'
        const defenseStat = category === 'physical' ? 'def' : 'spd'
        const pearl = playerMods?.critMultiplier
        amount = computeDamage({
          level: mon.level,
          power: boostedPower(state, mon, move, side),
          critNum: crit && pearl ? pearl.num : undefined,
          critDen: crit && pearl ? pearl.den : undefined,
          attack: category === 'physical' ? mon.stats.atk : mon.stats.spa,
          defense: category === 'physical' ? target.stats.def : target.stats.spd,
          attackStage: stageOf(mon, category === 'physical' ? 'atk' : 'spa'),
          defenseStage: defenseStageFor(move, target, category === 'physical' ? 'def' : 'spd'),
          stab: mon.types.includes(move.type) && !move.typeless,
          effNum: eff.num,
          effDen: eff.den,
          burn: category === 'physical' && mon.status === 'burn',
          crit,
          randomRoll: rng.int(85, 100),
          modifyAttack: (staged) => applyAbilityStat(mon, attackStat, staged),
          modifyDefense: (staged) => applyAbilityStat(target, defenseStat, staged),
        })
      }
      const boost = mon.typeBoosts?.[move.type]
      if (boost && amount > 0) amount = Math.max(1, pokeRoundDiv(amount, boost.num, boost.den))
      const typePower = !fixed ? typePowerFactor(mon, move.type, move.category) : null
      if (typePower && amount > 0) amount = Math.max(1, pokeRoundDiv(amount, typePower.num, typePower.den))
      const relicPower = !fixed && side === 'player' ? relicDamageMultiplier(state.relics, move, mon.speciesId) : null
      if (relicPower && amount > 0) amount = Math.max(1, pokeRoundDiv(amount, relicPower.num, relicPower.den))
      if (!fixed && side === 'player' && amount > 0) {
        const mods = collectRelicMods(state.relics ?? [])
        if (mods.lowHpPower > 0 && mon.hp * 2 < mon.maxHp) amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.lowHpPower, 100))
        if (mods.statusHunt > 0 && target.status) amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.statusHunt, 100))
        if (mods.firstStrike > 0 && !state.firstStrikeUsed) {
          state.firstStrikeUsed = true
          amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.firstStrike, 100))
        }
        if (mods.doublesPairPower > 0 && formatOf(state) === 'doubles' && livingSlots(state.player).length >= 2) {
          amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.doublesPairPower, 100))
        }
        if (mods.spreadPower > 0 && isSpread(move)) amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.spreadPower, 100))
        if (mods.multiHitPower > 0 && multi) amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.multiHitPower, 100))
        if (mods.underlevelPower > 0 && target.level > mon.level) {
          amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.underlevelPower, 100))
        }
        if (mods.doublesArmy > 0 && formatOf(state) === 'doubles') {
          amount = Math.max(1, pokeRoundDiv(amount, 100 + mods.doublesArmy, 100))
        }
        const gear = equipmentTypePercent(mon.equipmentId, move.type)
        if (gear > 0) amount = Math.max(1, pokeRoundDiv(amount, 100 + gear, 100))
        const held = equipmentEffect(mon.equipmentId)
        if (held?.kind === 'doublesPower' && formatOf(state) === 'doubles') {
          amount = Math.max(1, pokeRoundDiv(amount, 100 + held.percent, 100))
        }
        if (held?.kind === 'exclusivePower' && move.exclusive === mon.speciesId) {
          amount = Math.max(1, pokeRoundDiv(amount, 100 + held.percent, 100))
        }
      }
      if (crit) log.step('击中了要害！', 'neutral')
      if (crit && side === 'player' && amount > 0) {
        const sip = collectRelicMods(state.relics ?? []).critHeal
        if (sip > 0 && !mon.fainted && mon.hp < mon.maxHp) {
          const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(amount * sip)))
          mon.hp += gained
          log.step(`${mon.name} 因要害回恢复了 ${gained} 点体力！`, 'heal', { hintSide: side, delta: gained })
        }
      }
      if (move.category === 'special' && target.abilityId === 'sandarmor' && amount > 0) {
        amount = Math.max(1, Math.floor((amount * 80) / 100))
      }
      const army = side === 'player' && formatOf(state) === 'doubles' && collectRelicMods(state.relics ?? []).doublesArmy > 0
      if (spread && amount > 0 && !army) amount = Math.max(1, pokeRoundDiv(amount, 3, 4))
      const screen = screenFactor(state, targetSide, move.category)
      if (screen && amount > 0) amount = Math.max(1, pokeRoundDiv(amount, screen.num, screen.den))
      const hpBeforeHit = target.hp
      const incoming = applyIncoming(state, targetSide, target, amount, true)
      const dealt = incoming.dealt
      totalDealt += dealt
      landed += 1
      log.step(`${target.name} 受到了 ${dealt} 点伤害！`, 'hit', {
        hintSide: targetSide,
        delta: -dealt,
        effectiveness: fixed ? undefined : eff.value,
        crit,
      })
      announceIncoming(target, targetSide, hpBeforeHit, incoming, log, rng)
      if (dealt > 0) noteSpringHit(target, targetSide, log)
      if (dealt > 0 && target !== mon) noteGodforce(target, mon, targetSide, log)
      if (target.hp <= 0) faintMon(state, targetSide, target, log)
      else if (dealt > 0 && target !== mon) {
        reflectHit(state, target, targetSide, mon, side, dealt, log, rng)
        if (mon.fainted) break
      }
      if (move.category === 'physical' && target !== mon && !mon.fainted && dealt > 0) {
        const proc = contactStatusProc(target)
        if (proc && rollChance(proc.chance, rng) && !mon.status) {
          const immune = statusImmunity(mon, proc.status)
          if (gearBlocksStatus(mon, side, proc.status)) {
            log.step(`${mon.name} 的净身符挡住了异常！`, 'status', { hintSide: side })
          } else if (immune) {
            log.step(`${mon.name} 因为${immune.name}，没有中招！`, 'status', { hintSide: side })
          } else if (wardPlayerStatus(state, side, rng)) {
            log.step(`${mon.name} 被净心挡住了异常！`, 'status', { hintSide: side })
          } else {
            mon.status = proc.status
            mon.statusCounter = proc.status === 'toxic' ? 1 : 0
            log.step(inflictedText(mon.name, proc.status), 'status', { hintSide: side })
            purifyIfNeeded(state, mon, side, log)
          }
        }
      }
      if (side === 'player' && move.category === 'physical' && target !== mon && !target.fainted && dealt > 0) {
        for (const contact of collectRelicMods(state.relics ?? []).contact) {
          if (target.status || !rollChance(contact.chance, rng)) continue
          const immune = statusImmunity(target, contact.status)
          if (immune) {
            log.step(`${target.name} 因为${immune.name}，没有中招！`, 'status', { hintSide: targetSide })
            break
          }
          if (wardPlayerStatus(state, targetSide, rng)) {
            log.step(`${target.name} 被净心挡住了异常！`, 'status', { hintSide: targetSide })
            break
          }
          target.status = contact.status
          target.statusCounter = 0
          log.step(inflictedText(target.name, contact.status), 'status', { hintSide: targetSide })
          break
        }
      }
    }
    if (multi && landed > 0) log.step(`击中了 ${landed} 次！`, 'neutral')
  }

  const drain = move.effects.find((effect) => effect.kind === 'drain')
  if (drain && drain.kind === 'drain' && totalDealt > 0 && !mon.fainted && mon.hp < mon.maxHp) {
    const actual = Math.min(mon.maxHp - mon.hp, Math.max(1, scaleFloor(totalDealt, drain.fraction)))
    mon.hp += actual
    log.step(`${mon.name} 吸取了体力！`, 'heal', { hintSide: side, delta: actual })
  }

  const recoil = move.effects.find((effect) => effect.kind === 'recoil')
  if (recoil && recoil.kind === 'recoil' && totalDealt > 0 && !mon.fainted) {
    const hpBeforeRecoil = mon.hp
    let recoilDamage = Math.max(1, scaleFloor(totalDealt, recoil.fraction))
    if (side === 'player') {
      const reduce = collectRelicMods(state.relics ?? []).recoilReduce
      if (reduce > 0) recoilDamage = Math.max(1, Math.floor((recoilDamage * (100 - reduce)) / 100))
    }
    const recoilHit = applyIncoming(state, side, mon, recoilDamage, false)
    const dealt = recoilHit.dealt
    log.step(`${mon.name} 受到了反作用力造成的伤害！`, 'hit', { hintSide: side, delta: -dealt })
    announceIncoming(mon, side, hpBeforeRecoil, recoilHit, log, rng)
    if (mon.hp <= 0) faintMon(state, side, mon, log)
  }

  const primary = move.category === 'status'
  if (!target.fainted) {
    for (const effect of move.effects) {
      if (effect.kind === 'drain' || effect.kind === 'recoil' || effect.kind === 'multiHit') continue
      if (effect.kind === 'fixedDamage' || effect.kind === 'heal') continue
      if (effect.kind === 'stat' && effect.target === 'self') continue
      applyEffect(state, effect, mon, target, move, side, targetSide, rng, log, primary)
    }
  }
  if (!mon.fainted) {
    for (const effect of move.effects) {
      if (effect.kind === 'stat' && effect.target === 'self') {
        applyEffect(state, effect, mon, target, move, side, targetSide, rng, log, primary)
      }
      if (effect.kind === 'heal') {
        const healTarget = move.target === 'self' || move.target === 'ally' ? target : mon
        const healSide = move.target === 'self' || move.target === 'ally' ? targetSide : side
        applyHeal(healTarget, effect.fraction, healSide, log)
      }
    }
  }
  }
  }
    applyBoostFromFoe(state, side, move, targetSide, log, mon, target)
    if (struck && mon.abilityId === 'mire' && target !== mon && !target.fainted) {
      if (rollChance(30, rng)) shiftStage(target, 'spe', -1, targetSide, log, null)
    }
  }
  void lastTarget
  void lastSide
  applyHuilan(mon, move, side, log)
  healAfterStatusMove(state, mon, move, side, log)
  if (!fromExtra) tryExtraMove(state, side, index, rng, log, actorSlot)
}

/** 使出招式之后。打空也算。睡眠、畏缩这类没使出的情况在更前面就返回了。 */
function applyHuilan(mon: BattleMon, move: MoveData, side: SideId, log: Log) {
  if (mon.abilityId !== 'huilan' || mon.fainted || mon.hp <= 0) return
  const stage = abilityStage(mon.abilityStage)
  const ownType = move.type === 'dragon' || move.type === 'tide'
  if (stage < 2 && !ownType) return
  if (mon.hp < mon.maxHp) {
    const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp / 10)))
    mon.hp += gained
    log.step(`${mon.name}的洄澜恢复了 ${gained} 点体力！`, 'heal', { hintSide: side, delta: gained })
  }
  if (stage >= 3) shiftStage(mon, 'acc', 1, side, log, null)
}

const stageKeys = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'] as const

function foeHasBoost(mon: BattleMon): boolean {
  if (mon.fainted) return false
  return stageKeys.some((stat) => mon.stages[stat] > 0)
}

function applyBoostFromFoe(
  state: BattleState,
  userSide: SideId,
  move: MoveData,
  targetSide: SideId,
  log: Log,
  user = activeMon(state[userSide]),
  target = activeMon(state[targetSide]),
) {
  if (move.category === 'status') return
  const userRule = boostFromFoeBoostRule(user)
  const opposingBoost = livingSlots(state[opposite(userSide)]).some((entry) => foeHasBoost(entry.mon))
  if (userRule && !user.fainted && (!userRule.requireFoeBoost || opposingBoost)) {
    const stat = move.category === 'physical' ? userRule.selfPhysical : userRule.selfSpecial
    log.step(`${user.name}的${userRule.name}！`, 'status', { hintSide: userSide })
    shiftStage(user, stat, userRule.stages, userSide, log, null)
  }
  if (target === user || target.fainted) return
  const guard = boostFromFoeBoostRule(target)
  const targetOpposingBoost = livingSlots(state[opposite(targetSide)]).some((entry) => foeHasBoost(entry.mon))
  if (!guard || !guard.defend || !targetOpposingBoost) return
  const stat = move.category === 'physical' ? guard.foePhysical : guard.foeSpecial
  log.step(`${target.name}的${guard.name}！`, 'status', { hintSide: targetSide })
  shiftStage(target, stat, guard.stages, targetSide, log, null)
}

function reflectHit(
  state: BattleState,
  target: BattleMon,
  targetSide: SideId,
  source: BattleMon,
  sourceSide: SideId,
  dealt: number,
  log: Log,
  rng: Rng,
) {
  const rule = reflectOnceRule(target)
  if (!rule || target.reflectUsed || target.hp <= 0) return
  target.reflectUsed = true
  const heal = rule.fullHeal ? target.maxHp - target.hp : Math.min(target.maxHp - target.hp, dealt)
  if (heal > 0) target.hp += heal
  const back = Math.max(1, Math.floor(dealt * rule.fraction))
  const hpBeforeReflect = source.hp
  const reflected = applyIncoming(state, sourceSide, source, back, false)
  const returned = reflected.dealt
  log.step(`${target.name}的${rule.name}！`, 'status', { hintSide: targetSide })
  if (heal > 0) {
    log.step(`${target.name} 恢复了 ${heal} 点体力！`, 'heal', { hintSide: targetSide, delta: heal })
  }
  log.step(`${source.name} 受到了反射的 ${returned} 点伤害！`, 'hit', { hintSide: sourceSide, delta: -returned })
  announceIncoming(source, sourceSide, hpBeforeReflect, reflected, log, rng)
  if (source.hp <= 0) faintMon(state, sourceSide, source, log)
}

function tryExtraMove(state: BattleState, side: SideId, usedIndex: number, rng: Rng, log: Log, actorSlot = 0) {
  const mon = actorAt(state, side, actorSlot)
  const foe = livingSlots(state[opposite(side)])[0]?.mon
  if (mon.fainted || !foe || foe.fainted) return
  const rule = extraMoveRule(mon)
  if (!rule) return
  const choices: number[] = []
  mon.moves.forEach((slot, index) => {
    if (index !== usedIndex && slot.pp > 0 && moveById(slot.id)) choices.push(index)
  })
  if (choices.length === 0) return
  const index = rng.pick(choices)
  const move = moveById(mon.moves[index]?.id ?? '')
  if (!move) return
  const preset = rng.next() < rule.selfTargetChance ? 'self' : 'foe'
  log.step(`${mon.name}的${rule.name}！又使出了${move.name}`, 'neutral')
  if (preset !== move.target) {
    log.step(
      preset === 'self' ? `${rule.name}使这招落到了自己身上！` : `${rule.name}使这招落到了对手身上！`,
      'neutral',
    )
  }
  runMove(state, side, index, rng, log, true, preset, actorSlot)
}

function runStatusMove(
  state: BattleState,
  mon: BattleMon,
  target: BattleMon,
  move: MoveData,
  side: SideId,
  targetSide: SideId,
  rng: Rng,
  log: Log,
): boolean {
  if (!accuracyHits(move, mon, target, rng)) {
    log.step(`${mon.name} 的攻击没有命中！`, 'miss', { hintSide: targetSide })
    return false
  }
  if (!move.typeless && effectivenessOf(move.type, target.types).num === 0) {
    log.step(`对 ${target.name} 没有效果……`, 'miss', { hintSide: targetSide })
    return false
  }
  const hasHeal = move.effects.some((effect) => effect.kind === 'heal')
  const hasOther = move.effects.some((effect) => effect.kind !== 'heal')
  const healTarget = move.target === 'self' || move.target === 'ally' ? target : mon
  if (hasHeal && !hasOther && healTarget.hp >= healTarget.maxHp) {
    log.step('但是失败了！', 'neutral')
    return false
  }
  for (const effect of move.effects) {
    if (effect.kind === 'heal') {
      const healSide = move.target === 'self' || move.target === 'ally' ? targetSide : side
      applyHeal(healTarget, effect.fraction, healSide, log)
    } else if (effect.kind === 'clearStages') {
      const subjects =
        effect.scope === 'both' ? [...fieldMons(state.player), ...fieldMons(state.foe)] : [target]
      for (const subject of subjects) resetVolatileStages(subject, log)
    } else if (effect.kind === 'cureStatus') {
      cureStatusAndConfusion(target, log)
    } else {
      applyEffect(state, effect, mon, target, move, side, targetSide, rng, log, true)
    }
  }
  return true
}

function applyHeal(mon: BattleMon, fraction: number, side: SideId, log: Log) {
  if (mon.hp >= mon.maxHp) {
    log.step('但是失败了！', 'neutral')
    return
  }
  const actual = Math.min(mon.maxHp - mon.hp, Math.max(1, scaleFloor(mon.maxHp, fraction)))
  mon.hp += actual
  log.step(`${mon.name} 回复了体力！`, 'heal', { hintSide: side, delta: actual })
}

function applyEffect(
  state: BattleState,
  effect: MoveEffect,
  actor: BattleMon,
  target: BattleMon,
  move: MoveData,
  actorSide: SideId,
  targetSide: SideId,
  rng: Rng,
  log: Log,
  announceStatusFail: boolean,
) {
  if (effect.kind === 'stat') {
    if (!rollChance(effect.chance, rng)) return
    const toAim = followsAim(move, effect.target)
    const who = toAim ? target : actor
    const whoSide = toAim ? targetSide : actorSide
    if (who.fainted) return
    const extra = effect.stages < 0 && whoSide !== actorSide ? deeperDrop(actor) : 0
    const locking = effect.stages < 0 && whoSide !== actorSide ? persistDebuffSource(actor) : null
    if (effect.stages < 0 && whoSide === 'player' && actorSide === 'foe') {
      const ward = collectRelicMods(state.relics ?? []).statDropWard
      if (ward > 0 && rng.int(1, 100) <= ward) {
        log.step(`${who.name} 被稳扎带稳住了，能力没有下降！`, 'status', { hintSide: whoSide })
        return
      }
    }
    shiftStage(who, effect.stat, effect.stages - extra, whoSide, log, locking)
    return
  }
  if (effect.kind === 'status') {
    if (!rollChance(effect.chance, rng)) return
    if (target.fainted) return
    if (target.status) {
      if (announceStatusFail) log.step('但是失败了！', 'neutral')
      return
    }
    if (gearBlocksStatus(target, targetSide, effect.status)) {
      log.step(`${target.name} 的净身符挡住了异常！`, 'status', { hintSide: targetSide })
      return
    }
    const immune = statusImmunity(target, effect.status)
    if (immune) {
      log.step(`${target.name} 因为${immune.name}，没有中招！`, 'status', { hintSide: targetSide })
      return
    }
    if (wardPlayerStatus(state, targetSide, rng)) {
      log.step(`${target.name} 被净心挡住了异常！`, 'status', { hintSide: targetSide })
      return
    }
    target.status = effect.status
    if (effect.status === 'sleep') target.statusCounter = rng.int(2, 4)
    else if (effect.status === 'toxic') target.statusCounter = 1
    else target.statusCounter = 0
    if (targetSide !== actorSide) rememberPersistentStatus(actor, target)
    log.step(inflictedText(target.name, effect.status), 'status', { hintSide: targetSide })
    purifyIfNeeded(state, target, targetSide, log)
    return
  }
  if (effect.kind === 'confuse') {
    if (!rollChance(effect.chance, rng)) return
    if (target.fainted) return
    if (target.confusion > 0) {
      if (announceStatusFail) log.step(`${target.name} 已经混乱了！`, 'neutral')
      return
    }
    target.confusion = rng.int(2, 5)
    if (targetSide !== actorSide) rememberPersistentConfusion(actor, target)
    log.step(`${target.name} 混乱了！`, 'status', { hintSide: targetSide })
    return
  }
  if (effect.kind === 'flinch') {
    if (!rollChance(effect.chance, rng)) return
    if (target.fainted || target.movedThisTurn) return
    if (targetSide === 'player' && collectRelicMods(state.relics ?? []).flinchWard) return
    target.flinch = true
  }
}

function shiftStage(
  mon: BattleMon,
  stat: StageStat,
  delta: number,
  side: SideId,
  log: Log,
  lockSource: { abilityName: string; sourceName: string } | null,
) {
  const before = stageOf(mon, stat)
  const after = Math.max(-6, Math.min(6, before + delta))
  const applied = after - before
  if (applied === 0) {
    log.step(stageCapText(mon.name, stat, delta), 'status', { hintSide: side })
    return
  }
  if (lockSource && delta < 0) {
    const lock = ensureLock(mon, lockSource)
    lock.stages[stat] = Math.max(-6, Math.min(0, lock.stages[stat] + applied))
  } else {
    mon.stages[stat] = Math.max(-6, Math.min(6, mon.stages[stat] + applied))
  }
  log.step(stageChangeText(mon.name, stat, applied), 'status', { hintSide: side })
}

function ensureLock(mon: BattleMon, source: { abilityName: string; sourceName: string }) {
  if (!mon.debuffLock) {
    mon.debuffLock = {
      abilityName: source.abilityName,
      sourceName: source.sourceName,
      stages: zeroStages(),
      status: false,
      confusion: false,
    }
  }
  return mon.debuffLock
}

function rememberPersistentStatus(actor: BattleMon, target: BattleMon) {
  const source = persistDebuffSource(actor)
  if (!source) return
  ensureLock(target, source).status = true
}

function rememberPersistentConfusion(actor: BattleMon, target: BattleMon) {
  const source = persistDebuffSource(actor)
  if (!source) return
  ensureLock(target, source).confusion = true
}

function healAfterStatusMove(state: BattleState, mon: BattleMon, move: MoveData, side: SideId, log: Log) {
  if (side !== 'player' || move.category !== 'status' || mon.fainted || mon.hp <= 0 || mon.hp >= mon.maxHp) return
  const fraction = collectRelicMods(state.relics ?? []).statusMoveHeal
  if (fraction <= 0) return
  const gained = Math.min(mon.maxHp - mon.hp, Math.max(1, Math.floor(mon.maxHp * fraction)))
  mon.hp += gained
  log.step(`${mon.name} 被共鸣石恢复了 ${gained} 点体力！`, 'heal', { hintSide: side, delta: gained })
}

function boostedPower(state: BattleState, mon: BattleMon, move: MoveData, side: SideId = 'player'): number {
  const base = side === 'player' ? relicPowerBonus(state.relics, move.power) : move.power
  if (mon.helpingHand && move.category !== 'status' && base > 0) return Math.max(1, pokeRoundDiv(base, 3, 2))
  return base
}

function blockedByGuard(state: BattleState, move: MoveData, actor: BattleMon, actorSide: SideId, aim: Aim): boolean {
  if (aim.mon === actor) return false
  if (aim.side === actorSide && move.target !== 'allOthers') return false
  if (aim.mon.protect && (move.category !== 'status' || move.target === 'foe' || isSpread(move))) return true
  if (isSpread(move) && move.category !== 'status' && state[aim.side].wideGuard) return true
  return false
}

function runUtilityMove(
  state: BattleState,
  mon: BattleMon,
  move: MoveData,
  side: SideId,
  actorSlot: number,
  rng: Rng,
  log: Log,
): boolean {
  const field = state.field ?? emptyField()
  state.field = field
  if (move.effects.some((effect) => effect.kind === 'protect')) {
    const streak = mon.protectStreak ?? 0
    const ok = streak <= 0 || rng.chance(1, 2 ** streak)
    if (!ok) {
      mon.protectStreak = 0
      log.step('但是失败了！', 'neutral')
      return true
    }
    mon.protect = true
    mon.protectStreak = streak + 1
    log.step(`${mon.name} 摆出了守住的架势！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'wideGuard')) {
    state[side].wideGuard = true
    log.step(`${side === 'player' ? '我方' : '对手'}张开了广域防守！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'helpingHand')) {
    const ally = livingSlots(state[side]).find((entry) => entry.slot !== actorSlot)
    if (!ally) {
      log.step('没有可以指定的队友！', 'neutral')
      return true
    }
    ally.mon.helpingHand = true
    log.step(`${mon.name} 帮助了 ${ally.mon.name}！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'followMe')) {
    mon.followMe = true
    log.step(`${mon.name} 吸引了对手的注意！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'tailwind')) {
    if (side === 'player') field.tailwindPlayer = 4
    else field.tailwindFoe = 4
    log.step(`${side === 'player' ? '我方' : '对手'}刮起了顺风！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'trickRoom')) {
    if (field.trickRoom > 0) {
      field.trickRoom = 0
      log.step('戏法空间解除了！', 'status')
    } else {
      field.trickRoom = 5
      log.step('戏法空间扭曲了！速度慢的灵兽会先行动。', 'status')
    }
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'reflect')) {
    if (side === 'player') field.reflectPlayer = 5
    else field.reflectFoe = 5
    log.step(`${side === 'player' ? '我方' : '对手'}竖起了反射壁！`, 'status', { hintSide: side })
    return true
  }
  if (move.effects.some((effect) => effect.kind === 'lightScreen')) {
    if (side === 'player') field.lightScreenPlayer = 5
    else field.lightScreenFoe = 5
    log.step(`${side === 'player' ? '我方' : '对手'}展开了光墙！`, 'status', { hintSide: side })
    return true
  }
  return false
}

function accuracyHits(move: MoveData, actor: BattleMon, target: BattleMon, rng: Rng): boolean {
  if (move.accuracy === null) return true
  const threshold = hitThreshold(move.accuracy, stageOf(actor, 'acc'), stageOf(target, 'eva'))
  if (threshold >= 100) return true
  if (threshold <= 0) return false
  return rng.int(1, 100) <= threshold
}

function rollCrit(move: MoveData, rng: Rng, bonus = 0): boolean {
  const den = critDenominator((move.critStage ?? 0) + bonus)
  if (den <= 1) return true
  return rng.chance(1, den)
}

function rollChance(chance: number, rng: Rng): boolean {
  if (chance >= 100) return true
  if (chance <= 0) return false
  return rng.int(1, 100) <= chance
}
