import { applyStage } from './stats.ts'

/**
 * 第五世代（黑 / 白）单打伤害。
 *
 * 没有天气、没有目标数量修正（都是 1），没有特性、道具、场地。
 *
 * 基础伤害（每一步向下取整）：
 *   floor(floor(floor((2 × 等级 / 5 + 2) × 威力 × 攻 / 防) / 50) + 2)
 *
 * 然后按这个顺序逐项修正。除了要害 ×2 是整数，其余用主系列的舍入
 * （小数部分 > 0.5 才进位，恰好 0.5 舍去），实现为整数：
 *   余数 × 2 > 分母 则进一。
 *
 *   1. 要害：×2。要害时，攻击方的负能力等级和防守方的正能力等级都不计入。
 *   2. 随机数 r，85–100 的整数：× r / 100
 *   3. 本系：招式属性和使用者属性相同则 ×3/2，否则跳过
 *   4. 属性相性：双属性先乘成一个倍率，再乘一次
 *   5. 烧伤：物理招式 ×1/2。特殊招式不受影响。
 *
 * 属性无效（倍率为 0）时伤害为 0，不套用「至少 1」。
 * 其他打中了的招式至少造成 1 点。
 *
 * 固定伤害不走这个函数。
 */

export interface DamageInput {
  level: number
  power: number
  attack: number
  defense: number
  attackStage: number
  defenseStage: number
  stab: boolean
  effNum: number
  effDen: number
  burn: boolean
  crit: boolean
  /** 要害倍率。缺省 2。天命珠把己方要害改成 5/2。 */
  critNum?: number
  critDen?: number
  /** 含 85 和 100。 */
  randomRoll: number
  /**
   * 能力等级（含要害取舍）结算之后调用。
   * 特性在这里把攻防再乘一次，不写成能力等级。
   */
  modifyAttack?: (staged: number) => number
  modifyDefense?: (staged: number) => number
}

/** 主系列修正项的舍入：余数 × 2 > 分母才进位。 */
export function pokeRoundDiv(value: number, num: number, den: number): number {
  if (num <= 0 || den <= 0) return 0
  const prod = value * num
  const quot = Math.floor(prod / den)
  const rem = prod % den
  if (rem * 2 > den) return quot + 1
  return quot
}

/** 第五世代要害率的分母：0→16，1→8，2→2，3 及以上→1（必中）。 */
export function critDenominator(stage: number): number {
  if (stage <= 0) return 16
  if (stage === 1) return 8
  if (stage === 2) return 2
  return 1
}

/**
 * 2–5 次连击的主系列分布：2 与 3 各 35%，4 与 5 各 15%。
 * 其他范围在 min 和 max 之间均匀随机。
 */
export function rollMultiHit(
  min: number,
  max: number,
  roll: (min: number, max: number) => number,
): number {
  if (min >= max) return min
  if (min === 2 && max === 5) {
    const rolled = roll(1, 100)
    if (rolled <= 35) return 2
    if (rolled <= 70) return 3
    if (rolled <= 85) return 4
    return 5
  }
  return roll(min, max)
}

export function scaleFloor(value: number, fraction: number): number {
  const den = 16
  const num = Math.round(fraction * den)
  return Math.floor((value * num) / den)
}

export function computeDamage(input: DamageInput): number {
  if (input.power <= 0 || input.effNum <= 0) return 0

  let attackStage = input.attackStage
  let defenseStage = input.defenseStage
  if (input.crit) {
    attackStage = Math.max(0, attackStage)
    defenseStage = Math.min(0, defenseStage)
  }

  const stagedAttack = applyStage(input.attack, attackStage)
  const stagedDefense = applyStage(input.defense, defenseStage)
  const attack = Math.max(1, input.modifyAttack ? input.modifyAttack(stagedAttack) : stagedAttack)
  const defense = Math.max(1, input.modifyDefense ? input.modifyDefense(stagedDefense) : stagedDefense)

  // floor(2 × 等级 / 5 + 2) 先取整，再乘威力与攻防。
  const levelTerm = Math.floor((2 * input.level) / 5 + 2)
  let damage = Math.floor(Math.floor((levelTerm * input.power * attack) / defense) / 50) + 2

  if (input.crit) {
    const num = input.critNum ?? 2
    const den = input.critDen ?? 1
    damage = den === 1 ? damage * num : pokeRoundDiv(damage, num, den)
  }
  damage = pokeRoundDiv(damage, input.randomRoll, 100)
  if (input.stab) damage = pokeRoundDiv(damage, 3, 2)
  damage = pokeRoundDiv(damage, input.effNum, input.effDen)
  if (input.burn) damage = pokeRoundDiv(damage, 1, 2)
  return Math.max(1, damage)
}
