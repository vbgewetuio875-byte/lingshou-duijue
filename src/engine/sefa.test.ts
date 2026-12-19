import { describe, expect, it } from 'vitest'
import { fxFor } from '../../data/fx.ts'
import { speciesById } from '../../data/pets.ts'
import { typeById } from '../../data/types.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { effectivenessOf } from './effectiveness.ts'
import { activeMon } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng } from './rng.ts'

const combat = ['atk', 'def', 'spa', 'spd', 'spe'] as const

function fraudCount(log: readonly string[]): number {
  return log.filter((line) => line.includes('的欺诈！')).length
}

describe('恶属性和欺诈', () => {
  it('恶的克制按给定的恶系对照', () => {
    expect(typeById('dark')?.name).toBe('恶')
    expect(typeById('dark')?.color).toBe('#5c4a6e')
    expect(fxFor('dark')).toBe('shadow')
    expect(effectivenessOf('dark', ['gleam']).value).toBe(2)
    expect(effectivenessOf('dark', ['shade']).value).toBe(2)
    expect(effectivenessOf('dark', ['dark']).value).toBe(0.5)
    expect(effectivenessOf('dark', ['fairy']).value).toBe(0.5)
    expect(effectivenessOf('fairy', ['dark']).value).toBe(2)
    expect(effectivenessOf('shade', ['dark']).value).toBe(0.5)
    expect(effectivenessOf('gleam', ['dark']).value).toBe(0)
    expect(effectivenessOf('flame', ['dark']).value).toBe(1)
    expect(effectivenessOf('dark', ['gleam', 'shade']).value).toBe(4)
  })

  it('威·赛法利娅是玩家设计的恶妖精，六项都是 90', () => {
    const pet = speciesById('sefa')
    expect(pet?.name).toBe('威·赛法利娅')
    expect(pet?.userDesigned).toBe(true)
    expect(pet?.types).toEqual(['dark', 'fairy'])
    expect(pet?.ability).toBe('fraud')
    expect(pet?.base).toEqual({ hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 })
    expect(pet?.moves).toEqual(['bite', 'fairywind', 'leer', 'liekiss'])
  })

  it('上场时提高一项、降低另一项，体力掉到一半以下再发动一次', () => {
    const holder = makeMon({
      name: '赛法',
      abilityId: 'fraud',
      types: ['dark', 'fairy'],
      level: 12,
      hp: 30,
      maxHp: 40,
      stats: { hp: 40, atk: 90, def: 90, spa: 90, spd: 90, spe: 1 },
      moves: [{ id: 'leer', pp: 10, maxPp: 10 }],
    })
    const foe = makeMon({
      name: '对面',
      level: 12,
      stats: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
      moves: [{ id: 'seismic', pp: 10, maxPp: 10 }],
    })
    const opened = openFromSides({ party: [holder], active: 0 }, { party: [foe], active: 0 }, 3)
    const entered = activeMon(opened.state.player)
    const raised = combat.filter((stat) => entered.stages[stat] === 2)
    const dropped = combat.filter((stat) => entered.stages[stat] === -1)
    expect(fraudCount(opened.state.log)).toBe(1)
    expect(raised).toHaveLength(1)
    expect(dropped).toHaveLength(1)
    expect(raised[0]).not.toBe(dropped[0])
    const before = { ...entered.stages }

    const first = resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    const hurt = activeMon(first.state.player)
    expect(hurt.hp).toBe(18)
    expect(fraudCount(first.state.log)).toBe(2)
    const changed = combat.filter((stat) => hurt.stages[stat] !== before[stat])
    expect(changed.length).toBeGreaterThanOrEqual(2)

    const again = resolveBoth(first.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(again.state.player).hp).toBe(6)
    expect(fraudCount(again.state.log)).toBe(2)

    activeMon(again.state.player).hp = 30
    const healed = resolveBoth(again.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(healed.state.player).hp).toBe(18)
    expect(fraudCount(healed.state.log)).toBe(2)
  })

  it('换上场会再欺诈一次，残血那次不会因此重置', () => {
    const holder = makeMon({
      name: '赛法',
      abilityId: 'fraud',
      hp: 40,
      maxHp: 40,
      stats: { hp: 40, atk: 90, def: 90, spa: 90, spd: 90, spe: 10 },
      moves: [{ id: 'leer', pp: 10, maxPp: 10 }],
    })
    const bench = makeMon({
      name: '替补',
      abilityId: null,
      stats: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const foe = makeMon({
      name: '对面',
      stats: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const opened = openFromSides(
      { party: [holder, bench], active: 0 },
      { party: [foe], active: 0 },
      9,
    )
    expect(fraudCount(opened.state.log)).toBe(1)
    const away = resolveBoth(opened.state, { kind: 'switch', index: 1 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(fraudCount(away.state.log)).toBe(1)
    const back = resolveBoth(away.state, { kind: 'switch', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(fraudCount(back.state.log)).toBe(2)
    expect(activeMon(back.state.player).gambleLowUsed).toBeUndefined()
  })
})
