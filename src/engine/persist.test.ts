import { describe, expect, it } from 'vitest'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { stageOf } from './model.ts'
import { scriptedRng } from './rng.ts'
import { resolveInterrupt } from './status.ts'
import type { BattleMon } from './model.ts'

const lockLine = '一坏辈坏！古古坏留下的负面效果没有消失！'

function gugu(): BattleMon {
  return makeMon({
    name: '古古坏',
    abilityId: 'yihuai',
    types: ['tide', 'poison'],
    stats: { hp: 200, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
    moves: [{ id: 'leer', pp: 30, maxPp: 30 }],
  })
}

function victim(partial: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '靶',
    types: ['tide'],
    hp: 180,
    maxHp: 180,
    stats: { hp: 180, atk: 40, def: 80, spa: 40, spd: 80, spe: 20 },
    ...partial,
  })
}

describe('一坏辈坏', () => {
  it('锁住的能力下降换下场再上来还在', () => {
    const foe = victim({ moves: [{ id: 'growth', pp: 10, maxPp: 10 }] })
    const bench = victim({ name: '替补', moves: [{ id: 'growth', pp: 10, maxPp: 10 }] })
    const user = gugu()
    user.moves.push({ id: 'growth', pp: 10, maxPp: 10 })
    const state = makeBattle(user, foe)
    state.foe.party.push(bench)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(stageOf(state.foe.party[0]!, 'def')).toBe(-1)

    resolveBoth(state, { kind: 'move', index: 1 }, { kind: 'switch', index: 1 }, scriptedRng([]))
    const benched = state.foe.party[0]
    expect(benched?.stages.def).toBe(0)
    expect(stageOf(benched!, 'def')).toBe(-1)
    expect(state.log).toContain(lockLine)

    resolveBoth(state, { kind: 'move', index: 1 }, { kind: 'switch', index: 0 }, scriptedRng([]))
    expect(stageOf(state.foe.party[0]!, 'def')).toBe(-1)
  })

  it('锁住的能力下降扛得住黑雾', () => {
    const foe = victim({ moves: [{ id: 'haze', pp: 10, maxPp: 10 }] })
    const state = makeBattle(gugu(), foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(stageOf(state.foe.party[0]!, 'def')).toBe(-1)
    expect(state.log).toContain(lockLine)
  })

  it('锁住的异常状态扛得住清新', () => {
    const user = gugu()
    user.moves = [{ id: 'poisonsting', pp: 10, maxPp: 10 }]
    const foe = victim({ moves: [{ id: 'refresh', pp: 10, maxPp: 10 }] })
    const state = makeBattle(user, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.foe.party[0]?.status).toBe('toxic')
    expect(state.foe.party[0]?.debuffLock?.status).toBe(true)
    expect(state.log).toContain(lockLine)
  })

  it('别人造成的下降和中毒仍会被清掉', () => {
    const user = gugu()
    user.abilityId = null
    user.moves = [{ id: 'leer', pp: 10, maxPp: 10 }]
    const foe = victim({ moves: [{ id: 'haze', pp: 10, maxPp: 10 }] })
    const dropped = makeBattle(user, foe)
    resolveBoth(dropped, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(stageOf(dropped.foe.party[0]!, 'def')).toBe(0)
    expect(dropped.log.some((line) => line.includes('一坏辈坏'))).toBe(false)

    const poisoner = makeMon({
      name: '别人',
      types: ['poison'],
      stats: { hp: 120, atk: 40, def: 40, spa: 40, spd: 40, spe: 180 },
      moves: [{ id: 'poisonsting', pp: 10, maxPp: 10 }],
    })
    const cured = victim({ moves: [{ id: 'refresh', pp: 10, maxPp: 10 }] })
    const poisoned = makeBattle(poisoner, cured)
    resolveBoth(poisoned, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(poisoned.foe.party[0]?.status).toBeNull()
    expect(poisoned.log.some((line) => line.includes('一坏辈坏'))).toBe(false)
  })

  it('锁住的混乱和睡眠仍会按自己的回合自然结束', () => {
    const user = gugu()
    user.moves = [{ id: 'confuseray', pp: 10, maxPp: 10 }]
    const foe = victim({
      stats: { hp: 180, atk: 40, def: 80, spa: 40, spd: 80, spe: 300 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(user, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([2]))
    const confused = state.foe.party[0]!
    expect(confused.debuffLock?.confusion).toBe(true)
    confused.confusion = 1
    const woke = resolveInterrupt(confused, scriptedRng([]))
    expect(woke.canMove).toBe(true)
    expect(confused.confusion).toBe(0)
    expect(confused.debuffLock?.confusion).toBe(false)

    const sleeper = victim()
    sleeper.status = 'sleep'
    sleeper.statusCounter = 1
    sleeper.debuffLock = {
      abilityName: '一坏辈坏',
      sourceName: '古古坏',
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 },
      status: true,
      confusion: false,
    }
    const awake = resolveInterrupt(sleeper, scriptedRng([]))
    expect(awake.canMove).toBe(true)
    expect(sleeper.status).toBeNull()
    expect(sleeper.debuffLock?.status).toBe(false)
  })
})
