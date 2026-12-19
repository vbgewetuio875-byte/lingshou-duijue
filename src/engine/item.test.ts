import { describe, expect, it } from 'vitest'
import { pokeRoundDiv } from './damage.ts'
import { maxHpOf } from './exp.ts'
import { boostForType } from './items.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng } from './rng.ts'
import { resolveBoth, resolveTurn } from './battle.ts'
import { applyBagItem, startRun } from './campaign.ts'

describe('道具', () => {
  it('伤药、复活、治异常、PP 和糖果按说明生效', () => {
    const run = startRun('包', 'fox', 1)
    const mon = run.party[0]
    if (!mon) throw new Error('没有灵兽')
    const hurt = { ...run, party: [{ ...mon, hp: 1 }] }
    const healed = applyBagItem(hurt, 'potion', mon.uid)
    expect(healed.run.party[0]?.hp).toBe(maxHpOf(mon))
    expect(healed.run.bag.some((stack) => stack.id === 'potion')).toBe(false)

    const fainted = { ...run, bag: [{ id: 'revive', count: 1 }], party: [{ ...mon, hp: 0 }] }
    const revived = applyBagItem(fainted, 'revive', mon.uid)
    expect(revived.run.party[0]?.hp).toBe(Math.floor(maxHpOf(mon) / 2))

    const sick = { ...run, bag: [{ id: 'antidote', count: 1 }], party: [{ ...mon, status: 'burn' as const }] }
    expect(applyBagItem(sick, 'antidote', mon.uid).run.party[0]?.status).toBeNull()

    const tired = {
      ...run,
      bag: [{ id: 'ether', count: 1 }],
      party: [{ ...mon, moves: mon.moves.map((slot) => ({ ...slot, pp: 0 })) }],
    }
    expect(applyBagItem(tired, 'ether', mon.uid).run.party[0]?.moves.every((slot) => slot.pp === 10)).toBe(true)

    const candy = applyBagItem({ ...run, bag: [{ id: 'candy', count: 1 }] }, 'candy', mon.uid)
    expect(candy.run.party[0]?.level).toBe(2)
    expect(candy.run.party[0]?.moves).toHaveLength(3)
  })

  it('战斗里用药占用本回合，满体力不能用', () => {
    const player = makeMon({ name: '自己', hp: 20, maxHp: 80, moves: [{ id: 'leer', pp: 10, maxPp: 10 }] })
    const foe = makeMon({ name: '对面', moves: [{ id: 'leer', pp: 10, maxPp: 10 }] })
    const state = makeBattle(player, foe, 3)
    const result = resolveBoth(
      state,
      { kind: 'item', itemId: 'potion', target: 0 },
      { kind: 'move', index: 0 },
      constantRng(0.5),
    )
    expect(result.state.player.party[0]?.hp).toBe(40)
    const healAt = result.state.log.findIndex((line) => line.includes('恢复了'))
    const leerAt = result.state.log.findIndex((line) => line.includes('对面'))
    expect(healAt).toBeGreaterThanOrEqual(0)
    expect(leerAt).toBeGreaterThan(healAt)

    const full = makeBattle(makeMon(), makeMon({ moves: [{ id: 'leer', pp: 5, maxPp: 5 }] }), 1)
    expect(resolveTurn(full, { kind: 'item', itemId: 'potion', target: 0 }).frames).toEqual([])
  })

  it('属性遗物按百分比加到伤害上', () => {
    const boost = boostForType(['relic-flame'], 'flame')
    expect(boost).toBeTruthy()
    expect(pokeRoundDiv(100, boost?.num ?? 1, boost?.den ?? 1)).toBe(110)

    const foe = makeMon({
      hp: 300,
      maxHp: 300,
      stats: { hp: 300, atk: 1, def: 40, spa: 1, spd: 40, spe: 1 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const plain = makeMon({
      types: ['flame'],
      stats: { hp: 80, atk: 40, def: 40, spa: 80, spd: 40, spe: 80 },
      moves: [{ id: 'ember', pp: 10, maxPp: 10 }],
    })
    const boosted = makeMon({
      ...plain,
      typeBoosts: { flame: { num: 11, den: 10 } },
    })
    const normal = resolveBoth(makeBattle(plain, structuredClone(foe), 1), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    const stronger = resolveBoth(makeBattle(boosted, structuredClone(foe), 1), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    expect(damageOf(stronger.state.log)).toBeGreaterThan(damageOf(normal.state.log))
  })
})

function damageOf(log: string[]): number {
  const line = log.find((entry) => entry.includes('受到了'))
  const matched = line?.match(/受到了 (\d+) 点/)
  return Number(matched?.[1] ?? 0)
}
