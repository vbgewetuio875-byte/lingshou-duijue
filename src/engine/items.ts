import { itemById, items, type ItemData } from '../../data/items.ts'
import { species } from '../../data/pets.ts'
import type { BattleMon } from './model.ts'
import { clampStage } from './stats.ts'
import { stageCapText, stageChangeText } from './text.ts'
import type { RunMon } from './runmodel.ts'
import { maxHpOf } from './exp.ts'
import type { Rng } from './rng.ts'

export interface ItemOutcome {
  ok: boolean
  message: string
  delta?: number
  hint?: 'heal' | 'status' | 'neutral'
}

export function relicMods(ids: readonly string[]) {
  let expPercent = 0
  let moneyPercent = 0
  let heal = 0
  const types: { type: string; percent: number }[] = []
  for (const id of ids) {
    const item = itemById(id)
    if (!item || item.use !== 'held') continue
    const effect = item.effect
    if (effect.kind === 'expBoost') expPercent += effect.percent
    else if (effect.kind === 'moneyBoost') moneyPercent += effect.percent
    else if (effect.kind === 'healAfterBattle') heal += effect.amount
    else if (effect.kind === 'damageType') types.push({ type: effect.type, percent: effect.percent })
  }
  return { expPercent, moneyPercent, heal, types }
}

/** 某属性招式的伤害分子/分母。没有加成时返回 undefined。 */
export function boostForType(relicIds: readonly string[], type: string): { num: number; den: number } | undefined {
  let num = 100
  let den = 100
  for (const bonus of relicMods(relicIds).types) {
    if (bonus.type !== type) continue
    num *= 100 + bonus.percent
    den *= 100
  }
  if (num === den) return undefined
  return { num, den }
}

export function boostMap(relicIds: readonly string[]): Record<string, { num: number; den: number }> | undefined {
  const map: Record<string, { num: number; den: number }> = {}
  for (const bonus of relicMods(relicIds).types) {
    const boost = boostForType(relicIds, bonus.type)
    if (boost) map[bonus.type] = boost
  }
  return Object.keys(map).length > 0 ? map : undefined
}

export function fieldItemAllowed(item: ItemData): boolean {
  return item.use === 'field' || item.use === 'both'
}

export function battleItemAllowed(item: ItemData): boolean {
  return item.use === 'battle' || item.use === 'both'
}

export function applyFieldItem(mon: RunMon, item: ItemData): { mon: RunMon; outcome: ItemOutcome } {
  if (!fieldItemAllowed(item)) return { mon, outcome: { ok: false, message: '这个道具现在不能用。' } }
  const effect = item.effect
  const maxHp = maxHpOf(mon)
  if (effect.kind === 'heal' || effect.kind === 'healFraction') {
    if (mon.hp <= 0) return { mon, outcome: { ok: false, message: `${nameOf(mon)} 已经倒下了。` } }
    const amount = effect.kind === 'heal' ? effect.amount : Math.max(1, Math.floor(maxHp * effect.fraction))
    const healed = Math.min(maxHp - mon.hp, amount)
    if (healed <= 0) return { mon, outcome: { ok: false, message: `${nameOf(mon)} 的体力是满的。` } }
    let next = { ...mon, hp: mon.hp + healed }
    let extra = ''
    if (effect.kind === 'healFraction' && effect.fraction >= 1 && item.id === 'fullrestore') {
      next = { ...next, status: null, statusCounter: 0 }
      extra = '异常也好了。'
    }
    return { mon: next, outcome: { ok: true, message: `${nameOf(mon)} 恢复了 ${healed} 点体力。${extra}`, delta: healed, hint: 'heal' } }
  }
  if (effect.kind === 'cureStatus') {
    if (!mon.status) return { mon, outcome: { ok: false, message: `${nameOf(mon)} 没有异常。` } }
    return {
      mon: { ...mon, status: null, statusCounter: 0 },
      outcome: { ok: true, message: `${nameOf(mon)} 的异常治好了。`, hint: 'status' },
    }
  }
  if (effect.kind === 'revive') {
    if (mon.hp > 0) return { mon, outcome: { ok: false, message: `${nameOf(mon)} 还站着。` } }
    const hp = Math.max(1, Math.floor(maxHp * effect.fraction))
    return {
      mon: { ...mon, hp, status: null, statusCounter: 0 },
      outcome: { ok: true, message: `${nameOf(mon)} 回来了。`, delta: hp, hint: 'heal' },
    }
  }
  if (effect.kind === 'restorePp') {
    if (mon.hp <= 0) return { mon, outcome: { ok: false, message: `${nameOf(mon)} 已经倒下了。` } }
    let changed = false
    const moves = mon.moves.map((slot) => {
      const pp = Math.min(slot.maxPp, slot.pp + effect.amount)
      if (pp !== slot.pp) changed = true
      return { ...slot, pp }
    })
    if (!changed) return { mon, outcome: { ok: false, message: 'PP 是满的。' } }
    return { mon: { ...mon, moves }, outcome: { ok: true, message: `${nameOf(mon)} 的 PP 恢复了。`, hint: 'status' } }
  }
  if (effect.kind === 'rareCandy') {
    return { mon, outcome: { ok: true, message: 'candy', hint: 'neutral' } }
  }
  if (effect.kind === 'recruit') {
    return { mon, outcome: { ok: true, message: 'recruit', hint: 'neutral' } }
  }
  return { mon, outcome: { ok: false, message: '这个道具不能这样用。' } }
}

export function applyBattleItem(mon: BattleMon, item: ItemData): ItemOutcome {
  if (!battleItemAllowed(item)) return { ok: false, message: '这个道具不能在战斗里用。' }
  const effect = item.effect
  if (effect.kind === 'heal' || effect.kind === 'healFraction') {
    if (mon.fainted || mon.hp <= 0) return { ok: false, message: `${mon.name} 已经倒下了。` }
    const amount = effect.kind === 'heal' ? effect.amount : Math.max(1, Math.floor(mon.maxHp * effect.fraction))
    const healed = Math.min(mon.maxHp - mon.hp, amount)
    if (healed <= 0 && !(effect.kind === 'healFraction' && effect.fraction >= 1 && mon.status)) {
      return { ok: false, message: `${mon.name} 的体力是满的。` }
    }
    mon.hp += Math.max(0, healed)
    if (effect.kind === 'healFraction' && effect.fraction >= 1) {
      if (!(mon.debuffLock?.status)) {
        mon.status = null
        mon.statusCounter = 0
      }
    }
    return { ok: true, message: `${mon.name} 恢复了 ${healed} 点体力！`, delta: healed, hint: 'heal' }
  }
  if (effect.kind === 'cureStatus') {
    if (!mon.status && mon.confusion <= 0) return { ok: false, message: `${mon.name} 没有异常。` }
    if (mon.status && mon.debuffLock?.status) {
      return { ok: false, message: 'locked' }
    }
    mon.status = null
    mon.statusCounter = 0
    if (!mon.debuffLock?.confusion) mon.confusion = 0
    return { ok: true, message: `${mon.name} 的异常治好了！`, hint: 'status' }
  }
  if (effect.kind === 'revive') {
    if (!mon.fainted && mon.hp > 0) return { ok: false, message: `${mon.name} 还站着。` }
    const hp = Math.max(1, Math.floor(mon.maxHp * effect.fraction))
    mon.hp = hp
    mon.fainted = false
    mon.status = null
    mon.statusCounter = 0
    return { ok: true, message: `${mon.name} 回来了！`, delta: hp, hint: 'heal' }
  }
  if (effect.kind === 'restorePp') {
    if (mon.fainted) return { ok: false, message: `${mon.name} 已经倒下了。` }
    let changed = false
    for (const slot of mon.moves) {
      const pp = Math.min(slot.maxPp, slot.pp + effect.amount)
      if (pp !== slot.pp) changed = true
      slot.pp = pp
    }
    if (!changed) return { ok: false, message: 'PP 是满的。' }
    return { ok: true, message: `${mon.name} 的 PP 恢复了！`, hint: 'status' }
  }
  if (effect.kind === 'statStage') {
    if (mon.fainted) return { ok: false, message: `${mon.name} 已经倒下了。` }
    const before = mon.stages[effect.stat]
    const next = clampStage(before + effect.stages)
    const applied = next - before
    mon.stages[effect.stat] = next
    if (applied === 0) return { ok: true, message: stageCapText(mon.name, effect.stat, effect.stages), hint: 'status' }
    return { ok: true, message: stageChangeText(mon.name, effect.stat, applied), hint: 'status' }
  }
  return { ok: false, message: '这个道具不能在战斗里用。' }
}

export function battleTargetMode(item: ItemData): 'active' | 'party' | 'fainted' | null {
  if (!battleItemAllowed(item)) return null
  if (item.effect.kind === 'statStage') return 'active'
  if (item.effect.kind === 'revive') return 'fainted'
  return 'party'
}

export function pickRecruitSpecies(rng: Rng, partyIds: readonly string[]): string | null {
  const open = species.filter((pet) => !pet.gachaOnly).map((pet) => pet.id).filter((id) => !partyIds.includes(id))
  if (open.length === 0) return null
  return rng.pick(open)
}

function nameOf(mon: RunMon): string {
  return species.find((pet) => pet.id === mon.speciesId)?.name ?? mon.speciesId
}

export function shopItems(): ItemData[] {
  return items.filter((item) => item.shop)
}
