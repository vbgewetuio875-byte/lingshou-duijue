import { describe, expect, it } from 'vitest'
import { createBattle, resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function foe(): BattleMon {
  return makeMon({
    name: '靶',
    hp: 500,
    maxHp: 500,
    stats: { hp: 500, atk: 10, def: 100, spa: 10, spd: 100, spe: 10 },
    moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
  })
}

describe('简单特性', () => {
  it('体力降到三分之一或更少时，对应属性的伤害变为 1.5 倍', () => {
    const low = makeMon({
      name: '焰尾狐',
      abilityId: 'emberheart',
      types: ['flame'],
      hp: 33,
      maxHp: 100,
      stats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 },
      moves: [{ id: 'ember', pp: 10, maxPp: 10 }],
    })
    const plain = makeMon({ ...low, abilityId: null, hp: 33 })
    const healthy = makeMon({ ...low, hp: 34 })
    const otherType = makeMon({
      ...low,
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const otherPlain = makeMon({ ...otherType, abilityId: null })
    const boosted = makeBattle(low, foe())
    const base = makeBattle(plain, foe())
    const still = makeBattle(healthy, foe())
    const uncovered = makeBattle(otherType, foe())
    const uncoveredBase = makeBattle(otherPlain, foe())
    resolveBoth(boosted, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 50]))
    resolveBoth(base, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 50]))
    resolveBoth(still, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 50]))
    resolveBoth(uncovered, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100]))
    resolveBoth(uncoveredBase, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100]))
    expect(500 - (base.foe.party[0]?.hp ?? 0)).toBe(28)
    expect(500 - (boosted.foe.party[0]?.hp ?? 0)).toBe(42)
    expect(500 - (still.foe.party[0]?.hp ?? 0)).toBe(28)
    expect(500 - (uncovered.foe.party[0]?.hp ?? 0)).toBe(500 - (uncoveredBase.foe.party[0]?.hp ?? 0))
  })

  it('免疫特性会挡住对应的异常', () => {
    const attacker = makeMon({
      name: '撒粉',
      types: ['leaf'],
      stats: { hp: 100, atk: 10, def: 10, spa: 10, spd: 10, spe: 200 },
      moves: [{ id: 'poisonpowder', pp: 10, maxPp: 10 }],
    })
    const immune = makeMon({
      name: '岩苔蟹',
      abilityId: 'hardcase',
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 10, def: 100, spa: 10, spd: 100, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const state = makeBattle(attacker, immune)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1]))
    expect(state.foe.party[0]?.status).toBeNull()
    expect(state.log.some((line) => line.includes('没有中招'))).toBe(true)
  })

  it('上场时按特性提高能力等级', () => {
    const opening = createBattle(['boulder'], ['fox'], 20, 1)
    expect(opening.state.player.party[0]?.stages.def).toBe(1)
    expect(opening.state.log.some((line) => line.includes('防御') && line.includes('提高了'))).toBe(true)
  })

  it('被物理招式打中时，接触特性可能让攻击方陷入异常', () => {
    const attacker = makeMon({
      name: '撞',
      types: ['plain'],
      stats: { hp: 100, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const holder = makeMon({
      name: '雷羽雀',
      abilityId: 'staticdown',
      hp: 200,
      maxHp: 200,
      stats: { hp: 200, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const hit = makeBattle(attacker, holder)
    const miss = makeBattle(structuredClone(attacker), structuredClone(holder))
    resolveBoth(hit, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 1]))
    resolveBoth(miss, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 100]))
    expect(hit.player.party[0]?.status).toBe('paralysis')
    expect(miss.player.party[0]?.status).toBeNull()
  })
})
