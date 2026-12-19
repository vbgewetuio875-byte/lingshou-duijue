import { describe, expect, it } from 'vitest'
import { effectivenessOf } from './effectiveness.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { activeMon } from './model.ts'
import { makeBattle, makeMon } from './mon.ts'
import { scriptedRng } from './rng.ts'
import type { BattleMon, BattleState } from './model.ts'

function slot(id: string, pp = 8) {
  return { id, pp, maxPp: pp }
}

function omiko(extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '大日女之御巫',
    abilityId: 'reflect',
    types: ['steel'],
    hp: 80,
    maxHp: 80,
    stats: { hp: 80, atk: 90, def: 90, spa: 90, spd: 90, spe: 40 },
    moves: [slot('leer')],
    ...extra,
  })
}

function striker(level: number, hp = 100): BattleMon {
  return makeMon({
    name: '攻',
    level,
    hp,
    maxHp: hp,
    stats: { hp, atk: 100, def: 80, spa: 80, spd: 80, spe: 200 },
    moves: [slot('seismic')],
  })
}

function quiet(): BattleMon {
  return makeMon({
    name: '静',
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
    moves: [slot('leer')],
  })
}

function play(state: BattleState, playerMove: number, foeMove: number, ints: number[] = [], next: number[] = []) {
  resolveBoth(
    state,
    { kind: 'move', index: playerMove },
    { kind: 'move', index: foeMove },
    scriptedRng(ints, next),
  )
}

describe('钢和反射', () => {
  it('钢的攻防克制，包括毒免疫', () => {
    expect(effectivenessOf('steel', ['stone']).value).toBe(2)
    expect(effectivenessOf('steel', ['frost']).value).toBe(2)
    expect(effectivenessOf('steel', ['fairy']).value).toBe(2)
    expect(effectivenessOf('steel', ['flame']).value).toBe(0.5)
    expect(effectivenessOf('steel', ['tide']).value).toBe(0.5)
    expect(effectivenessOf('steel', ['spark']).value).toBe(0.5)
    expect(effectivenessOf('steel', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('plain', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('gale', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('stone', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('gleam', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('leaf', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('dragon', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('frost', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('fairy', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('flame', ['steel']).value).toBe(2)
    expect(effectivenessOf('poison', ['steel']).value).toBe(0)
    expect(effectivenessOf('tide', ['steel']).value).toBe(1)
  })

  it('钢不会陷入中毒或剧毒，上场时会治好', () => {
    const powder = makeMon({
      name: '粉',
      stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
      moves: [slot('poisonpowder')],
    })
    const poisoned = makeBattle(omiko(), powder)
    play(poisoned, 0, 0, [1])
    expect(poisoned.player.party[0]?.status).toBeNull()
    expect(poisoned.log.some((line) => line.includes('钢属性'))).toBe(true)

    const toxin = makeBattle(
      omiko(),
      makeMon({
        name: '毒',
        stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
        moves: [slot('toxic')],
      }),
    )
    play(toxin, 0, 0, [1])
    expect(toxin.player.party[0]?.status).toBeNull()
    expect(toxin.log.some((line) => line.includes('钢属性'))).toBe(true)

    const needle = makeBattle(
      omiko({
        stats: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
        moves: [slot('tackle')],
      }),
      makeMon({
        name: '钢',
        types: ['steel'],
        stats: { hp: 200, atk: 10, def: 40, spa: 10, spd: 40, spe: 10 },
        moves: [slot('leer')],
      }),
    )
    needle.relics = ['needle']
    play(needle, 0, 0, [9, 90, 1])
    expect(needle.foe.party[0]?.status).toBeNull()
    expect(needle.log.some((line) => line.includes('钢属性'))).toBe(true)

    const sick = omiko({ status: 'toxic', statusCounter: 2 })
    const opened = openFromSides({ party: [sick], active: 0 }, { party: [quiet()], active: 0 }, 3)
    expect(activeMon(opened.state.player).status).toBeNull()
    expect(opened.state.log.some((line) => line.includes('治好了剧毒'))).toBe(true)
  })

  it('活下来时回复等量体力，并打回一半，一场只发动一次', () => {
    const holder = omiko({ hp: 50 })
    const foe = striker(20)
    const state = makeBattle(holder, foe)
    play(state, 0, 0)
    expect(state.player.party[0]?.hp).toBe(50)
    expect(state.foe.party[0]?.hp).toBe(90)
    expect(state.player.party[0]?.reflectUsed).toBe(true)
    expect(state.log.some((line) => line.includes('大日女之御巫的反射！'))).toBe(true)
    expect(state.log.some((line) => line.includes('恢复了 20 点体力'))).toBe(true)
    expect(state.log.some((line) => line.includes('反射的 10 点伤害'))).toBe(true)
    play(state, 0, 0)
    expect(state.player.party[0]?.hp).toBe(30)
    expect(state.foe.party[0]?.hp).toBe(90)
    expect(state.log.filter((line) => line.includes('的反射！')).length).toBe(1)
  })

  it('伤害为 1 时反射至少 1 点', () => {
    const state = makeBattle(omiko({ hp: 40 }), striker(1))
    play(state, 0, 0)
    expect(state.player.party[0]?.hp).toBe(40)
    expect(state.foe.party[0]?.hp).toBe(99)
    expect(state.log.some((line) => line.includes('恢复了 1 点体力'))).toBe(true)
    expect(state.log.some((line) => line.includes('反射的 1 点伤害'))).toBe(true)
  })

  it('被这一下打倒时不发动', () => {
    const state = makeBattle(omiko({ hp: 10 }), striker(20))
    play(state, 0, 0)
    expect(state.player.party[0]?.fainted).toBe(true)
    expect(state.player.party[0]?.hp).toBe(0)
    expect(state.player.party[0]?.reflectUsed).toBeUndefined()
    expect(state.foe.party[0]?.hp).toBe(100)
    expect(state.log.some((line) => line.includes('反射'))).toBe(false)
  })

  it('反射伤害可以打倒攻击方', () => {
    const state = makeBattle(omiko({ hp: 40 }), striker(20, 8))
    play(state, 0, 0)
    expect(state.player.party[0]?.hp).toBe(40)
    expect(state.foe.party[0]?.fainted).toBe(true)
    expect(state.foe.party[0]?.hp).toBe(0)
  })

  it('连续攻击只在活下来的第一下发动', () => {
    const holder = omiko({ hp: 200, maxHp: 200, stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })
    const foe = makeMon({
      name: '斩',
      stats: { hp: 120, atk: 100, def: 80, spa: 40, spd: 80, spe: 180 },
      moves: [slot('furyswipes')],
    })
    const state = makeBattle(holder, foe)
    play(state, 0, 0, [1, 1, 9, 100, 9, 100])
    expect(state.log.filter((line) => line.includes('的反射！')).length).toBe(1)
    expect(state.log.some((line) => line.includes('击中了 2 次'))).toBe(true)
    expect(state.player.party[0]?.reflectUsed).toBe(true)
    expect(state.foe.party[0]?.hp).toBeLessThan(120)
  })

  it('中毒、反作用和混乱自伤不发动', () => {
    const poisoned = omiko({ status: 'poison' })
    const poisonState = makeBattle(poisoned, quiet())
    play(poisonState, 0, 0)
    expect(poisonState.player.party[0]?.hp).toBe(70)
    expect(poisonState.player.party[0]?.reflectUsed).toBeUndefined()
    expect(poisonState.log.some((line) => line.includes('毒的伤害'))).toBe(true)
    expect(poisonState.log.some((line) => line.includes('反射'))).toBe(false)

    const recoiler = omiko({
      stats: { hp: 160, atk: 100, def: 90, spa: 90, spd: 90, spe: 200 },
      hp: 160,
      maxHp: 160,
      moves: [slot('takedown')],
    })
    const recoilState = makeBattle(recoiler, quiet())
    play(recoilState, 0, 0, [1, 9, 100])
    expect(recoilState.player.party[0]?.hp).toBeLessThan(160)
    expect(recoilState.player.party[0]?.reflectUsed).toBeUndefined()
    expect(recoilState.log.some((line) => line.includes('反作用力'))).toBe(true)
    expect(recoilState.log.some((line) => line.includes('反射'))).toBe(false)

    const dizzy = omiko({ confusion: 2, hp: 160, maxHp: 160 })
    const confuseState = makeBattle(dizzy, quiet())
    play(confuseState, 0, 0, [1, 100])
    expect(confuseState.player.party[0]?.hp).toBeLessThan(160)
    expect(confuseState.player.party[0]?.reflectUsed).toBeUndefined()
    expect(confuseState.log.some((line) => line.includes('攻击了自己'))).toBe(true)
    expect(confuseState.log.some((line) => line.includes('反射'))).toBe(false)
  })

  it('招式被改到自己身上时不发动', () => {
    const holder = omiko({
      level: 20,
      moves: [slot('seismic')],
    })
    const fate = makeMon({
      name: '天',
      abilityId: 'tianyi',
      stats: { hp: 200, atk: 10, def: 80, spa: 10, spd: 80, spe: 200 },
      moves: [slot('leer')],
    })
    const state = makeBattle(holder, fate)
    play(state, 0, 0, [], [0.5, 0.5, 0, 0.1])
    expect(state.log.some((line) => line.includes('落到了自己身上'))).toBe(true)
    expect(state.player.party[0]?.hp).toBe(60)
    expect(state.player.party[0]?.reflectUsed).toBeUndefined()
    expect(state.log.some((line) => line.includes('反射'))).toBe(false)
  })

  it('换下场再回来，这一场仍然只发动过一次', () => {
    const holder = omiko()
    const ally = makeMon({
      name: '替补',
      hp: 80,
      maxHp: 80,
      moves: [slot('leer')],
    })
    const foe = striker(20)
    const state = makeBattle(holder, foe)
    state.player.party.push(ally)
    play(state, 0, 0)
    expect(holder.reflectUsed).toBe(true)
    expect(holder.hp).toBe(80)
    expect(foe.hp).toBe(90)
    resolveBoth(state, { kind: 'switch', index: 1 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(holder.reflectUsed).toBe(true)
    expect(state.player.active).toBe(1)
    resolveBoth(state, { kind: 'switch', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.player.active).toBe(0)
    expect(holder.hp).toBe(60)
    expect(foe.hp).toBe(90)
    expect(state.log.filter((line) => line.includes('的反射！')).length).toBe(1)
  })
})
