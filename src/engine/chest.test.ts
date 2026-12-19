import { describe, expect, it } from 'vitest'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function slot(id: string) {
  return { id, pp: 10, maxPp: 10 }
}

function ally(extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '同伴',
    hp: 8,
    maxHp: 40,
    stats: { hp: 40, atk: 40, def: 40, spa: 40, spd: 40, spe: 20 },
    moves: [slot('leer')],
    ...extra,
  })
}

function box(name = '储物箱'): BattleMon {
  return makeMon({
    name,
    abilityId: 'moonwing',
    types: ['shade'],
    hp: 80,
    maxHp: 80,
    moves: [slot('leer')],
  })
}

function foe(level = 20): BattleMon {
  return makeMon({
    name: '攻',
    level,
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 180 },
    moves: [slot('seismic')],
  })
}

describe('月蝶之庇', () => {
  it('替补时挡住致命伤，同伴留 1 并五项能力各加一级，一场只用一次', () => {
    const lead = ally()
    const bench = box()
    const state = makeBattle(lead, foe())
    state.player.party.push(bench)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.hp).toBe(1)
    expect(lead.fainted).toBe(false)
    expect(lead.stages).toMatchObject({ atk: 1, def: 1, spa: 1, spd: 1, spe: 1 })
    expect(bench.benchSaveUsed).toBe(true)
    expect(state.log.some((line) => line.includes('储物箱的月蝶之庇！'))).toBe(true)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.fainted).toBe(true)
    expect(state.log.filter((line) => line.includes('月蝶之庇')).length).toBe(1)
  })

  it('两只储物箱各自挡一次', () => {
    const lead = ally({ hp: 4 })
    const first = box('箱甲')
    const second = box('箱乙')
    const state = makeBattle(lead, foe(10))
    state.player.party.push(first, second)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.hp).toBe(1)
    expect(first.benchSaveUsed).toBe(true)
    expect(second.benchSaveUsed).toBeUndefined()
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.hp).toBe(1)
    expect(second.benchSaveUsed).toBe(true)
    expect(lead.stages.atk).toBe(2)
  })

  it('自己在场时不挡自己，替补的另一只仍然能挡', () => {
    const active = box()
    active.hp = 5
    active.moves = [slot('leer')]
    const bench = box('箱乙')
    const state = makeBattle(
      active,
      makeMon({
        name: '攻',
        level: 50,
        hp: 200,
        maxHp: 200,
        stats: { hp: 200, atk: 200, def: 40, spa: 40, spd: 40, spe: 200 },
        moves: [slot('dragonclaw')],
      }),
    )
    state.player.party.push(bench)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(active.hp).toBe(1)
    expect(active.fainted).toBe(false)
    expect(active.benchSaveUsed).toBeUndefined()
    expect(bench.benchSaveUsed).toBe(true)
  })

  it('倒下的储物箱不能挡', () => {
    const lead = ally()
    const bench = box()
    bench.fainted = true
    bench.hp = 0
    const state = makeBattle(lead, foe())
    state.player.party.push(bench)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.fainted).toBe(true)
    expect(bench.benchSaveUsed).toBeUndefined()
  })

  it('毒和混乱这种间接伤害也会挡', () => {
    const poisoned = ally({ hp: 4, status: 'poison' })
    const bench = box()
    const poisonState = makeBattle(poisoned, foe())
    poisonState.foe.party[0]!.moves = [slot('recover')]
    poisonState.player.party.push(bench)
    resolveBoth(poisonState, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(poisoned.hp).toBe(1)
    expect(poisoned.fainted).toBe(false)
    expect(bench.benchSaveUsed).toBe(true)
    expect(poisonState.log.some((line) => line.includes('毒的伤害'))).toBe(true)

    const dizzy = ally({
      hp: 6,
      maxHp: 80,
      confusion: 3,
      stats: { hp: 80, atk: 200, def: 40, spa: 40, spd: 40, spe: 20 },
    })
    const other = box()
    const confuseState = makeBattle(dizzy, foe())
    confuseState.foe.party[0]!.moves = [slot('recover')]
    confuseState.player.party.push(other)
    resolveBoth(confuseState, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1, 100]))
    expect(dizzy.hp).toBe(1)
    expect(dizzy.fainted).toBe(false)
    expect(other.benchSaveUsed).toBe(true)
    expect(confuseState.log.some((line) => line.includes('攻击了自己'))).toBe(true)
  })

  it('满血硬撑先结算，月蝶不被用掉', () => {
    const lead = makeMon({
      name: '奶瓶里装可乐',
      abilityId: 'nahow',
      hp: 30,
      maxHp: 30,
      stats: { hp: 30, atk: 40, def: 40, spa: 40, spd: 40, spe: 20 },
      moves: [slot('leer')],
    })
    const bench = box()
    const state = makeBattle(lead, foe(40))
    state.player.party.push(bench)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(lead.hp).toBe(1)
    expect(lead.stages.atk).toBe(1)
    expect(bench.benchSaveUsed).toBeUndefined()
    expect(state.log.some((line) => line.includes('挺住了'))).toBe(true)
    expect(state.log.some((line) => line.includes('月蝶之庇'))).toBe(false)
  })
})
