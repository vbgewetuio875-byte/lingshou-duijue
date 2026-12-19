import { moveById, type MoveData } from '../../data/moves.ts'
import { applyAbilityStat } from './ability.ts'
import { stageOf } from './model.ts'
import { effectivenessOf } from './effectiveness.ts'
import { computeDamage, critDenominator } from './damage.ts'
import { activeMon, livingSlots, monAt, type BattleMon, type BattleState, type Action } from './model.ts'
import { benchIndices } from './targets.ts'
import type { Rng } from './rng.ts'

/**
 * 简单对手。
 * 给每个还有 PP 的招式打一个「期望伤害」分：
 * 随机数取 92（85–100 的中位附近），要害按概率摊进期望，命中率按百分比打折。
 * 能打死对方时额外加分。变化招式按睡眠、剧毒、强化、回复各自给一个固定分。
 * 75% 的时候在接近最高分的招式里按分数加权随机，25% 的时候在所有还能用的招式里均匀随机。
 * 不主动换场，只会在自己倒下后换上一只克制更好的。
 */
export function chooseAiActions(state: BattleState, rng: Rng): Action[] {
  const slots = livingSlots(state.foe)
  if (slots.length === 0) return [{ kind: 'move', index: 0, slot: 0 }]
  return slots.map((entry) => chooseAiAction(state, rng, entry.slot))
}

export function chooseAiAction(state: BattleState, rng: Rng, slot = 0): Action {
  const user = monAt(state.foe, slot) ?? activeMon(state.foe)
  const foes = livingSlots(state.player)
  const target = foes[0]?.mon ?? activeMon(state.player)
  const usable = user.moves
    .map((slot, index) => ({ slot, index, move: moveById(slot.id) }))
    .filter((entry): entry is { slot: typeof entry.slot; index: number; move: MoveData } => {
      return entry.slot.pp > 0 && entry.move !== undefined
    })

  if (usable.length === 0) return slot === 0 && (state.format ?? 'singles') !== 'doubles' ? { kind: 'move', index: -1 } : { kind: 'move', index: -1, slot }

  const scored = usable.map((entry) => ({
    index: entry.index,
    score: Math.max(...(foes.length > 0 ? foes.map((foe) => scoreMove(user, foe.mon, entry.move)) : [scoreMove(user, target, entry.move)])),
  }))
  const positive = scored.filter((entry) => entry.score > 0)
  const pool = positive.length > 0 ? positive : scored

  if (pool.length > 1 && rng.next() < 0.25) {
    return withTarget(state, user, rng.pick(pool).index, slot)
  }

  const best = Math.max(...pool.map((entry) => entry.score))
  const band = pool.filter((entry) => entry.score >= best * 0.7)
  const pickFrom = band.length > 0 ? band : pool
  const total = pickFrom.reduce((sum, entry) => sum + Math.max(entry.score, 0.01), 0)
  let roll = rng.next() * total
  for (const entry of pickFrom) {
    roll -= Math.max(entry.score, 0.01)
    if (roll <= 0) return withTarget(state, user, entry.index, slot)
  }
  return withTarget(state, user, pickFrom[pickFrom.length - 1]!.index, slot)
}

function withTarget(state: BattleState, user: BattleMon, index: number, slot: number): Action {
  const move = moveById(user.moves[index]?.id ?? '')
  const foes = livingSlots(state.player)
  if (!move || move.target !== 'foe' || foes.length <= 1) {
    return slot === 0 && (state.format ?? 'singles') !== 'doubles' ? { kind: 'move', index } : { kind: 'move', index, slot }
  }
  let best = foes[0]
  let bestScore = -1
  for (const foe of foes) {
    const score = scoreMove(user, foe.mon, move)
    if (score > bestScore) {
      bestScore = score
      best = foe
    }
  }
  return { kind: 'move', index, slot, target: { side: 'player', slot: best?.slot ?? 0 } }
}

export function chooseAiReplacement(state: BattleState, rng: Rng): number {
  const target = activeMon(state.player)
  const bench = benchIndices(state.foe)
  const pool = state.foe.party
    .map((mon, index) => ({ mon, index }))
    .filter((entry) => !entry.mon.fainted && bench.includes(entry.index))
  if (pool.length === 0) return state.foe.active
  const ranked = pool.map((entry) => ({
    index: entry.index,
    score: bestMoveScore(entry.mon, target),
  }))
  const best = Math.max(...ranked.map((entry) => entry.score))
  const band = ranked.filter((entry) => entry.score >= best - 0.001)
  return rng.pick(band).index
}

export function scoreMove(user: BattleMon, target: BattleMon, move: MoveData): number {
  if (move.target === 'self' || move.target === 'ally' || move.target === 'allySide' || move.target === 'field') {
    return scoreSelf(user, move)
  }

  const eff = move.typeless ? { num: 1, value: 1 } : effectivenessOf(move.type, target.types)
  if (eff.num === 0) return 0
  const accuracy = (move.accuracy ?? 100) / 100

  if (move.category === 'status') {
    let score = 0
    for (const effect of move.effects) {
      if (effect.kind === 'status') {
        if (target.status) return 0
        score +=
          effect.status === 'sleep'
            ? 96
            : effect.status === 'freeze'
              ? 90
              : effect.status === 'toxic'
                ? 80
                : effect.status === 'paralysis'
                  ? 74
                  : effect.status === 'burn'
                    ? 70
                    : 68
      } else if (effect.kind === 'confuse') {
        score += target.confusion > 0 ? 0 : 56
      } else if (effect.kind === 'stat' && effect.target === 'foe') {
        score += stageOf(target, effect.stat) > -6 ? 36 : 0
      }
    }
    return score * accuracy
  }

  const expected = expectedDamage(user, target, move) * accuracy
  if (expected <= 0) return 0
  let score = expected
  if (expected >= target.hp) score += target.hp + 80
  if (!target.status && move.effects.some((effect) => effect.kind === 'status')) score += 12
  for (const effect of move.effects) {
    if (effect.kind === 'stat' && effect.target === 'self' && effect.stages < 0) {
      score -= 12 * Math.abs(effect.stages)
    }
  }
  return score
}

function scoreSelf(user: BattleMon, move: MoveData): number {
  const heal = move.effects.find((effect) => effect.kind === 'heal')
  if (heal && heal.kind === 'heal') {
    const missing = 1 - user.hp / user.maxHp
    if (missing <= 0) return 0
    if (missing < 0.3) return 8
    return missing * 170
  }
  let score = 24
  for (const effect of move.effects) {
    if (effect.kind === 'stat' && effect.target === 'self') {
      const room = effect.stages > 0 ? 6 - stageOf(user, effect.stat) : stageOf(user, effect.stat) + 6
      score += room > 0 ? 16 : -10
    }
  }
  return score
}

function bestMoveScore(user: BattleMon, target: BattleMon): number {
  let best = 0
  for (const slot of user.moves) {
    if (slot.pp <= 0) continue
    const move = moveById(slot.id)
    if (!move) continue
    best = Math.max(best, scoreMove(user, target, move))
  }
  return best
}

function expectedDamage(user: BattleMon, target: BattleMon, move: MoveData): number {
  const fixed = move.effects.find((effect) => effect.kind === 'fixedDamage')
  const eff = move.typeless ? { num: 1, den: 1, value: 1 } : effectivenessOf(move.type, target.types)
  if (eff.num === 0) return 0
  if (fixed && fixed.kind === 'fixedDamage') {
    return fixed.amount === 'level' ? user.level : fixed.amount
  }
  if (move.power <= 0 || move.category === 'status') return 0

  const category = move.category === 'special' ? 'special' : 'physical'
  const base = {
    level: user.level,
    power: move.power,
    attack: category === 'physical' ? user.stats.atk : user.stats.spa,
    defense: category === 'physical' ? target.stats.def : target.stats.spd,
    attackStage: stageOf(user, category === 'physical' ? 'atk' : 'spa'),
    defenseStage: stageOf(target, category === 'physical' ? 'def' : 'spd'),
    stab: !move.typeless && user.types.includes(move.type),
    effNum: eff.num,
    effDen: eff.den,
    burn: category === 'physical' && user.status === 'burn',
    randomRoll: 92,
    modifyAttack: (staged: number) => applyAbilityStat(user, category === 'physical' ? 'atk' : 'spa', staged),
    modifyDefense: (staged: number) => applyAbilityStat(target, category === 'physical' ? 'def' : 'spd', staged),
  }
  const normal = computeDamage({ ...base, crit: false })
  const crit = computeDamage({ ...base, crit: true })
  const chance = 1 / critDenominator(move.critStage ?? 0)
  let damage = normal * (1 - chance) + crit * chance

  const multi = move.effects.find((effect) => effect.kind === 'multiHit')
  if (multi && multi.kind === 'multiHit') {
    const hits = multi.min === 2 && multi.max === 5 ? 3.1 : (multi.min + multi.max) / 2
    damage *= hits
  }
  return damage
}
