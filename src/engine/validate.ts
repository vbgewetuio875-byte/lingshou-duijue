import { abilities } from '../../data/abilities.ts'
import { encounterPool, events, runRules } from '../../data/campaign.ts'
import { fxIds } from '../../data/fx.ts'
import { learnsets } from '../../data/learnsets.ts'
import { items } from '../../data/items.ts'
import { natures } from '../../data/natures.ts'
import { moves, type MoveEffect } from '../../data/moves.ts'
import { species } from '../../data/pets.ts'
import { types } from '../../data/types.ts'

/**
 * 检查 data/ 里的图鉴能不能开打。
 * 标题画面会把这些问题列出来，改完保存即可。
 */
export function validateData(): string[] {
  const errors: string[] = []
  const typeIds = new Set<string>()
  for (const type of types) {
    if (!type.id.trim()) errors.push('有一个属性没有 id。')
    if (typeIds.has(type.id)) errors.push(`属性 id 重复：${type.id}`)
    typeIds.add(type.id)
    if (!type.name.trim()) errors.push(`属性 ${type.id} 没有显示名。`)
    for (const [defender, value] of Object.entries(type.against)) {
      if (!typeIds.has(defender) && !types.some((item) => item.id === defender)) {
        errors.push(`属性 ${type.id} 的克制表写了不存在的属性「${defender}」。`)
      }
      if (!Number.isFinite(value) || value < 0 || value > 8) {
        errors.push(`属性 ${type.id} 对 ${defender} 的倍率 ${value} 不合法。`)
      } else if (Math.abs(value * 4 - Math.round(value * 4)) > 1e-6) {
        errors.push(`属性 ${type.id} 对 ${defender} 的倍率请用 0.25 的整数倍。`)
      }
    }
  }

  const abilityIds = new Set<string>()
  for (const ability of abilities) {
    if (abilityIds.has(ability.id)) errors.push(`特性 id 重复：${ability.id}`)
    abilityIds.add(ability.id)
    if (!ability.name.trim()) errors.push(`特性 ${ability.id} 没有名字。`)
    if (!ability.description.trim()) errors.push(`特性 ${ability.name || ability.id} 没有说明。`)
    for (const effect of ability.effects) {
      if (effect.kind === 'statMultiplier') {
        if (!['hpFull', 'hpBelowHalf'].includes(effect.condition)) {
          errors.push(`特性 ${ability.name} 的条件不合法。`)
        }
        if (!['atk', 'def', 'spa', 'spd', 'spe'].includes(effect.stat)) {
          errors.push(`特性 ${ability.name} 的能力不合法。`)
        }
        if (!Number.isFinite(effect.multiplier) || effect.multiplier <= 0 || effect.multiplier > 4) {
          errors.push(`特性 ${ability.name} 的倍率必须大于 0 且不超过 4。`)
        }
        continue
      }
      if (effect.kind === 'turnOrder') {
        if (effect.mode !== 'coinFlip') errors.push(`特性 ${ability.name} 的出手方式不合法。`)
        continue
      }
      if (effect.kind === 'randomTarget') {
        if (!Number.isFinite(effect.selfTargetChance) || effect.selfTargetChance < 0 || effect.selfTargetChance > 1) {
          errors.push(`特性 ${ability.name} 的 selfTargetChance 必须在 0 到 1 之间。`)
        }
        continue
      }
      if (effect.kind === 'persistDebuffs') continue
      if (effect.kind === 'typePower') {
        if (effect.condition !== 'hpAtMostThird' && effect.condition !== 'hpBelowHalf' && effect.condition !== 'always') {
          errors.push(`特性 ${ability.name} 的威力条件不合法。`)
        }
        if (effect.category && effect.category !== 'physical' && effect.category !== 'special') {
          errors.push(`特性 ${ability.name} 的招式分类不合法。`)
        }
        if (!typeIds.has(effect.type)) errors.push(`特性 ${ability.name} 的属性「${effect.type}」不存在。`)
        if (!Number.isFinite(effect.multiplier) || effect.multiplier <= 0 || effect.multiplier > 4) {
          errors.push(`特性 ${ability.name} 的招式倍率必须大于 0 且不超过 4。`)
        }
        continue
      }
      if (effect.kind === 'statusImmunity') {
        if (!['burn', 'paralysis', 'poison', 'toxic', 'sleep', 'freeze'].includes(effect.status)) {
          errors.push(`特性 ${ability.name} 免疫的异常不合法。`)
        }
        continue
      }
      if (effect.kind === 'entryStat') {
        if (!['atk', 'def', 'spa', 'spd', 'spe'].includes(effect.stat)) errors.push(`特性 ${ability.name} 的上场能力不合法。`)
        if (!Number.isInteger(effect.stages) || effect.stages === 0 || effect.stages < -3 || effect.stages > 3) {
          errors.push(`特性 ${ability.name} 的上场变化必须是 -3 到 -1 或 +1 到 +3。`)
        }
        continue
      }
      if (effect.kind === 'reflectOnce' || effect.kind === 'endureFullHp') continue
      if (effect.kind === 'gambleStages') {
        if (!Number.isInteger(effect.up) || effect.up < 1 || effect.up > 3) errors.push(`特性 ${ability.name} 的欺诈提升不合法。`)
        if (!Number.isInteger(effect.down) || effect.down < 1 || effect.down > 3) errors.push(`特性 ${ability.name} 的欺诈下降不合法。`)
        continue
      }
      if (effect.kind === 'boostOnThreshold' || effect.kind === 'benchSave') {
        const stats = ['atk', 'def', 'spa', 'spd', 'spe']
        if (effect.stats.length === 0 || effect.stats.some((stat) => !stats.includes(stat))) {
          errors.push(`特性 ${ability.name} 的能力项不合法。`)
        }
        if (!Number.isInteger(effect.stages) || effect.stages < 1 || effect.stages > 6) {
          errors.push(`特性 ${ability.name} 的提升必须是 1 到 6 级。`)
        }
        if (effect.kind === 'boostOnThreshold' && (!Number.isInteger(effect.belowDen) || effect.belowDen <= 0 || effect.belowNum < 0)) {
          errors.push(`特性 ${ability.name} 的体力线不合法。`)
        }
        continue
      }
      if (effect.kind === 'boostFromFoeBoost') {
        const stats = ['atk', 'def', 'spa', 'spd', 'spe']
        const named = [effect.selfPhysical, effect.selfSpecial, effect.foePhysical, effect.foeSpecial]
        if (named.some((stat) => !stats.includes(stat))) {
          errors.push(`特性 ${ability.name} 的沉智能力必须是攻击、防御、特攻、特防或速度。`)
        }
        if (!Number.isInteger(effect.stages) || effect.stages < 1 || effect.stages > 6) {
          errors.push(`特性 ${ability.name} 的沉智提升必须是 1 到 6 级。`)
        }
        continue
      }
      if (effect.kind === 'typePriority') {
        if (!typeIds.has(effect.type)) errors.push(`特性 ${ability.name} 的先制属性「${effect.type}」不存在。`)
        if (!Number.isInteger(effect.bonus) || effect.bonus === 0 || effect.bonus < -5 || effect.bonus > 5) {
          errors.push(`特性 ${ability.name} 的先制加成必须是 -5 到 5 之间的非 0 整数。`)
        }
        continue
      }
      if (effect.kind === 'extraMove') {
        if (!Number.isFinite(effect.selfTargetChance) || effect.selfTargetChance < 0 || effect.selfTargetChance > 1) {
          errors.push(`特性 ${ability.name} 的追加目标概率必须在 0 到 1 之间。`)
        }
        continue
      }
      if (effect.kind === 'spring') continue
      if (effect.kind === 'contactStatus') {
        if (!['burn', 'paralysis', 'poison', 'toxic', 'sleep', 'freeze'].includes(effect.status)) {
          errors.push(`特性 ${ability.name} 的接触异常不合法。`)
        }
        if (!Number.isInteger(effect.chance) || effect.chance < 0 || effect.chance > 100) {
          errors.push(`特性 ${ability.name} 的接触概率必须是 0–100。`)
        }
        continue
      }
      errors.push(`特性 ${ability.name} 有无法识别的效果。`)
    }
  }

  const natureIds = new Set(natures.map((nature) => nature.id))
  const moveIds = new Set<string>()
  for (const move of moves) {
    if (moveIds.has(move.id)) errors.push(`技能 id 重复：${move.id}`)
    moveIds.add(move.id)
    if (!move.name.trim()) errors.push(`技能 ${move.id} 没有名字。`)
    if (!typeIds.has(move.type)) errors.push(`技能 ${move.name} 的属性「${move.type}」不存在。`)
    if (!['physical', 'special', 'status'].includes(move.category)) {
      errors.push(`技能 ${move.name} 的 category 必须是 physical、special 或 status。`)
    }
    if (!Number.isInteger(move.power) || move.power < 0) {
      errors.push(`技能 ${move.name} 的威力必须是 ≥ 0 的整数。`)
    }
    if (move.accuracy !== null && (!Number.isInteger(move.accuracy) || move.accuracy < 1 || move.accuracy > 100)) {
      errors.push(`技能 ${move.name} 的命中必须是 1–100，或 null（必中）。`)
    }
    if (!Number.isInteger(move.pp) || move.pp < 1 || move.pp > 64) {
      errors.push(`技能 ${move.name} 的 PP 必须是 1–64 的整数。`)
    }
    if (!Number.isInteger(move.priority) || move.priority < -7 || move.priority > 7) {
      errors.push(`技能 ${move.name} 的先制度必须是 -7 到 7 的整数。`)
    }
    if (move.critStage !== undefined && (!Number.isInteger(move.critStage) || move.critStage < 0 || move.critStage > 3)) {
      errors.push(`技能 ${move.name} 的要害等级必须是 0–3。`)
    }
    if (move.fx !== undefined && !(fxIds as readonly string[]).includes(move.fx)) {
      errors.push(`技能 ${move.name} 的特效「${move.fx}」不在 data/fx.ts 里。`)
    }
    if (!['foe', 'self', 'allFoes', 'allOthers', 'ally', 'allySide', 'field'].includes(move.target)) {
      errors.push(`技能 ${move.name} 的 target 不合法。`)
    }
    if (move.category === 'status' && move.power !== 0) {
      errors.push(`变化招式 ${move.name} 的威力应填 0。`)
    }
    const fixed = move.effects.some((effect) => effect.kind === 'fixedDamage')
    const multi = move.effects.some((effect) => effect.kind === 'multiHit')
    if (fixed && multi) errors.push(`技能 ${move.name} 不能同时是固定伤害和连击。`)
    if (move.category !== 'status' && move.power === 0 && !fixed) {
      errors.push(`技能 ${move.name} 没有威力。攻击招式要写 power，或改成变化招式。`)
    }
    if (
      (move.target === 'self' || move.target === 'ally' || move.target === 'allySide' || move.target === 'field') &&
      move.effects.some((effect) => effect.kind === 'stat' && effect.target === 'foe')
    ) {
      errors.push(`技能 ${move.name} 目标不是对手，却写了打对手的能力变化。`)
    }
    for (const effect of move.effects) errors.push(...checkEffect(move.name, effect))
    if (move.exclusive && !species.some((pet) => pet.id === move.exclusive)) {
      errors.push(`技能 ${move.name} 的专属灵兽「${move.exclusive}」不存在。`)
    }
  }

  const speciesIds = new Set<string>()
  for (const pet of species) {
    if (speciesIds.has(pet.id)) errors.push(`灵兽 id 重复：${pet.id}`)
    speciesIds.add(pet.id)
    if (!pet.name.trim()) errors.push(`灵兽 ${pet.id} 没有名字。`)
    if (pet.types.length < 1 || pet.types.length > 2) {
      errors.push(`${pet.name} 的属性必须是 1 个或 2 个。`)
    }
    for (const type of pet.types) {
      if (!typeIds.has(type)) errors.push(`${pet.name} 的属性「${type}」不存在。`)
    }
    if (pet.moves.length < 1 || pet.moves.length > 4) {
      errors.push(`${pet.name} 的技能必须是 1–4 个。`)
    }
    for (const id of pet.moves) {
      if (!moveIds.has(id)) errors.push(`${pet.name} 引用了不存在的技能「${id}」。`)
    }
    const stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const
    for (const key of stats) {
      const base = pet.base[key]
      if (!Number.isInteger(base) || base < 1 || base > 255) {
        errors.push(`${pet.name} 的种族值 ${key} 必须是 1–255 的整数。`)
      }
      const iv = pet.ivs?.[key]
      if (iv !== undefined && (!Number.isInteger(iv) || iv < 0 || iv > 31)) {
        errors.push(`${pet.name} 的个体值 ${key} 必须是 0–31。`)
      }
      const ev = pet.evs?.[key]
      if (ev !== undefined && (!Number.isInteger(ev) || ev < 0 || ev > 252)) {
        errors.push(`${pet.name} 的努力值 ${key} 必须是 0–252。`)
      }
    }
    if (pet.nature && !natureIds.has(pet.nature)) {
      errors.push(`${pet.name} 的性格「${pet.nature}」不在 data/natures.ts 里。`)
    }
    if (pet.ability && !abilityIds.has(pet.ability)) {
      errors.push(`${pet.name} 的特性「${pet.ability}」不在 data/abilities.ts 里。`)
    }
    if (pet.image !== undefined && !pet.image.trim()) {
      errors.push(`${pet.name} 的 image 不能是空字符串。不需要头像时删掉这个字段。`)
    }
  }

  if (species.length < 1) errors.push('至少要有一只灵兽。')

  for (const pet of species) {
    const rows = learnsets[pet.id]
    if (!rows || rows.length === 0) {
      errors.push(`${pet.name} 没有闯关学习表。`)
      continue
    }
    if (!rows.some((row) => row.level <= 1)) errors.push(`${pet.name} 的学习表至少要有一个 1 级技能。`)
    for (const row of rows) {
      if (!Number.isInteger(row.level) || row.level < 1 || row.level > 100) {
        errors.push(`${pet.name} 的学习等级 ${row.level} 不合法。`)
      }
      if (!moveIds.has(row.move)) errors.push(`${pet.name} 要学的技能「${row.move}」不存在。`)
      const learned = moves.find((move) => move.id === row.move)
      if (learned?.exclusive && learned.exclusive !== pet.id) {
        errors.push(`${pet.name} 不能学习 ${learned.name}，那是 ${learned.exclusive} 的专属技能。`)
      }
    }
  }

  for (const move of moves) {
    if (!move.exclusive) continue
    const rows = learnsets[move.exclusive] ?? []
    if (!rows.some((row) => row.move === move.id)) {
      errors.push(`专属技能 ${move.name} 没有写进 ${move.exclusive} 的学习表。`)
    }
  }

  const itemIds = new Set<string>()
  for (const item of items) {
    if (itemIds.has(item.id)) errors.push(`道具 id 重复：${item.id}`)
    itemIds.add(item.id)
    if (!item.name.trim()) errors.push(`道具 ${item.id} 没有名字。`)
    if (!Number.isInteger(item.price) || item.price < 0) errors.push(`${item.name} 的价格不合法。`)
  }

  if (!Number.isInteger(runRules.bossEvery) || runRules.bossEvery < 1) errors.push('关主间隔必须是正整数。')
  if (!Number.isInteger(runRules.partyMax) || runRules.partyMax < 1) errors.push('队伍上限必须是正整数。')
  for (const id of encounterPool) {
    if (!species.some((pet) => pet.id === id)) errors.push(`遭遇池里的「${id}」不在图鉴里。`)
  }
  for (const event of events) {
    if (event.options.length === 0) errors.push(`奇遇 ${event.title} 没有选项。`)
    for (const option of event.options) {
      if (option.effect.kind === 'item' && !itemIds.has(option.effect.itemId)) {
        errors.push(`奇遇 ${event.title} 的道具「${option.effect.itemId}」不存在。`)
      }
    }
  }
  return errors
}

function checkEffect(name: string, effect: MoveEffect): string[] {
  if (effect.kind === 'status') {
    const ok = ['burn', 'paralysis', 'poison', 'toxic', 'sleep', 'freeze']
    if (!ok.includes(effect.status)) return [`${name} 的异常状态不合法。`]
    return checkChance(name, effect.chance)
  }
  if (effect.kind === 'stat') {
    const stats = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']
    if (!stats.includes(effect.stat)) return [`${name} 的能力名称不合法。`]
    if (!Number.isInteger(effect.stages) || effect.stages === 0 || effect.stages < -6 || effect.stages > 6) {
      return [`${name} 的能力变化必须是 -6 到 -1 或 +1 到 +6。`]
    }
    return checkChance(name, effect.chance)
  }
  if (effect.kind === 'heal' || effect.kind === 'drain' || effect.kind === 'recoil') {
    if (!fitsSixteenth(effect.fraction) || effect.fraction <= 0 || effect.fraction > 1) {
      return [`${name} 的比例请写成 1/2、1/4、1/8、1/16 这种 16 以内的分数。`]
    }
    return []
  }
  if (effect.kind === 'multiHit') {
    if (!Number.isInteger(effect.min) || !Number.isInteger(effect.max) || effect.min < 1 || effect.max > 10 || effect.min > effect.max) {
      return [`${name} 的连击次数必须满足 1 ≤ min ≤ max ≤ 10。`]
    }
    return []
  }
  if (effect.kind === 'fixedDamage') {
    if (effect.amount !== 'level' && (!Number.isInteger(effect.amount) || effect.amount < 1)) {
      return [`${name} 的固定伤害必须是正整数或 "level"。`]
    }
    return []
  }
  if (effect.kind === 'confuse' || effect.kind === 'flinch') return checkChance(name, effect.chance)
  if (effect.kind === 'clearStages') {
    if (effect.scope !== 'target' && effect.scope !== 'both') return [`${name} 的清除范围不合法。`]
    return []
  }
  if (
    effect.kind === 'cureStatus' ||
    effect.kind === 'burrow' ||
    effect.kind === 'protect' ||
    effect.kind === 'wideGuard' ||
    effect.kind === 'helpingHand' ||
    effect.kind === 'followMe' ||
    effect.kind === 'tailwind' ||
    effect.kind === 'trickRoom' ||
    effect.kind === 'reflect' ||
    effect.kind === 'lightScreen' ||
    effect.kind === 'fakeOut'
  ) {
    return []
  }
  return [`${name} 有无法识别的效果。`]
}

function checkChance(name: string, chance: number): string[] {
  if (!Number.isInteger(chance) || chance < 0 || chance > 100) {
    return [`${name} 的触发概率必须是 0–100 的整数。`]
  }
  return []
}

function fitsSixteenth(fraction: number): boolean {
  return Math.abs(fraction * 16 - Math.round(fraction * 16)) < 1e-6
}
