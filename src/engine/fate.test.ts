import { describe, expect, it } from 'vitest'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function mon(partial: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 100, def: 80, spa: 100, spd: 80, spe: 100 },
    moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    ...partial,
  })
}

describe('天意', () => {
  it('在场时无视速度和先制，先后由硬币决定', () => {
    const slow = mon({
      name: '慢',
      abilityId: 'tianyi',
      stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const fast = mon({
      name: '快',
      stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 300 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    // 两次平手 next，然后 < 0.5 保持传入顺序（玩家先）。再各一次改目标。
    const playerFirst = resolveBoth(
      makeBattle(slow, fast),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      scriptedRng([9, 100], [0.5, 0.5, 0.1, 0.1, 0.9]),
    )
    const firstLog = playerFirst.state.log
    expect(firstLog.some((line) => line.includes('天意无视速度和先制度') && line.includes('慢'))).toBe(true)
    expect(firstLog.findIndex((line) => line.includes('使出了生长'))).toBeLessThan(
      firstLog.findIndex((line) => line.includes('使出了先制')),
    )

    const foeFirst = resolveBoth(
      makeBattle(slow, fast),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      scriptedRng([9, 100], [0.5, 0.5, 0.9, 0.1, 0.1]),
    )
    const secondLog = foeFirst.state.log
    expect(secondLog.some((line) => line.includes('天意无视速度和先制度') && line.includes('快'))).toBe(true)
    expect(secondLog.findIndex((line) => line.includes('使出了先制'))).toBeLessThan(
      secondLog.findIndex((line) => line.includes('使出了生长')),
    )
  })

  it('双方的攻击和自我强化都会被改目标', () => {
    const user = mon({
      name: '患者',
      abilityId: 'tianyi',
      hp: 180,
      maxHp: 180,
      stats: { hp: 180, atk: 120, def: 70, spa: 40, spd: 70, spe: 20 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const other = mon({
      name: '对方',
      hp: 180,
      maxHp: 180,
      stats: { hp: 180, atk: 40, def: 70, spa: 40, spd: 70, spe: 200 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    // 玩家先。先制落到自己（0.1），生长落到对手（0.9）。
    const state = makeBattle(user, other)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100], [0.5, 0.5, 0.1, 0.1, 0.9]))
    expect(state.player.party[0]?.hp).toBeLessThan(180)
    expect(state.foe.party[0]?.hp).toBe(180)
    expect(state.player.party[0]?.stages.atk).toBe(1)
    expect(state.foe.party[0]?.stages.atk).toBe(0)
    expect(state.log.some((line) => line.includes('天意使攻击落到了自己身上'))).toBe(true)
    expect(state.log.some((line) => line.includes('天意使这招落到了对手身上'))).toBe(true)
  })

  it('特性在对手身上时，我方的招式一样会被改目标', () => {
    const user = mon({
      name: '我',
      hp: 160,
      maxHp: 160,
      stats: { hp: 160, atk: 110, def: 60, spa: 20, spd: 60, spe: 50 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const other = mon({
      name: '天意方',
      abilityId: 'tianyi',
      stats: { hp: 200, atk: 20, def: 60, spa: 20, spd: 60, spe: 40 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(user, other)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100], [0.5, 0.5, 0.1, 0.1, 0.1]))
    expect(state.player.party[0]?.hp).toBeLessThan(160)
    expect(state.foe.party[0]?.hp).toBe(200)
    expect(state.log.some((line) => line.includes('天意使攻击落到了自己身上'))).toBe(true)
  })

  it('携带者不在场上时，速度、先制和目标都恢复正常', () => {
    const lead = mon({
      name: '先发',
      hp: 150,
      maxHp: 150,
      stats: { hp: 150, atk: 100, def: 50, spa: 20, spd: 50, spe: 180 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const benched = mon({ name: '候补', abilityId: 'tianyi' })
    const foe = mon({
      name: '慢',
      hp: 150,
      maxHp: 150,
      stats: { hp: 150, atk: 20, def: 50, spa: 20, spd: 50, spe: 10 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(lead, foe)
    state.player.party.push(benched)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100]))
    expect(state.foe.party[0]?.hp).toBeLessThan(150)
    expect(state.player.party[0]?.hp).toBe(150)
    expect(state.log.some((line) => line.includes('天意'))).toBe(false)
    expect(state.log.findIndex((line) => line.includes('使出了先制'))).toBeLessThan(
      state.log.findIndex((line) => line.includes('使出了生长')),
    )
  })

  it('换场仍然先于先制招式', () => {
    const outgoing = mon({
      name: '在场',
      abilityId: 'tianyi',
      stats: { hp: 120, atk: 20, def: 20, spa: 20, spd: 20, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const incoming = mon({
      name: '替补',
      hp: 140,
      maxHp: 140,
      stats: { hp: 140, atk: 20, def: 40, spa: 20, spd: 40, spe: 20 },
    })
    const foe = mon({
      name: '敌',
      hp: 140,
      maxHp: 140,
      stats: { hp: 140, atk: 130, def: 40, spa: 20, spd: 40, spe: 200 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(outgoing, foe)
    state.player.party.push(incoming)
    resolveBoth(state, { kind: 'switch', index: 1 }, { kind: 'move', index: 0 }, scriptedRng([9, 100]))
    const recall = state.log.findIndex((line) => line.includes('回来吧'))
    const strike = state.log.findIndex((line) => line.includes('使出了先制'))
    expect(recall).toBeGreaterThanOrEqual(0)
    expect(recall).toBeLessThan(strike)
    expect(state.player.party[1]?.hp).toBeLessThan(140)
    expect(state.foe.party[0]?.hp).toBe(140)
    expect(state.log.some((line) => line.includes('落到了自己身上'))).toBe(false)
  })
})
