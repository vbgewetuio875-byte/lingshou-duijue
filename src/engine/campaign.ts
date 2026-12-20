import { divineEvents, divineSpecies, encounterPool, events, runRules, type EventData } from '../../data/campaign.ts'
import type { OwnedPet } from './collection.ts'
import { rollTalent, talentById, zeroBonus } from './collection.ts'
import { abilityStage } from '../../data/abilityAwaken.ts'
import { talentRules } from '../../data/collection.ts'
import { itemById } from '../../data/items.ts'
import { speciesById } from '../../data/pets.ts'
import { moveById } from '../../data/moves.ts'
import { openFromSides } from './battle.ts'
import { applyMoveChoice, expFromFoe, grantExp, maxHpOf, statsFor } from './exp.ts'
import { relicById, relicWeights } from '../../data/relics.ts'
import { equipmentById } from '../../data/equipment.ts'
import { applyFieldItem, boostMap, pickRecruitSpecies, shopItems } from './items.ts'
import { collectRelicMods, rollRelicChoices } from './relics.ts'
import { exclusiveMoveId, latestMoveIds, startingMoveIds } from './learn.ts'
import { zeroStages, type BattleMon, type BattleState, type Side, type TurnResult } from './model.ts'
import { rngFromState, type Rng } from './rng.ts'
import type { LearnPrompt, RewardOffer, RouteNode, RunMon, RunState, ShopEntry } from './runmodel.ts'

const titles: Record<RouteNode['kind'], string> = {
  battle: '野路',
  elite: '强敌',
  boss: '关主',
  shop: '摊位',
  rest: '泉眼',
  event: '奇遇',
}

export function createStarter(
  speciesId: string,
  serial: number,
  bonus = zeroBonus(),
  talent = talentRules.starter,
  awakened = false,
  stage = 1,
  equipmentId = '',
): RunMon {
  const species = speciesById(speciesId)
  if (!species) throw new Error(`未知灵兽：${speciesId}`)
  const stats = statsFor(speciesId, 1, bonus, talent)
  const ids = startingMoveIds(speciesId)
  if (awakened) {
    const exclusive = exclusiveMoveId(speciesId)
    if (exclusive && !ids.includes(exclusive)) {
      if (ids.length < 4) ids.push(exclusive)
      else ids[ids.length - 1] = exclusive
    }
  }
  const awakenedStage = abilityStage(stage)
  return {
    uid: `${speciesId}-${serial}`,
    speciesId,
    bonus,
    talent,
    ...(awakenedStage === 1 ? {} : { abilityStage: awakenedStage }),
    ...(equipmentId ? { equipmentId } : {}),
    level: 1,
    exp: 1,
    hp: stats.hp,
    status: null,
    statusCounter: 0,
    moves: ids.map((id) => {
      const move = moveById(id)
      const pp = move?.pp ?? 1
      return { id, pp, maxPp: pp }
    }),
  }
}

export function startRun(
  name: string,
  speciesId: string | readonly string[],
  seed: number,
  owned?: readonly OwnedPet[],
  slots = 1,
  loadout: Readonly<Record<string, string>> = {},
): RunState {
  const ids = (typeof speciesId === 'string' ? [speciesId] : [...speciesId]).filter((id) => id.length > 0)
  if (ids.length === 0) throw new Error('先选至少一只灵兽')
  if (new Set(ids).size !== ids.length) throw new Error('不能重复携带')
  if (ids.length > Math.max(1, slots)) throw new Error('出战位不够')
  if (owned && ids.some((id) => !owned.some((pet) => pet.speciesId === id))) {
    throw new Error('还没有这只灵兽')
  }
  const safe = seed >>> 0 || 1
  const speciesBonus = Object.fromEntries((owned ?? []).map((pet) => [pet.speciesId, { ...pet.bonus }]))
  const run: RunState = {
    name: name.trim() || '未命名旅程',
    seed: safe,
    cursor: safe,
    serial: ids.length,
    status: 'active',
    stage: 1,
    cleared: 0,
    money: runRules.startMoney,
    bag: [{ id: 'potion', count: 1 }],
    relics: [],
    relicOffer: [],
    pendingRelic: null,
    relicThen: 'reward',
    party: ids.map((id, index) => {
      const ownedPet = owned?.find((pet) => pet.speciesId === id)
      return createStarter(
        id,
        index + 1,
        speciesBonus[id] ?? zeroBonus(),
        ownedPet?.talent ?? talentRules.starter,
        ownedPet?.awakened === true,
        ownedPet?.abilityStage ?? 1,
        loadout[id] ?? '',
      )
    }),
    speciesBonus,
    phase: 'route',
    resume: 'route',
    choices: [],
    node: null,
    offers: [],
    learns: [],
    shop: [],
    eventId: null,
    notices: ['开局带着一瓶伤药，口袋里有一点零钱。'],
    summary: '',
    seenRelics: [],
    divineTrail: 'none',
  }
  return generateChoices(run)
}

export function averageLevel(party: readonly RunMon[]): number {
  if (party.length === 0) return 1
  const total = party.reduce((sum, mon) => sum + mon.level, 0)
  return Math.max(1, Math.round(total / party.length))
}

export function foeLevelFor(stage: number, kind: RouteNode['kind']): number {
  const normal = stage + runRules.levelPlus
  if (kind === 'elite') return normal + runRules.eliteBonus
  if (kind === 'boss') return normal + runRules.bossBonus
  return normal
}

export function teamSizeFor(stage: number, kind: RouteNode['kind']): number {
  if (kind === 'boss') return Math.min(3, 1 + Math.floor(stage / runRules.bossEvery))
  if (kind === 'elite') {
    if (stage >= runRules.eliteTripleFrom) return 3
    if (stage >= runRules.elitePairFrom) return 2
    return 1
  }
  return stage >= runRules.pairFrom ? 2 : 1
}

function openRng(run: RunState): { rng: Rng; cursor: () => number } {
  const box = { seed: run.cursor >>> 0 || 1 }
  return { rng: rngFromState(box), cursor: () => box.seed }
}

function pickIds(rng: Rng, count: number): string[] {
  const pool = [...encounterPool]
  const ids: string[] = []
  for (let i = 0; i < count; i += 1) {
    if (pool.length === 0) pool.push(...encounterPool)
    const index = rng.int(0, pool.length - 1)
    const id = pool.splice(index, 1)[0]
    if (id) ids.push(id)
  }
  return ids
}

export function livingRunCount(party: readonly RunMon[]): number {
  return party.filter((mon) => mon.hp > 0).length
}

export function rollBattleFormat(rng: Rng, livingAllies: number, divine = false): 'singles' | 'doubles' {
  if (divine) return 'singles'
  const chance = livingAllies >= 2 ? runRules.doublesChance : runRules.doublesChanceSolo
  return rng.next() < chance ? 'doubles' : 'singles'
}

function makeNode(stage: number, kind: RouteNode['kind'], rng: Rng, index: number, livingAllies = 1): RouteNode {
  const foeLevel = foeLevelFor(stage, kind)
  const battle = kind === 'battle' || kind === 'elite' || kind === 'boss'
  const format = battle ? rollBattleFormat(rng, livingAllies, false) : undefined
  let count = battle ? teamSizeFor(stage, kind) : 0
  if (format === 'doubles') count = Math.max(2, count)
  const foeIds = battle ? pickIds(rng, count) : []
  const names = foeIds.map((id) => speciesById(id)?.name ?? id).join('、')
  let detail = '不知道会碰上什么'
  if (kind === 'shop') detail = '花钱补给。卖完的不会补货。'
  else if (kind === 'rest') detail = '回复全部体力，治好异常，倒下的也会起来。'
  else detail = `Lv.${foeLevel} · ${names}`
  return { id: `s${stage}-${index}-${kind}`, kind, title: titles[kind], detail, foeIds, foeLevel, ...(format ? { format } : {}) }
}

export function generateChoices(run: RunState): RunState {
  const { rng, cursor } = openRng(run)
  const stage = run.stage
  if (stage % runRules.bossEvery === 0) {
    return { ...run, cursor: cursor(), choices: [makeNode(stage, 'boss', rng, 0, livingRunCount(run.party))], phase: 'route' }
  }
  const kinds: RouteNode['kind'][] = ['battle']
  const extras: RouteNode['kind'][] = ['elite', 'shop', 'rest', 'event']
  const extraCount = rng.int(1, 2)
  const bag = [...extras]
  for (let i = 0; i < extraCount && bag.length > 0; i += 1) {
    const kind = bag.splice(rng.int(0, bag.length - 1), 1)[0]
    if (kind) kinds.push(kind)
  }
  const livingAllies = livingRunCount(run.party)
  const choices = kinds.map((kind, index) => makeNode(stage, kind, rng, index, livingAllies))
  return {
    ...run,
    cursor: cursor(),
    choices: withDivineTrail(run, rng, choices),
    phase: 'route',
  }
}

/** 第 4 关起，每条路线约 12% 变成神品气息。一趟只出现一次，关主关不插队。 */
function withDivineTrail(run: RunState, rng: Rng, choices: RouteNode[]): RouteNode[] {
  if (run.stage < 4 || run.stage % runRules.bossEvery === 0) return choices
  if ((run.divineTrail ?? 'none') !== 'none') return choices
  let placed = false
  return choices.map((choice, index) => {
    if (placed || rng.int(1, 100) > 12) return choice
    placed = true
    return {
      id: `s${run.stage}-${index}-divine`,
      kind: 'event',
      title: '神秘的气息',
      detail: '风里有很老的味道。可以跟着走，也可以绕开。',
      foeIds: [],
      foeLevel: run.stage + 4,
      eventId: 'divine-scent',
    }
  })
}

export function repairRun(run: RunState): RunState {
  if (run.status === 'ended') return { ...run, phase: 'ended' }
  if (run.phase === 'relic' && run.relicOffer.length === 0 && !run.pendingRelic) return generateChoices(run)
  if (run.phase === 'route' && run.choices.length === 0) return generateChoices(run)
  if ((run.phase === 'battle' || run.phase === 'shop' || run.phase === 'rest' || run.phase === 'event') && !run.node) {
    return generateChoices({ ...run, phase: 'route' })
  }
  return run
}

export function chooseNode(run: RunState, nodeId: string): RunState {
  if (run.phase !== 'route' || run.status !== 'active') return run
  const node = run.choices.find((choice) => choice.id === nodeId)
  if (!node) return run
  if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') {
    return { ...run, node, phase: 'battle', notices: [] }
  }
  if (node.kind === 'shop') {
    const rolled = openRng(run)
    return { ...run, node, notices: [], cursor: rolled.cursor(), shop: rollShop(rolled.rng, run.relics), phase: 'shop' }
  }
  if (node.kind === 'rest') return { ...run, node, phase: 'rest', notices: [] }
  if (node.eventId) return { ...run, node, notices: [], eventId: node.eventId, phase: 'event' }
  const rolled = openRng(run)
  return { ...run, node, notices: [], cursor: rolled.cursor(), eventId: rolled.rng.pick(events).id, phase: 'event' }
}

function rollShop(rng: Rng, relics: readonly string[]): ShopEntry[] {
  const pool = shopItems().filter((item) => item.use !== 'held' || !relics.includes(item.id))
  const stock: ShopEntry[] = []
  const bag = [...pool]
  while (stock.length < runRules.shopSize && bag.length > 0) {
    const item = bag.splice(rng.int(0, bag.length - 1), 1)[0]
    if (!item) break
    stock.push({ itemId: item.id, price: item.price })
  }
  return stock
}

export function createRunBattle(run: RunState): TurnResult {
  const node = run.node
  if (!node) throw new Error('这一关没有对手')
  const boosts = boostMap(run.relics)
  const format = node.divine ? 'singles' : node.format === 'doubles' ? 'doubles' : 'singles'
  const player: Side = {
    party: run.party.map((mon) => toBattleMon(mon, boosts)),
    active: Math.max(0, run.party.findIndex((mon) => mon.hp > 0)),
  }
  const foe: Side = {
    party: node.foeIds.map((id) => foeMon(id, node.foeLevel, node.divine ? 1.2 : 1)),
    active: 0,
  }
  return openFromSides(player, foe, (run.cursor ^ run.stage ^ run.seed) >>> 0 || 1, run.relics, format)
}

function toBattleMon(mon: RunMon, boosts: ReturnType<typeof boostMap>): BattleMon {
  const species = speciesById(mon.speciesId)
  const stats = statsFor(mon.speciesId, mon.level, mon.bonus, mon.talent)
  const hp = mon.hp <= 0 ? 0 : Math.min(stats.hp, mon.hp)
  return {
    uid: mon.uid,
    speciesId: mon.speciesId,
    name: species?.name ?? mon.speciesId,
    types: [...(species?.types ?? ['plain'])],
    level: mon.level,
    stats,
    maxHp: stats.hp,
    hp,
    moves: mon.moves.map((slot) => ({ ...slot })),
    status: hp <= 0 ? null : mon.status,
    statusCounter: hp <= 0 ? 0 : mon.statusCounter,
    confusion: 0,
    flinch: false,
    movedThisTurn: false,
    stages: zeroStages(),
    fainted: hp <= 0,
    abilityId: species?.ability ?? null,
    ...(mon.equipmentId ? { equipmentId: mon.equipmentId } : {}),
    ...(abilityStage(mon.abilityStage) === 1 ? {} : { abilityStage: abilityStage(mon.abilityStage) === 2 ? 2 : 3 }),
    debuffLock: null,
    appeared: false,
    typeBoosts: boosts,
  }
}

function foeMon(speciesId: string, level: number, hpRate = 1): BattleMon {
  const species = speciesById(speciesId)
  if (!species) throw new Error(`未知灵兽：${speciesId}`)
  const stats = statsFor(speciesId, level)
  const maxHp = Math.max(1, Math.floor(stats.hp * hpRate))
  const moves = latestMoveIds(speciesId, level).map((id) => {
    const move = moveById(id)
    const pp = move?.pp ?? 1
    return { id, pp, maxPp: pp }
  })
  return {
    speciesId,
    name: species.name,
    types: [...species.types],
    level,
    stats: { ...stats, hp: maxHp },
    maxHp,
    hp: maxHp,
    moves,
    status: null,
    statusCounter: 0,
    confusion: 0,
    flinch: false,
    movedThisTurn: false,
    stages: zeroStages(),
    fainted: false,
    abilityId: species.ability ?? null,
    debuffLock: null,
  }
}

/** 闯关中认输。按已经通关的关数结算，和对局打输同一套点数。 */
export function surrenderRun(run: RunState): RunState {
  if (run.status === 'ended') return run
  return {
    ...run,
    status: 'ended',
    phase: 'ended',
    summary: `${run.name} 在第 ${run.stage} 关认输了，通关 ${run.cleared} 关。`,
    notices: ['你认输了。'],
  }
}

export function settleBattle(run: RunState, battle: BattleState): RunState {
  if (run.phase !== 'battle') return run
  const revive = battle.winner === 'player' ? collectRelicMods(run.relics).reviveFainted : 0
  const party = run.party.map((mon) => {
    const fought = battle.player.party.find((entry) => entry.uid === mon.uid)
    if (!fought) return mon
    const fallen = fought.fainted || fought.hp <= 0
    const revived = fallen && revive > 0 ? Math.max(1, Math.floor(fought.maxHp * revive)) : 0
    return {
      ...mon,
      hp: fallen ? revived : fought.hp,
      status: fallen ? null : fought.status,
      statusCounter: fallen ? 0 : fought.statusCounter,
      moves: fought.moves.map((slot) => ({ ...slot })),
    }
  })
  if (battle.winner !== 'player') {
    return {
      ...run,
      party,
      status: 'ended',
      phase: 'ended',
      summary: `${run.name} 在第 ${run.stage} 关倒下了，通关 ${run.cleared} 关。`,
      notices: ['你的灵兽全部倒下了。'],
    }
  }
  const mods = collectRelicMods(run.relics)
  const notices: string[] = []
  let expGain = 0
  for (const foe of battle.foe.party) {
    if (!foe.fainted) continue
    expGain += expFromFoe(foe.speciesId, foe.level)
  }
  if (mods.expPercent) expGain = Math.floor((expGain * (100 + mods.expPercent)) / 100)
  const learns: LearnPrompt[] = []
  const grown = party.map((mon) => {
    const fought = battle.player.party.find((entry) => entry.uid === mon.uid)
    const name = fought?.name ?? speciesById(mon.speciesId)?.name ?? '灵兽'
    const result = grantExp(mon, expGain, name)
    notices.push(...result.notices)
    for (const moveId of result.pending) learns.push({ uid: mon.uid, moveId })
    let next = result.mon
    const maxHp = maxHpOf(next)
    let heal = mods.healAfter
    if (mods.healAfterFraction > 0) heal += Math.max(1, Math.floor(maxHp * mods.healAfterFraction))
    if (heal > 0 && next.hp > 0) {
      const hp = Math.min(maxHp, next.hp + heal)
      if (hp !== next.hp) {
        notices.push(`${name} 因遗物恢复了 ${hp - next.hp} 点体力。`)
        next = { ...next, hp }
      }
    }
    if (mods.ppAfter > 0 && next.hp > 0) {
      next = {
        ...next,
        moves: next.moves.map((slot) => ({ ...slot, pp: Math.min(slot.maxPp, slot.pp + mods.ppAfter) })),
      }
    }
    const gear = equipmentById(next.equipmentId)
    if (gear?.effect.kind === 'healAfterFraction' && next.hp > 0) {
      const gain = Math.max(1, Math.floor(maxHp * gear.effect.fraction))
      const hp = Math.min(maxHp, next.hp + gain)
      if (hp !== next.hp) {
        notices.push(`${name} 的${gear.name}恢复了 ${hp - next.hp} 点体力。`)
        next = { ...next, hp }
      }
    }
    if (gear?.effect.kind === 'ppAfter') {
      const amount = gear.effect.amount
      next = {
        ...next,
        moves: next.moves.map((slot) => ({ ...slot, pp: Math.min(slot.maxPp, slot.pp + amount) })),
      }
      notices.push(`${name} 的${gear.name}回复了技能 PP。`)
    }
    return next
  })
  let money = run.money
  if (mods.winMoney > 0) {
    money += mods.winMoney
    notices.push(`赏钱带来了 ${mods.winMoney} 钱。`)
  }
  const base: RunState = { ...run, party: grown, notices, learns, resume: 'reward', money }
  const offered = rollOffers(base)
  const nodeKind = run.node?.kind
  const battleKind = nodeKind === 'boss' || nodeKind === 'elite' ? nodeKind : null
  let withRelic = offered
  let relicOffer: string[] = []
  if (battleKind) {
    const rolled = openRng(withRelic)
    relicOffer = rollRelicChoices(rolled.rng, relicWeights[battleKind], withRelic.relics)
    withRelic = {
      ...withRelic,
      cursor: rolled.cursor(),
      relicOffer,
      pendingRelic: null,
      relicThen: 'reward',
      seenRelics: seeRelics(withRelic, relicOffer),
    }
  }
  if (learns.length > 0) return { ...withRelic, phase: 'learn', resume: relicOffer.length > 0 ? 'relic' : 'reward' }
  if (relicOffer.length > 0) return { ...withRelic, phase: 'relic' }
  return { ...withRelic, phase: 'reward' }
}

export function rollOffers(run: RunState): RunState {
  const node = run.node
  const kind = node?.kind === 'elite' || node?.kind === 'boss' ? node.kind : 'battle'
  const { rng, cursor } = openRng(run)
  const offers: RewardOffer[] = []
  {
    const mult = kind === 'boss' ? runRules.moneyBoss : kind === 'elite' ? runRules.moneyElite : 1
    let money = (runRules.moneyBase + run.stage * runRules.moneyPerStage) * mult
    const moneyPercent = collectRelicMods(run.relics).moneyPercent
    if (moneyPercent) money = Math.floor((money * (100 + moneyPercent)) / 100)
    offers.push({ kind: 'money', amount: money })
    const goods = shopItems().filter((item) => item.use !== 'held')
    offers.push({ kind: 'item', itemId: rng.pick(goods).id, count: 1 })
    const chance = runRules.recruitChance[kind]
    if (node?.divine && node.foeIds[0]) {
      offers.push({ kind: 'recruit', speciesId: node.foeIds[0], level: node.foeLevel, talent: 'superb' })
    } else if (rng.next() < chance) {
      const fromFoe = node && node.foeIds.length > 0 && rng.next() < 0.5
      const speciesId = fromFoe ? rng.pick(node.foeIds) : rng.pick(encounterPool)
      offers.push({ kind: 'recruit', speciesId, level: averageLevel(run.party) })
    } else {
      const relics = shopItems().filter((item) => item.use === 'held' && !run.relics.includes(item.id))
      if (relics.length > 0 && rng.next() < 0.5) offers.push({ kind: 'item', itemId: rng.pick(relics).id, count: 1 })
      else offers.push({ kind: 'item', itemId: rng.pick(goods).id, count: 1 })
    }
  }
  return { ...run, cursor: cursor(), offers }
}

export function resolveLearn(run: RunState, replaceIndex: number | null): RunState {
  const prompt = run.learns[0]
  if (!prompt || run.phase !== 'learn') return run
  const party = run.party.map((mon) => (mon.uid === prompt.uid ? applyMoveChoice(mon, prompt.moveId, replaceIndex) : mon))
  const move = moveById(prompt.moveId)
  const pet = party.find((mon) => mon.uid === prompt.uid)
  const petName = speciesById(pet?.speciesId ?? '')?.name ?? '灵兽'
  const notice =
    replaceIndex === null
      ? `${petName} 没有学会 ${move?.name ?? '新技能'}。`
      : `${petName} 学会了 ${move?.name ?? '新技能'}。`
  const learns = run.learns.slice(1)
  const notices = [...run.notices, notice]
  if (learns.length > 0) return { ...run, party, learns, notices }
  return { ...run, party, learns, notices, phase: run.resume }
}

export function takeRelic(run: RunState, relicId: string): RunState {
  if (run.phase !== 'relic' || run.pendingRelic) return run
  if (!run.relicOffer.includes(relicId) || run.relics.includes(relicId)) return run
  const relic = relicById(relicId)
  if (!relic) return run
  if (run.relics.length >= runRules.relicMax) {
    return { ...run, pendingRelic: relicId, notices: [...run.notices, `${relic.name} 要换下一件才能带上。`] }
  }
  return finishRelic({ ...run, relics: [...run.relics, relicId] }, `获得了遗物 ${relic.name}。`)
}

export function declineRelic(run: RunState): RunState {
  if (run.phase !== 'relic') return run
  if (run.pendingRelic) {
    const relic = relicById(run.pendingRelic)
    return finishRelic({ ...run, pendingRelic: null }, `放下了 ${relic?.name ?? '新遗物'}。`)
  }
  return finishRelic(run, '没有带走遗物。')
}

export function replaceRelic(run: RunState, discardId: string): RunState {
  if (run.phase !== 'relic' || !run.pendingRelic) return run
  if (!run.relics.includes(discardId)) return run
  const incoming = relicById(run.pendingRelic)
  const outgoing = relicById(discardId) ?? itemById(discardId)
  const relics = run.relics.map((id) => (id === discardId ? run.pendingRelic! : id))
  return finishRelic(
    { ...run, relics, pendingRelic: null },
    `卸下了 ${outgoing?.name ?? discardId}，换上了 ${incoming?.name ?? '新遗物'}。`,
  )
}

function seeRelics(run: RunState, ids: readonly string[]): string[] {
  return [...new Set([...(run.seenRelics ?? []), ...ids, ...run.relics])]
}

function finishRelic(run: RunState, notice: string): RunState {
  const next = { ...run, relicOffer: [], pendingRelic: null, notices: [...run.notices, notice] }
  if (next.relicThen === 'advance') return advance(next)
  return { ...next, phase: 'reward' }
}

export function chooseReward(
  run: RunState,
  index: number,
  replaceUid: string | null = null,
): { run: RunState; needsReplace: boolean } {
  if (run.phase !== 'reward') return { run, needsReplace: false }
  const offer = run.offers[index]
  if (!offer) return { run, needsReplace: false }
  if (offer.kind === 'recruit' && run.party.length >= runRules.partyMax && !replaceUid) {
    return { run, needsReplace: true }
  }
  const applied = applyOffer(run, offer, replaceUid)
  return { run: advance(applied.run), needsReplace: false }
}

function applyOffer(run: RunState, offer: RewardOffer, replaceUid: string | null): { run: RunState } {
  if (offer.kind === 'money') {
    return { run: { ...run, money: run.money + offer.amount, notices: [...run.notices, `得到了 ${offer.amount} 钱。`] } }
  }
  if (offer.kind === 'item') return { run: giveItem(run, offer.itemId, offer.count) }
  return { run: givePet(run, offer.speciesId, offer.level, replaceUid, offer.talent).run }
}

export function giveItem(run: RunState, itemId: string, count: number): RunState {
  const item = itemById(itemId)
  if (!item) return run
  if (item.use === 'held') {
    if (run.relics.includes(item.id)) {
      const pay = Math.floor(item.price / 2)
      return { ...run, money: run.money + pay, notices: [...run.notices, `${item.name} 已经有了，换成 ${pay} 钱。`] }
    }
    if (run.relics.length >= runRules.relicMax) {
      const pay = Math.floor(item.price / 2)
      return { ...run, money: run.money + pay, notices: [...run.notices, `遗物带满了，${item.name} 换成 ${pay} 钱。`] }
    }
    return { ...run, relics: [...run.relics, item.id], notices: [...run.notices, `装备了遗物 ${item.name}。`] }
  }
  const bag = run.bag.map((stack) => ({ ...stack }))
  const found = bag.find((stack) => stack.id === itemId)
  if (found) found.count = Math.min(99, found.count + count)
  else bag.push({ id: itemId, count })
  return { ...run, bag, notices: [...run.notices, `得到了 ${item.name}。`] }
}

export function givePet(
  run: RunState,
  speciesId: string,
  level: number,
  replaceUid: string | null,
  fixedTalent?: string,
): { run: RunState; needsReplace: boolean } {
  if (!speciesById(speciesId)) return { run, needsReplace: false }
  const safeLevel = Math.max(1, Math.min(100, level + collectRelicMods(run.relics).recruitLevel))
  const picked = fixedTalent ? { run, talent: fixedTalent } : rollRecruit(run)
  if (run.party.length >= runRules.partyMax) {
    if (!replaceUid) return { run, needsReplace: true }
    if (replaceUid === 'skip') {
      return { run: { ...run, notices: [...run.notices, '没有把新灵兽带上。'] }, needsReplace: false }
    }
    const newbie = freshMon(picked.run, speciesId, safeLevel, picked.talent)
    const party = run.party.map((mon) => (mon.uid === replaceUid ? newbie : mon))
    if (!party.some((mon) => mon.uid === newbie.uid)) return { run, needsReplace: true }
    const name = speciesById(speciesId)?.name ?? speciesId
    return {
      run: { ...picked.run, serial: run.serial + 1, party, notices: [...run.notices, `${name}（${talentById(picked.talent).name}）替换进了队伍。`] },
      needsReplace: false,
    }
  }
  const newbie = freshMon(picked.run, speciesId, safeLevel, picked.talent)
  const name = speciesById(speciesId)?.name ?? speciesId
  return {
    run: { ...picked.run, serial: run.serial + 1, party: [...run.party, newbie], notices: [...run.notices, `${name}（${talentById(picked.talent).name}）加入了队伍。`] },
    needsReplace: false,
  }
}

function rollRecruit(run: RunState): { run: RunState; talent: string } {
  const rolled = openRng(run)
  const talent = rollTalent(rolled.rng)
  return { run: { ...run, cursor: rolled.cursor() }, talent }
}

function freshMon(run: RunState, speciesId: string, level: number, talent: string): RunMon {
  const serial = run.serial + 1
  const bonus = run.speciesBonus[speciesId] ?? zeroBonus()
  const hp = statsFor(speciesId, level, bonus, talent).hp
  return {
    uid: `${speciesId}-${serial}`,
    speciesId,
    bonus,
    talent,
    level,
    exp: level ** 3,
    hp,
    status: null,
    statusCounter: 0,
    moves: latestMoveIds(speciesId, level).map((id) => {
      const move = moveById(id)
      const pp = move?.pp ?? 1
      return { id, pp, maxPp: pp }
    }),
  }
}

export function finishNode(run: RunState): RunState {
  return advance(run)
}

function advance(run: RunState): RunState {
  return generateChoices({
    ...run,
    cleared: run.cleared + 1,
    stage: run.stage + 1,
    phase: 'route',
    node: null,
    offers: [],
    learns: [],
    shop: [],
    eventId: null,
  })
}

export function buyItem(run: RunState, itemId: string): RunState {
  if (run.phase !== 'shop') return run
  const entry = run.shop.find((stock) => stock.itemId === itemId)
  const item = itemById(itemId)
  if (!entry || !item || run.money < entry.price) return run
  if (item.use === 'held' && (run.relics.includes(item.id) || run.relics.length >= runRules.relicMax)) return run
  const paid = giveItem({ ...run, money: run.money - entry.price, notices: [] }, itemId, 1)
  return { ...paid, shop: run.shop.filter((stock) => stock.itemId !== itemId), notices: [`买下了 ${item.name}。`] }
}

export function leaveShop(run: RunState): RunState {
  if (run.phase !== 'shop') return run
  return advance({ ...run, notices: ['离开了摊位。'] })
}

export function takeRest(run: RunState): RunState {
  if (run.phase !== 'rest') return run
  const party = run.party.map((mon) => ({ ...mon, hp: maxHpOf(mon), status: null, statusCounter: 0 }))
  return advance({ ...run, party, notices: ['泉眼把体力和异常都治好了。'] })
}

export function eventById(id: string | null): EventData | undefined {
  return events.find((event) => event.id === id) ?? divineEvents.find((event) => event.id === id)
}

export function chooseEvent(
  run: RunState,
  optionIndex: number,
  replaceUid: string | null = null,
): { run: RunState; needsReplace: boolean; recruit?: { speciesId: string; level: number } } {
  if (run.phase !== 'event') return { run, needsReplace: false }
  const event = eventById(run.eventId)
  const option = event?.options[optionIndex]
  if (!option) return { run, needsReplace: false }
  const effect = option.effect
  if (effect.kind === 'relicOffer') {
    const rolled = openRng(run)
    const relicOffer = rollRelicChoices(rolled.rng, relicWeights.event, run.relics)
    if (relicOffer.length === 0) {
      return { run: advance({ ...run, cursor: rolled.cursor(), notices: [option.result, '匣子是空的。'] }), needsReplace: false }
    }
    return {
      run: {
        ...run,
        cursor: rolled.cursor(),
        notices: [option.result],
        relicOffer,
        pendingRelic: null,
        relicThen: 'advance',
        phase: 'relic',
        seenRelics: seeRelics(run, relicOffer),
      },
      needsReplace: false,
    }
  }
  if (effect.kind === 'divineAdvance') {
    const order = ['divine-scent', 'divine-gate', 'divine-realm']
    const index = order.indexOf(run.eventId ?? '')
    if (index < 0) return { run, needsReplace: false }
    const nextId = order[index + 1]
    if (nextId) return { run: { ...run, eventId: nextId, notices: [option.result] }, needsReplace: false }
    const rolled = openRng(run)
    const speciesId = rolled.rng.pick([...divineSpecies])
    const level = run.stage + 4
    const node: RouteNode = {
      id: `s${run.stage}-divine-boss`,
      kind: 'boss',
      title: '神之试炼',
      detail: `Lv.${level} · ${speciesById(speciesId)?.name ?? speciesId}`,
      foeIds: [speciesId],
      format: 'singles',
      foeLevel: level,
      divine: true,
    }
    return {
      run: {
        ...run,
        cursor: rolled.cursor(),
        node,
        eventId: null,
        phase: 'battle',
        divineTrail: 'done',
        notices: [option.result],
      },
      needsReplace: false,
    }
  }
  if (effect.kind === 'divineSkip') {
    return { run: advance({ ...run, divineTrail: 'skip', notices: [option.result] }), needsReplace: false }
  }
  if (effect.kind === 'recruit') {
    const rolled = openRng(run)
    const speciesId = pickRecruitSpecies(rolled.rng, run.party.map((mon) => mon.speciesId)) ?? rolled.rng.pick(encounterPool)
    const next = { ...run, cursor: rolled.cursor() }
    const level = averageLevel(next.party)
    if (next.party.length >= runRules.partyMax && !replaceUid) {
      return { run: next, needsReplace: true, recruit: { speciesId, level } }
    }
    const joined = givePet(next, speciesId, level, replaceUid === 'skip' ? 'skip' : replaceUid)
    return { run: advance({ ...joined.run, notices: [option.result, ...joined.run.notices] }), needsReplace: false }
  }
  let next = { ...run, notices: [option.result] }
  if (effect.kind === 'money') next = { ...next, money: next.money + effect.amount }
  if (effect.kind === 'item') next = giveItem(next, effect.itemId, effect.count)
  if (effect.kind === 'healFraction') {
    next = {
      ...next,
      party: next.party.map((mon) => {
        if (mon.hp <= 0) return mon
        const maxHp = maxHpOf(mon)
        const hp = Math.min(maxHp, mon.hp + Math.max(1, Math.floor(maxHp * effect.fraction)))
        return { ...mon, hp }
      }),
    }
  }
  if (effect.kind === 'damageFraction') {
    next = {
      ...next,
      party: next.party.map((mon) => {
        if (mon.hp <= 0) return mon
        const loss = Math.max(1, Math.floor(maxHpOf(mon) * effect.fraction))
        return { ...mon, hp: Math.max(1, mon.hp - loss) }
      }),
    }
  }
  return { run: advance(next), needsReplace: false }
}

export function applyBagItem(
  run: RunState,
  itemId: string,
  uid: string,
  replaceUid: string | null = null,
): { run: RunState; needsReplace: boolean; recruit?: { speciesId: string; level: number } } {
  if (run.phase === 'battle' || run.phase === 'ended' || run.phase === 'learn') return { run, needsReplace: false }
  const stack = run.bag.find((entry) => entry.id === itemId)
  const item = itemById(itemId)
  if (!stack || stack.count <= 0 || !item) return { run, needsReplace: false }
  if (item.effect.kind === 'recruit') {
    const rolled = openRng(run)
    const speciesId = pickRecruitSpecies(rolled.rng, run.party.map((mon) => mon.speciesId)) ?? ''
    const next = { ...run, cursor: rolled.cursor() }
    if (!speciesId) return { run: { ...run, notices: ['图鉴里的灵兽都在队伍里了。'] }, needsReplace: false }
    const level = averageLevel(next.party)
    if (next.party.length >= runRules.partyMax && !replaceUid) {
      return { run: next, needsReplace: true, recruit: { speciesId, level } }
    }
    const spent = consume(next, itemId)
    const joined = givePet(spent, speciesId, level, replaceUid)
    return { run: joined.run, needsReplace: false }
  }
  if (item.effect.kind === 'rareCandy') {
    const target = run.party.find((mon) => mon.uid === uid)
    if (!target || target.level >= 100) return { run, needsReplace: false }
    const spent = consume(run, itemId)
    const result = grantExp(target, levelGap(target), speciesById(target.speciesId)?.name ?? target.speciesId)
    const learns: LearnPrompt[] = result.pending.map((moveId) => ({ uid: target.uid, moveId }))
    const party = spent.party.map((mon) => (mon.uid === uid ? result.mon : mon))
    if (learns.length > 0) {
      return {
        run: { ...spent, party, learns, notices: result.notices, resume: run.phase === 'reward' ? 'reward' : run.phase === 'shop' || run.phase === 'rest' || run.phase === 'event' ? run.phase : 'route', phase: 'learn' },
        needsReplace: false,
      }
    }
    return { run: { ...spent, party, notices: result.notices }, needsReplace: false }
  }
  const index = run.party.findIndex((mon) => mon.uid === uid)
  const target = run.party[index]
  if (!target) return { run, needsReplace: false }
  const applied = applyFieldItem(target, item)
  if (!applied.outcome.ok) return { run: { ...run, notices: [applied.outcome.message] }, needsReplace: false }
  const party = run.party.map((mon) => (mon.uid === uid ? applied.mon : mon))
  return { run: { ...consume(run, itemId), party, notices: [applied.outcome.message] }, needsReplace: false }
}

function levelGap(mon: RunMon): number {
  const next = (mon.level + 1) ** 3
  return Math.max(1, next - mon.exp)
}

function consume(run: RunState, itemId: string): RunState {
  const bag = run.bag
    .map((stack) => (stack.id === itemId ? { ...stack, count: stack.count - 1 } : stack))
    .filter((stack) => stack.count > 0)
  return { ...run, bag }
}

export function spendBattleItem(run: RunState, itemId: string): RunState {
  return consume(run, itemId)
}
