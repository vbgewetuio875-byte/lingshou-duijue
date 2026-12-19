import { describe, expect, it } from 'vitest'
import { abilityConditionMet, applyAbilityStat } from './ability.ts'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { effectiveSpeed } from './order.ts'
import { scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function attacker(partial: Partial<BattleMon> & { move: string; types: string[] }): BattleMon {
  const { move, ...rest } = partial
  return makeMon({
    name: '天神',
    level: 50,
    abilityId: 'rich',
    hp: 100,
    maxHp: 100,
    stats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 },
    moves: [{ id: move, pp: 10, maxPp: 10 }],
    ...rest,
  })
}

function target(): BattleMon {
  return makeMon({
    name: '靶',
    hp: 500,
    maxHp: 500,
    stats: { hp: 500, atk: 10, def: 100, spa: 10, spd: 100, spe: 10 },
    moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
  })
}

/** 先制或火花，随机数 100、不要害。本系时伤害应是 28（无特性）或 42（攻击 1.5 倍）。 */
function damageOf(mon: BattleMon, rolls: number[]): number {
  const state = makeBattle(mon, target())
  resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng(rolls))
  return 500 - (state.foe.party[0]?.hp ?? 500)
}

describe('富哥', () => {
  it('满血时物理和特殊伤害都是 1.5 倍', () => {
    const physical = attacker({ move: 'quickattack', types: ['plain'] })
    const physicalPlain = attacker({ move: 'quickattack', types: ['plain'], abilityId: null })
    const special = attacker({ move: 'ember', types: ['flame'] })
    const specialPlain = attacker({ move: 'ember', types: ['flame'], abilityId: null })

    const physicalBoost = damageOf(physical, [9, 100])
    const physicalBase = damageOf(physicalPlain, [9, 100])
    const specialBoost = damageOf(special, [9, 100, 50])
    const specialBase = damageOf(specialPlain, [9, 100, 50])

    expect(physicalBase).toBe(28)
    expect(physicalBoost).toBe(42)
    expect(physicalBoost).toBe(physicalBase * 1.5)
    expect(specialBase).toBe(28)
    expect(specialBoost).toBe(42)
    expect(specialBoost).toBe(specialBase * 1.5)
  })

  it('不满血、也不低于一半时，伤害和速度都没有加成', () => {
    const between = attacker({ move: 'quickattack', types: ['plain'], hp: 75, maxHp: 100 })
    expect(damageOf(between, [9, 100])).toBe(28)
    expect(effectiveSpeed(between)).toBe(200)

    const exactlyHalf = attacker({ move: 'quickattack', types: ['plain'], hp: 50, maxHp: 100 })
    expect(damageOf(exactlyHalf, [9, 100])).toBe(28)
    expect(effectiveSpeed(exactlyHalf)).toBe(200)
    expect(abilityConditionMet(50, 100, 'hpBelowHalf')).toBe(false)
    expect(abilityConditionMet(50, 100, 'hpFull')).toBe(false)
  })

  it('体力严格低于一半时速度翻倍，并因此抢先出手', () => {
    const low = makeMon({
      name: '慢',
      abilityId: 'rich',
      hp: 49,
      maxHp: 100,
      stats: { hp: 100, atk: 10, def: 10, spa: 10, spd: 10, spe: 50 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const faster = makeMon({
      name: '快',
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 10, def: 10, spa: 10, spd: 10, spe: 90 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    expect(effectiveSpeed(low)).toBe(100)
    expect(applyAbilityStat(low, 'atk', 100)).toBe(100)

    const boosted = resolveBoth(
      makeBattle(low, faster),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      scriptedRng([]),
    )
    const used = boosted.state.log.filter((line) => line.includes('使出了'))
    expect(used[0]).toContain('慢')
    expect(used[1]).toContain('快')

    const half = makeMon({
      abilityId: 'rich',
      hp: 50,
      maxHp: 100,
      stats: { hp: 100, atk: 80, def: 80, spa: 80, spd: 80, spe: 50 },
    })
    expect(effectiveSpeed(half)).toBe(50)
    const full = makeMon({
      abilityId: 'rich',
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 80, def: 80, spa: 80, spd: 80, spe: 50 },
    })
    expect(effectiveSpeed(full)).toBe(50)
    expect(applyAbilityStat(full, 'atk', 80)).toBe(120)
    expect(applyAbilityStat(full, 'spa', 80)).toBe(120)
  })
})
