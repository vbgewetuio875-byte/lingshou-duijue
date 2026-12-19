import { natureById, type NatureStat } from '../../data/natures.ts'
import type { StatBlock } from '../../data/pets.ts'

export type NatureMod = 'up' | 'down' | 'neutral'

/**
 * HP = floor((2 × 种族 + 个体 + floor(努力 / 4)) × 等级 / 100) + 等级 + 10
 * 不吃性格。
 */
export function calcHp(base: number, level: number, iv = 31, ev = 0): number {
  const inner = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100)
  return inner + level + 10
}

/**
 * 其他能力 = floor((floor((2 × 种族 + 个体 + floor(努力 / 4)) × 等级 / 100) + 5) × 性格)
 * 性格上升是 ×11/10，下降是 ×9/10，都向下取整。中性不乘。
 */
export function calcStat(
  base: number,
  level: number,
  iv = 31,
  ev = 0,
  mod: NatureMod = 'neutral',
): number {
  const inner = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5
  if (mod === 'up') return Math.floor((inner * 11) / 10)
  if (mod === 'down') return Math.floor((inner * 9) / 10)
  return inner
}

export function natureModFor(natureId: string | undefined, stat: NatureStat): NatureMod {
  const nature = natureById(natureId)
  if (!nature || !nature.plus || nature.plus === nature.minus) return 'neutral'
  if (nature.plus === stat) return 'up'
  if (nature.minus === stat) return 'down'
  return 'neutral'
}

export function fillStatBlock(partial: Partial<StatBlock> | undefined, fallback: number): StatBlock {
  return {
    hp: partial?.hp ?? fallback,
    atk: partial?.atk ?? fallback,
    def: partial?.def ?? fallback,
    spa: partial?.spa ?? fallback,
    spd: partial?.spd ?? fallback,
    spe: partial?.spe ?? fallback,
  }
}

/** 能力等级 -6…+6。正等级 (2+n)/2，负等级 2/(2-n)，对能力值向下取整。 */
export function applyStage(stat: number, stage: number): number {
  const s = clampStage(stage)
  if (s >= 0) return Math.floor((stat * (2 + s)) / 2)
  return Math.floor((stat * 2) / (2 - s))
}

export function clampStage(stage: number): number {
  return Math.max(-6, Math.min(6, stage))
}

/**
 * 命中与闪避用另一套倍率：正等级 (3+n)/3，负等级 3/(3-n)。
 * 实际命中 = 招式命中 × 攻方命中等级 / 守方闪避等级，两边先合成一个 -6…+6 的净等级。
 */
export function accuracyStageRatio(stage: number): { num: number; den: number } {
  const s = clampStage(stage)
  if (s >= 0) return { num: 3 + s, den: 3 }
  return { num: 3, den: 3 - s }
}

/** 返回 1–100 以上的通过线。掷出 1–100 小于等于它才命中。≥100 视为必中。 */
export function hitThreshold(accuracy: number, accStage: number, evaStage: number): number {
  const net = clampStage(accStage - evaStage)
  const ratio = accuracyStageRatio(net)
  return Math.floor((accuracy * ratio.num) / ratio.den)
}
