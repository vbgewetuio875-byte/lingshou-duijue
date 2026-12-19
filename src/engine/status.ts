import { abilityStage } from '../../data/abilityAwaken.ts'
import { applyAbilityStat } from './ability.ts'
import { stageOf, type BattleMon } from './model.ts'
import { computeDamage } from './damage.ts'
import type { Rng } from './rng.ts'

export interface InterruptEvent {
  message: string
  /** 混乱自伤已经从 hp 里扣过。给界面做飘字。 */
  selfDamage?: number
}

/**
 * 行动前的检查，按主系列的顺序：
 * 畏缩 → 睡眠 → 冰冻 → 混乱 → 麻痹。
 * 睡觉、冰冻、畏缩、混乱自伤时招式不发动，也不扣 PP。
 *
 * 睡眠计数在行动前减 1。初始计数是 2、3 或 4，所以会睡着 1–3 回合，
 * 醒来的那一回合可以行动。
 * 冰冻每回合 20% 解除，解除后当回合可以行动。
 * 麻痹 25% 无法行动。速度惩罚不在这里，见 effectiveSpeed。
 * 混乱在判定前减计数；减到 0 就解除并正常行动。否则 1/3 打到自己。
 * 自伤是无属性物理 40 威力，不吃本系、不会要害，烧伤仍然减半。
 */
export function resolveInterrupt(mon: BattleMon, rng: Rng): { canMove: boolean; events: InterruptEvent[] } {
  const events: InterruptEvent[] = []

  if ((mon.springLock ?? 0) > 0 && mon.abilityId === 'spring' && abilityStage(mon.abilityStage) < 2) {
    mon.springLock = (mon.springLock ?? 1) - 1
    events.push({ message: `${mon.name}停住了，无法行动！` })
    return { canMove: false, events }
  }

  if (mon.flinch) {
    mon.flinch = false
    events.push({ message: `${mon.name} 畏缩了，无法行动！` })
    return { canMove: false, events }
  }

  if (mon.status === 'sleep') {
    mon.statusCounter -= 1
    if (mon.statusCounter <= 0) {
      mon.status = null
      mon.statusCounter = 0
      if (mon.debuffLock) mon.debuffLock.status = false
      events.push({ message: `${mon.name} 醒了！` })
    } else {
      events.push({ message: `${mon.name} 睡得很熟。` })
      return { canMove: false, events }
    }
  }

  if (mon.status === 'freeze') {
    if (rng.chance(1, 5)) {
      mon.status = null
      if (mon.debuffLock) mon.debuffLock.status = false
      events.push({ message: `${mon.name} 解冻了！` })
    } else {
      events.push({ message: `${mon.name} 被冻住了，无法行动！` })
      return { canMove: false, events }
    }
  }

  if (mon.confusion > 0) {
    mon.confusion -= 1
    if (mon.confusion <= 0) {
      if (mon.debuffLock) mon.debuffLock.confusion = false
      events.push({ message: `${mon.name} 的混乱解除了！` })
    } else if (rng.chance(1, 3)) {
      const damage = confusionDamage(mon, rng)
      const dealt = Math.min(mon.hp, damage)
      mon.hp -= dealt
      events.push({ message: `${mon.name} 混乱得攻击了自己！`, selfDamage: dealt })
      return { canMove: false, events }
    }
  }

  if (mon.status === 'paralysis' && rng.chance(1, 4)) {
    events.push({ message: `${mon.name} 麻痹了，无法行动！` })
    return { canMove: false, events }
  }

  return { canMove: true, events }
}

export function confusionDamage(mon: BattleMon, rng: Rng): number {
  return computeDamage({
    level: mon.level,
    power: 40,
    attack: mon.stats.atk,
    defense: mon.stats.def,
    attackStage: stageOf(mon, 'atk'),
    defenseStage: stageOf(mon, 'def'),
    stab: false,
    effNum: 1,
    effDen: 1,
    burn: mon.status === 'burn',
    crit: false,
    randomRoll: rng.int(85, 100),
    modifyAttack: (staged) => applyAbilityStat(mon, 'atk', staged),
    modifyDefense: (staged) => applyAbilityStat(mon, 'def', staged),
  })
}

/**
 * 回合结束的异常伤害。
 * 烧伤、中毒：最大 HP 的 1/8，至少 1。
 * 剧毒：最大 HP × 计数 / 16，至少 1，然后计数 +1。换场会把计数重置为 1。
 * 睡眠和冰冻不在回合结束时跳伤害，也不在这里减计数。
 */
export function applyResidual(mon: BattleMon): { damage: number; message: string | null } {
  if (mon.fainted || mon.hp <= 0) return { damage: 0, message: null }

  let damage = 0
  let message: string | null = null
  if (mon.status === 'burn') {
    damage = Math.max(1, Math.floor(mon.maxHp / 8))
    message = `${mon.name} 受到了烧伤的伤害！`
  } else if (mon.status === 'poison') {
    damage = Math.max(1, Math.floor(mon.maxHp / 8))
    message = `${mon.name} 受到了毒的伤害！`
  } else if (mon.status === 'toxic') {
    damage = Math.max(1, Math.floor((mon.maxHp * Math.max(1, mon.statusCounter)) / 16))
    message = `${mon.name} 受到了剧毒的伤害！`
    mon.statusCounter += 1
  }

  if (damage > 0) mon.hp = Math.max(0, mon.hp - damage)
  return { damage, message }
}
