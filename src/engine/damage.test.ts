import { describe, expect, it } from 'vitest'
import { computeDamage, critDenominator, pokeRoundDiv, rollMultiHit, type DamageInput } from './damage.ts'
import { applyStage, calcHp, calcStat, hitThreshold } from './stats.ts'

function damage(partial: Partial<DamageInput> & Pick<DamageInput, 'power'>): number {
  return computeDamage({
    level: 50,
    attack: 100,
    defense: 100,
    attackStage: 0,
    defenseStage: 0,
    stab: false,
    effNum: 1,
    effDen: 1,
    burn: false,
    crit: false,
    randomRoll: 100,
    ...partial,
  })
}

describe('伤害公式', () => {
  it('等级 50、威力 40、攻防都是 100、随机 100 时基础伤害是 19', () => {
    expect(damage({ power: 40 })).toBe(19)
  })

  it('本系加成在随机数之后 ×3/2，0.5 向下', () => {
    // 19 × 1.5 = 28.5 → 28
    expect(damage({ power: 40, stab: true })).toBe(28)
  })

  it('属性相性 2 倍、4 倍、0.5 倍按一次舍入', () => {
    expect(damage({ power: 40, effNum: 2, effDen: 1 })).toBe(38)
    expect(damage({ power: 40, effNum: 4, effDen: 1 })).toBe(76)
    expect(damage({ power: 40, effNum: 1, effDen: 2 })).toBe(9)
  })

  it('随机数 85 和 100 会改变结果', () => {
    expect(damage({ power: 40, randomRoll: 85 })).toBe(16)
    expect(damage({ power: 40, randomRoll: 100 })).toBe(19)
    expect(pokeRoundDiv(19, 93, 100)).toBe(18)
  })

  it('示例：等级 50、威力 90、攻击 120、防御 80、本系、2 倍、随机 100', () => {
    // base 61 → 本系 91 → 属性 182
    expect(
      damage({
        power: 90,
        attack: 120,
        defense: 80,
        stab: true,
        effNum: 2,
        effDen: 1,
        randomRoll: 100,
      }),
    ).toBe(182)
  })

  it('同一例随机数 85：先乘随机数，再本系，再属性', () => {
    // 61 × 85/100 = 52，×1.5 = 78，×2 = 156
    expect(
      damage({
        power: 90,
        attack: 120,
        defense: 80,
        stab: true,
        effNum: 2,
        effDen: 1,
        randomRoll: 85,
      }),
    ).toBe(156)
  })

  it('要害是 2 倍，并且忽略自己的负攻击等级和对方的正防御等级', () => {
    expect(damage({ power: 40, crit: true })).toBe(38)
    const hindered = damage({ power: 40, attackStage: -6 })
    const hinderedCrit = damage({ power: 40, attackStage: -6, crit: true })
    expect(hindered).toBeLessThan(19)
    expect(hinderedCrit).toBe(38)

    const guarded = damage({ power: 40, defenseStage: 2 })
    const guardedCrit = damage({ power: 40, defenseStage: 2, crit: true })
    expect(guarded).toBe(10)
    expect(guardedCrit).toBe(38)
  })

  it('烧伤在修正链末端把物理伤害 ×1/2，特殊伤害不受影响', () => {
    expect(damage({ power: 40, burn: true })).toBe(9)
    expect(damage({ power: 40, burn: true, stab: true })).toBe(14)
  })

  it('属性无效是 0，其他打中的招式至少 1 点', () => {
    expect(damage({ power: 200, effNum: 0, effDen: 1 })).toBe(0)
    expect(
      damage({
        level: 1,
        power: 1,
        attack: 1,
        defense: 500,
        effNum: 1,
        effDen: 4,
        randomRoll: 85,
      }),
    ).toBe(1)
  })

  it('要害率分母按第五世代', () => {
    expect(critDenominator(0)).toBe(16)
    expect(critDenominator(1)).toBe(8)
    expect(critDenominator(2)).toBe(2)
    expect(critDenominator(3)).toBe(1)
    expect(critDenominator(5)).toBe(1)
  })
})

describe('能力等级与命中', () => {
  it('攻防等级用 2/2、3/2、2/3… 这套倍率，并向下取整', () => {
    expect(applyStage(100, 0)).toBe(100)
    expect(applyStage(100, 1)).toBe(150)
    expect(applyStage(100, 2)).toBe(200)
    expect(applyStage(100, 6)).toBe(400)
    expect(applyStage(100, -1)).toBe(66)
    expect(applyStage(100, -2)).toBe(50)
    expect(applyStage(100, -6)).toBe(25)
    expect(applyStage(100, 9)).toBe(400)
    expect(applyStage(100, -9)).toBe(25)
  })

  it('命中和闪避用 3/3、4/3、3/4 这套，净等级限制在 -6 到 +6', () => {
    expect(hitThreshold(100, 0, 0)).toBe(100)
    expect(hitThreshold(100, 0, 1)).toBe(75)
    expect(hitThreshold(90, 1, 0)).toBe(120)
    expect(hitThreshold(100, -6, 0)).toBe(33)
    expect(hitThreshold(100, 6, -6)).toBe(300)
  })
})

describe('能力值公式', () => {
  it('HP 与其他能力按种族、个体、努力、性格换算', () => {
    // 小火龙式样例：种族 39 / 52，50 级，个体 31，努力 0
    expect(calcHp(39, 50, 31, 0)).toBe(114)
    expect(calcHp(39, 50, 31, 4)).toBe(115)
    expect(calcStat(52, 50, 31, 0, 'neutral')).toBe(72)
    expect(calcStat(52, 50, 31, 0, 'up')).toBe(79)
    expect(calcStat(52, 50, 31, 0, 'down')).toBe(64)
    expect(calcStat(52, 50, 31, 4, 'neutral')).toBe(73)
    expect(calcHp(100, 100, 31, 0)).toBe(341)
  })
})

describe('连击次数', () => {
  it('2 到 5 次遵循 35/35/15/15', () => {
    const pick = (rolled: number) => rollMultiHit(2, 5, () => rolled)
    expect(pick(1)).toBe(2)
    expect(pick(35)).toBe(2)
    expect(pick(36)).toBe(3)
    expect(pick(70)).toBe(3)
    expect(pick(71)).toBe(4)
    expect(pick(85)).toBe(4)
    expect(pick(86)).toBe(5)
    expect(pick(100)).toBe(5)
  })
})
