import { describe, expect, it } from 'vitest'
import { makeBattle, makeMon } from './mon.ts'
import { effectiveSpeed, orderActions, type OrderItem } from './order.ts'
import { constantRng, scriptedRng } from './rng.ts'
import { resolveBoth } from './battle.ts'
import { zeroStages } from './model.ts'

function item(partial: Partial<OrderItem> & Pick<OrderItem, 'side' | 'speed'>): OrderItem {
  return {
    kind: 'move',
    index: 0,
    priority: 0,
    ...partial,
  }
}

describe('回合顺序', () => {
  it('先制度高于速度', () => {
    const rng = constantRng(0.2)
    const ordered = orderActions(
      [
        item({ side: 'foe', speed: 300, priority: 0 }),
        item({ side: 'player', speed: 10, priority: 1 }),
      ],
      rng,
    )
    expect(ordered.map((entry) => entry.side)).toEqual(['player', 'foe'])
  })

  it('先制度相同则速度快的先动', () => {
    const ordered = orderActions(
      [
        item({ side: 'player', speed: 40 }),
        item({ side: 'foe', speed: 90 }),
      ],
      constantRng(0.2),
    )
    expect(ordered.map((entry) => entry.side)).toEqual(['foe', 'player'])
  })

  it('换场先于任何招式，包括高先制', () => {
    const ordered = orderActions(
      [
        item({ side: 'foe', speed: 10, priority: 5, kind: 'move' }),
        item({ side: 'player', speed: 20, priority: 0, kind: 'switch' }),
      ],
      constantRng(0.2),
    )
    expect(ordered.map((entry) => entry.kind)).toEqual(['switch', 'move'])
  })

  it('速度相同就看随机平手键，每回合重掷', () => {
    const same = [
      item({ side: 'player', speed: 80 }),
      item({ side: 'foe', speed: 80 }),
    ]
    const foeFirst = orderActions(same, scriptedRng([]))
    // scriptedRng.next() 恒为 0.5，平手键相同，排序稳定在原顺序
    expect(foeFirst.map((entry) => entry.side)).toEqual(['player', 'foe'])

    let call = 0
    const rng = {
      next: () => {
        call += 1
        return call === 1 ? 0.9 : 0.1
      },
      int: () => 1,
      chance: () => false,
      pick: <T>(items: readonly T[]) => items[0] as T,
    }
    const ordered = orderActions(same, rng)
    expect(ordered.map((entry) => entry.side)).toEqual(['foe', 'player'])
  })

  it('麻痹把速度砍到 1/4，并因此改写出手顺序', () => {
    const speedy = makeMon({
      name: '快',
      stats: { hp: 80, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 },
      status: 'paralysis',
    })
    expect(effectiveSpeed(speedy)).toBe(50)
    const boosted = makeMon({
      stats: { hp: 80, atk: 100, def: 100, spa: 100, spd: 100, spe: 80 },
      stages: { ...zeroStages(), spe: 2 },
    })
    expect(effectiveSpeed(boosted)).toBe(160)
    const paralyzedBoost = makeMon({
      stats: { hp: 80, atk: 100, def: 100, spa: 100, spd: 100, spe: 80 },
      stages: { ...zeroStages(), spe: 2 },
      status: 'paralysis',
    })
    expect(effectiveSpeed(paralyzedBoost)).toBe(40)

    const player = makeMon({
      name: '甲',
      stats: { hp: 120, atk: 50, def: 50, spa: 50, spd: 50, spe: 60 },
      moves: [{ id: 'growth', pp: 20, maxPp: 20 }],
    })
    const foe = makeMon({
      name: '乙',
      stats: { hp: 120, atk: 50, def: 50, spa: 50, spd: 50, spe: 200 },
      status: 'paralysis',
      moves: [{ id: 'growth', pp: 20, maxPp: 20 }],
    })
    const result = resolveBoth(
      makeBattle(player, foe),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      constantRng(0.5),
    )
    const used = result.state.log.filter((line) => line.includes('使出了'))
    expect(used[0]).toContain('甲')
    expect(used[1]).toContain('乙')
  })

  it('实战里先制会抢在更快的对手前面', () => {
    const player = makeMon({
      name: '慢',
      stats: { hp: 200, atk: 80, def: 80, spa: 80, spd: 80, spe: 20 },
      moves: [{ id: 'quickattack', pp: 30, maxPp: 30 }],
    })
    const foe = makeMon({
      name: '快',
      stats: { hp: 200, atk: 80, def: 80, spa: 80, spd: 80, spe: 200 },
      moves: [{ id: 'growth', pp: 20, maxPp: 20 }],
    })
    const result = resolveBoth(
      makeBattle(player, foe),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      constantRng(0.5),
    )
    const lines = result.state.log
    expect(lines.findIndex((line) => line.includes('先制'))).toBeLessThan(
      lines.findIndex((line) => line.includes('生长')),
    )
  })
})
