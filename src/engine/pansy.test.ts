import { describe, expect, it } from 'vitest'
import { effectivenessOf } from './effectiveness.ts'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function pansy(moves: { id: string; pp: number }[]): BattleMon {
  return makeMon({
    name: '三色堇',
    abilityId: 'sourceless',
    types: ['fairy', 'gleam'],
    stats: { hp: 120, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
    moves: moves.map((slot) => ({ ...slot, maxPp: slot.pp })),
  })
}

function foe(): BattleMon {
  return makeMon({
    name: '靶',
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
    moves: [{ id: 'recover', pp: 5, maxPp: 5 }],
  })
}

describe('妖精和三色堇', () => {
  it('妖精克制按第六世代接到现有属性上', () => {
    expect(effectivenessOf('fairy', ['dragon']).value).toBe(2)
    expect(effectivenessOf('fairy', ['flame']).value).toBe(0.5)
    expect(effectivenessOf('fairy', ['poison']).value).toBe(0.5)
    expect(effectivenessOf('dragon', ['fairy']).value).toBe(0)
    expect(effectivenessOf('poison', ['fairy']).value).toBe(2)
    expect(effectivenessOf('gleam', ['fairy']).value).toBe(1)
  })

  it('成功出招后再用一个其他技能，扣 PP，且不会连锁', () => {
    const user = pansy([
      { id: 'leer', pp: 5 },
      { id: 'growth', pp: 5 },
      { id: 'sandattack', pp: 5 },
    ])
    const state = makeBattle(user, foe())
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([0], [0.2, 0.2, 0]))
    const actor = state.player.party[0]
    expect(actor?.moves[0]?.pp).toBe(4)
    expect(actor?.moves[1]?.pp).toBe(4)
    expect(actor?.moves[2]?.pp).toBe(5)
    expect(state.log.filter((line) => line.includes('无源之思')).length).toBe(1)
    expect(state.log.some((line) => line.includes('又使出了生长'))).toBe(true)
    expect(actor?.stages.atk).toBe(1)
    expect(state.foe.party[0]?.stages.atk).toBe(0)
  })

  it('追加技能不会选刚用过的那一招', () => {
    const user = pansy([
      { id: 'leer', pp: 5 },
      { id: 'growth', pp: 0 },
      { id: 'sandattack', pp: 5 },
    ])
    const state = makeBattle(user, foe())
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([0], [0.2, 0.2, 0.9]))
    expect(state.player.party[0]?.moves[0]?.pp).toBe(4)
    expect(state.player.party[0]?.moves[2]?.pp).toBe(4)
    expect(state.log.some((line) => line.includes('又使出了泼沙'))).toBe(true)
    expect(state.log.filter((line) => line.includes('无源之思')).length).toBe(1)
  })

  it('没有其他 PP 时不再追加', () => {
    const user = pansy([
      { id: 'leer', pp: 3 },
      { id: 'growth', pp: 0 },
    ])
    const state = makeBattle(user, foe())
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.player.party[0]?.moves[0]?.pp).toBe(2)
    expect(state.log.some((line) => line.includes('无源之思'))).toBe(false)
  })

  it('追加目标按 selfTargetChance：小于 0.5 打自己，否则打对手', () => {
    const self = makeBattle(
      pansy([
        { id: 'leer', pp: 5 },
        { id: 'growth', pp: 5 },
      ]),
      foe(),
    )
    resolveBoth(self, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([0], [0.2, 0.2, 0]))
    expect(self.player.party[0]?.stages.atk).toBe(1)

    const other = makeBattle(
      pansy([
        { id: 'leer', pp: 5 },
        { id: 'growth', pp: 5 },
      ]),
      foe(),
    )
    resolveBoth(other, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([0], [0.2, 0.2, 0.9]))
    expect(other.player.party[0]?.stages.atk).toBe(0)
    expect(other.foe.party[0]?.stages.atk).toBe(1)
    expect(other.log.some((line) => line.includes('无源之思使这招落到了对手身上'))).toBe(true)
  })

  it('先打倒对手就不再追加', () => {
    const user = pansy([
      { id: 'quickattack', pp: 5 },
      { id: 'leer', pp: 5 },
    ])
    const frail = makeMon({
      name: '靶',
      hp: 1,
      maxHp: 40,
      stats: { hp: 40, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
      moves: [{ id: 'sandattack', pp: 5, maxPp: 5 }],
    })
    const state = makeBattle(user, frail)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100]))
    expect(state.foe.party[0]?.fainted).toBe(true)
    expect(state.player.party[0]?.moves[1]?.pp).toBe(5)
    expect(state.log.some((line) => line.includes('无源之思'))).toBe(false)
  })
})
