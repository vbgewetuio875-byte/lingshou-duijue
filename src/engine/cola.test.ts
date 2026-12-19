import { describe, expect, it } from 'vitest'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function slot(id: string) {
  return { id, pp: 10, maxPp: 10 }
}

function bottle(extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '奶瓶里装可乐',
    abilityId: 'nahow',
    types: ['plain'],
    hp: 30,
    maxHp: 30,
    stats: { hp: 30, atk: 80, def: 90, spa: 80, spd: 90, spe: 20 },
    moves: [slot('leer')],
    ...extra,
  })
}

function striker(level: number, move = 'seismic'): BattleMon {
  return makeMon({
    name: '攻',
    level,
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 160, def: 40, spa: 40, spd: 40, spe: 180 },
    moves: [slot(move)],
  })
}

function hit(player: BattleMon, foe: BattleMon, ints: number[] = [], next: number[] = []) {
  const state = makeBattle(player, foe)
  const rng = ints.length > 0 || next.length > 0 ? scriptedRng(ints, next) : constantRng(0.5)
  resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, rng)
  return state
}

describe('能奈我何', () => {
  it('满血时致命的直接伤害留 1 点，并因为掉到三分之一以下而加攻', () => {
    const state = hit(bottle(), striker(40))
    const mon = state.player.party[0]
    expect(mon?.hp).toBe(1)
    expect(mon?.fainted).toBe(false)
    expect(mon?.stages.atk).toBe(1)
    expect(mon?.stages.spa).toBe(1)
    expect(state.log.some((line) => line.includes('能奈我何！挺住了'))).toBe(true)
    expect(state.log.some((line) => line.includes('攻击提高了'))).toBe(true)
    expect(state.log.some((line) => line.includes('特攻提高了'))).toBe(true)
  })

  it('不满血时致命伤会打倒，硬撑不会发动', () => {
    const state = hit(bottle({ hp: 12 }), striker(40))
    expect(state.player.party[0]?.fainted).toBe(true)
    expect(state.player.party[0]?.stages.atk).toBe(0)
    expect(state.log.some((line) => line.includes('挺住了'))).toBe(false)
  })

  it('再次满血后还能硬撑', () => {
    const mon = bottle()
    const foe = striker(40)
    const state = makeBattle(mon, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mon.hp).toBe(1)
    mon.hp = mon.maxHp
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mon.hp).toBe(1)
    expect(mon.fainted).toBe(false)
    expect(mon.stages.atk).toBe(2)
  })

  it('掉到三分之一以下只在穿过那条线时加一次，回复后再掉可以再加', () => {
    const mon = bottle({ hp: 15 })
    const foe = striker(6)
    const state = makeBattle(mon, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mon.hp).toBe(9)
    expect(mon.stages.atk).toBe(1)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mon.hp).toBe(3)
    expect(mon.stages.atk).toBe(1)
    mon.hp = 20
    foe.level = 12
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mon.hp).toBe(8)
    expect(mon.stages.atk).toBe(2)
    expect(mon.stages.spa).toBe(2)
  })

  it('打到自己身上的直接伤害也能硬撑', () => {
    const mon = bottle({
      level: 40,
      hp: 20,
      maxHp: 20,
      moves: [slot('seismic')],
      stats: { hp: 20, atk: 40, def: 40, spa: 40, spd: 40, spe: 200 },
    })
    const foe = makeMon({
      name: '天',
      abilityId: 'tianyi',
      hp: 200,
      maxHp: 200,
      stats: { hp: 200, atk: 10, def: 40, spa: 10, spd: 40, spe: 10 },
      moves: [slot('leer')],
    })
    const state = hit(mon, foe, [], [0.5, 0.5, 0, 0.1])
    expect(state.log.some((line) => line.includes('落到了自己身上'))).toBe(true)
    expect(state.player.party[0]?.hp).toBe(1)
    expect(state.player.party[0]?.fainted).toBe(false)
    expect(state.log.some((line) => line.includes('挺住了'))).toBe(true)
  })

  it('连续攻击只有满血的第一下能硬撑', () => {
    const mon = bottle({ hp: 8, maxHp: 8, stats: { hp: 8, atk: 40, def: 20, spa: 40, spd: 20, spe: 10 } })
    const foe = striker(50, 'furyswipes')
    const state = hit(mon, foe, [1, 1, 9, 100, 9, 100])
    expect(state.player.party[0]?.fainted).toBe(true)
    expect(state.log.filter((line) => line.includes('挺住了')).length).toBe(1)
  })
})
