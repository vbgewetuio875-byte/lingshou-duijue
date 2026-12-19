import { describe, expect, it } from 'vitest'
import { collectionRules, gachaRules } from '../../data/collection.ts'
import { monFromSpecies } from './mon.ts'
import { speciesById } from '../../data/pets.ts'
import {
  canStartWith,
  drawPets,
  enhanceCost,
  enhanceStat,
  grantRecruit,
  nextSlotCost,
  pointsForClear,
  baseTotal,
  tierForTotal,
  tierOf,
  unlockStartSlot,
  zeroBonus,
} from './collection.ts'
import { givePet } from './campaign.ts'
import { startRun } from './campaign.ts'
import { statsFor } from './exp.ts'
import type { Rng } from './rng.ts'
import { decodeSlot, emptySlot, storeRun } from './save.ts'

function rngOf(nextValues: number[], pickIndex = 0): Rng {
  let index = 0
  return {
    next() {
      const value = nextValues[index] ?? 0
      index += 1
      return value
    },
    int(min) {
      return min + pickIndex
    },
    chance() {
      return true
    },
    pick(items) {
      return items[Math.min(pickIndex, items.length - 1)]!
    },
  }
}

describe('点数、抽卡和强化', () => {
  it('按通关数和里程碑发点数，重复结算不加', () => {
    expect(pointsForClear(0).total).toBe(0)
    expect(pointsForClear(4).total).toBe(40)
    expect(pointsForClear(5).total).toBe(80)
    expect(pointsForClear(10).total).toBe(240)

    const ended = startRun('终', 'fox', 2)
    ended.status = 'ended'
    ended.cleared = 10
    const once = storeRun(emptySlot(), { ...ended, status: 'active' }, ended)
    expect(once.meta.points).toBe(240)
    expect(once.meta.lastAward?.points).toBe(240)
    expect(storeRun(once, ended, ended).meta.points).toBe(240)
  })

  it('抽卡按档位、保底和重复退点', () => {
    const owned = [{ speciesId: 'fox', bonus: zeroBonus() }]
    const common = drawPets({ points: 100, pity: 0, owned }, 1, rngOf([0]))
    expect(common.cards[0]?.tierId).toBe('common')
    expect(common.state.pity).toBe(1)
    expect(tierOf('tianshen').id).toBe('legend')
    expect(tierOf('pansy').name).toBe('绝品')
    expect(tierForTotal(baseTotal('pansy')).id).toBe('rare')
    expect(tierOf('fuwang').id).toBe('legend')
    expect(tierOf('cola').id).toBe('legend')
    expect(tierOf('chest').id).toBe('legend')
    expect(tierOf('fox').id).toBe(tierForTotal(baseTotal('fox')).id)
    expect(tierOf('moth').id).toBe(tierForTotal(baseTotal('moth')).id)
    expect(speciesById('moth')?.userDesigned).toBeUndefined()

    const pity = drawPets({ points: gachaRules.cost, pity: gachaRules.pity - 1, owned }, 1, rngOf([0]))
    expect(pity.cards[0]?.tierId).toBe('legend')
    expect(pity.state.pity).toBe(0)

    const again = drawPets(
      { points: 100, pity: gachaRules.pity - 1, owned: pity.state.owned },
      1,
      rngOf([0], 0),
    )
    expect(again.cards[0]?.duplicate).toBe(true)
    expect(again.cards[0]?.refund).toBe(Math.floor(gachaRules.cost * gachaRules.duplicateRefund))
    expect(again.state.owned).toHaveLength(pity.state.owned.length)

    const poor = drawPets({ points: 10, pity: 0, owned }, 10, rngOf([0]))
    expect(poor.error).toBe('点数不够。')
    const ten = drawPets({ points: gachaRules.tenCost, pity: 0, owned }, 10, rngOf([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))
    expect(ten.cards).toHaveLength(10)
    expect(ten.state.points).toBeLessThan(gachaRules.tenCost)
  })

  it('开局只能带已经拥有的宠物', () => {
    const owned = [{ speciesId: 'gugu', bonus: zeroBonus() }]
    expect(canStartWith(owned, 'gugu')).toBe(true)
    expect(canStartWith(owned, 'fox')).toBe(false)
    expect(() => startRun('再来', 'fox', 1, owned)).toThrow(/还没有/)
    expect(startRun('再来', 'gugu', 1, owned).party[0]?.speciesId).toBe('gugu')
    expect(collectionRules.recruitBecomesOwned).toBe(false)
    expect(grantRecruit(owned, 'fox')).toEqual(owned.map((pet) => ({ ...pet, bonus: { ...pet.bonus } })))
    expect(grantRecruit(owned, 'fox', true).some((pet) => pet.speciesId === 'fox')).toBe(true)
  })

  it('种族值强化花费随当前值上涨，并且停在 150', () => {
    const fox = speciesById('fox')
    if (!fox) throw new Error('没有焰尾狐')
    expect(enhanceCost(fox.base.hp)).toBe(4 + fox.base.hp)
    const state = {
      points: 500,
      pity: 0,
      owned: [{ speciesId: 'fox', bonus: zeroBonus() }],
    }
    const once = enhanceStat(state, 'fox', 'hp')
    expect(once.ok).toBe(true)
    expect(once.state.owned[0]?.bonus.hp).toBe(1)
    expect(once.state.points).toBe(500 - enhanceCost(fox.base.hp))
    expect(statsFor('fox', 50, once.state.owned[0]?.bonus).hp).toBeGreaterThan(statsFor('fox', 50).hp)
    expect(monFromSpecies(fox, 1).hp).toBe(statsFor('fox', 1).hp)

    const capped = enhanceStat(
      { points: 99999, pity: 0, owned: [{ speciesId: 'fox', bonus: { ...zeroBonus(), hp: 150 - fox.base.hp } }] },
      'fox',
      'hp',
    )
    expect(capped.ok).toBe(false)
    expect(capped.state.owned[0]?.bonus.hp).toBe(150 - fox.base.hp)
  })

  it('旧档没有图鉴时，把开局那只当成已拥有', () => {
    const run = startRun('旧', 'deer', 4)
    const decoded = decodeSlot(JSON.stringify({ version: 1, name: '旧', meta: { bestStage: 3, runs: 1 }, run }))
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.file.meta.owned.map((pet) => pet.speciesId)).toEqual(['deer'])
    expect(decoded.file.meta.points).toBe(0)
    expect(decoded.file.meta.startSlots).toBe(1)
    expect(decoded.file.version).toBe(2)
  })

  it('出战位按 200、400…加价，满 6 个就不能再扩，点数不够会拒绝', () => {
    expect([1, 2, 3, 4, 5].map((slots) => nextSlotCost(slots))).toEqual([200, 400, 600, 800, 1000])
    expect(nextSlotCost(6)).toBeNull()
    let points = 3000
    let slots = 1
    const paid: number[] = []
    while (nextSlotCost(slots) !== null) {
      const result = unlockStartSlot(points, slots)
      expect(result.ok).toBe(true)
      paid.push(result.cost)
      points = result.points
      slots = result.slots
    }
    expect(paid).toEqual([200, 400, 600, 800, 1000])
    expect(points).toBe(0)
    expect(slots).toBe(6)
    expect(unlockStartSlot(9999, 6).ok).toBe(false)
    const poor = unlockStartSlot(199, 1)
    expect(poor.ok).toBe(false)
    expect(poor.points).toBe(199)
    expect(poor.slots).toBe(1)
  })

  it('开局人数不能超过出战位，局内招募仍然可以到 6 只', () => {
    const owned = ['fox', 'koi', 'deer'].map((speciesId) => ({ speciesId, bonus: zeroBonus() }))
    expect(() => startRun('队', ['fox', 'koi'], 1, owned, 1)).toThrow(/出战位/)
    expect(() => startRun('队', ['fox', 'fox'], 1, owned, 2)).toThrow(/重复/)
    const run = startRun('队', ['fox', 'koi'], 1, owned, 2)
    expect(run.party.map((mon) => mon.speciesId)).toEqual(['fox', 'koi'])
    let filled = run
    for (const id of ['deer', 'bird', 'boulder', 'cat']) {
      filled = givePet(filled, id, 1, null).run
    }
    expect(filled.party).toHaveLength(6)
    expect(givePet(filled, 'moth', 1, null).needsReplace).toBe(true)
  })
})
