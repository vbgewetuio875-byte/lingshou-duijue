import { describe, expect, it } from 'vitest'
import { speciesById } from '../../data/pets.ts'
import { talentRules } from '../../data/collection.ts'
import {
  drawPets,
  finalBase,
  rollTalent,
  starterOwned,
  talentModifier,
  zeroBonus,
} from './collection.ts'
import { startRun } from './campaign.ts'
import { decodeSlot } from './save.ts'
import type { Rng } from './rng.ts'

function rngOf(nextValues: number[]): Rng {
  let index = 0
  return {
    next() {
      const value = nextValues[index] ?? 0
      index += 1
      return value
    },
    int(min) {
      return min
    },
    chance() {
      return true
    },
    pick(items) {
      return items[0]!
    },
  }
}

describe('天赋', () => {
  it('四档修正，概率加起来是 1，开局固定平凡', () => {
    expect(talentRules.tiers.map((tier) => talentModifier(tier.id))).toEqual([-10, 0, 10, 20])
    const sum = talentRules.tiers.reduce((total, tier) => total + tier.rate, 0)
    expect(sum).toBeCloseTo(1)
    expect(starterOwned('fox').talent).toBe('plain')
    expect(startRun('开局', 'fox', 1, [starterOwned('fox')]).party[0]?.talent).toBe('plain')
    expect(rollTalent(rngOf([0]))).toBe('weak')
    expect(rollTalent(rngOf([0.2]))).toBe('plain')
    expect(rollTalent(rngOf([0.7]))).toBe('elite')
    expect(rollTalent(rngOf([0.95]))).toBe('superb')
  })

  it('强化到 150 之后，卓越再加 20，弱小最低为 1', () => {
    const fox = speciesById('fox')
    if (!fox) throw new Error('没有焰尾狐')
    const full = { ...zeroBonus(), hp: 150 - fox.base.hp }
    expect(finalBase('fox', full, 'superb').hp).toBe(170)
    expect(finalBase('fox', zeroBonus(), 'weak').hp).toBe(fox.base.hp - 10)
    expect(finalBase('fox', { ...zeroBonus(), hp: -fox.base.hp }, 'weak').hp).toBe(1)
  })

  it('重复抽卡退点，天赋更高就升级', () => {
    const owned = [{ speciesId: 'fox', bonus: zeroBonus(), talent: 'plain' }]
    const stay = drawPets({ points: 100, pity: 0, owned }, 1, rngOf([0, 0]))
    expect(stay.cards[0]?.duplicate).toBe(true)
    expect(stay.cards[0]?.refund).toBe(40)
    expect(stay.cards[0]?.upgraded).toBe(false)
    expect(stay.state.owned[0]?.talent).toBe('plain')

    const up = drawPets({ points: 100, pity: 0, owned }, 1, rngOf([0, 0.95]))
    expect(up.cards[0]?.upgraded).toBe(true)
    expect(up.cards[0]?.talent).toBe('superb')
    expect(up.state.owned[0]?.talent).toBe('superb')
    expect(up.state.points).toBe(40)
  })

  it('旧档没有天赋时，已拥有的宠物都是平凡', () => {
    const decoded = decodeSlot(
      JSON.stringify({
        version: 2,
        name: '旧',
        meta: { owned: [{ speciesId: 'deer', bonus: zeroBonus() }], points: 20 },
        run: null,
      }),
    )
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.file.meta.owned[0]?.talent).toBe('plain')
  })
})
