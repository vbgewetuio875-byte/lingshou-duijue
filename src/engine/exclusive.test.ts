import { describe, expect, it } from 'vitest'
import { awakenRules } from '../../data/collection.ts'
import { learnsets } from '../../data/learnsets.ts'
import { moveById, moves } from '../../data/moves.ts'
import { species, speciesById } from '../../data/pets.ts'
import { createStarter, startRun } from './campaign.ts'
import { awakenPet, tierOf, zeroBonus } from './collection.ts'
import { movesLearnedAt, startingMoveIds } from './learn.ts'

const cadence = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]

describe('专属技能和觉醒', () => {
  it('每只绝品都有自己的专属技能，31 级才学会，别的宠物学不会', () => {
    const legends = species.filter((pet) => awakenRules.tiers.includes(tierOf(pet.id).id))
    expect(legends.length).toBeGreaterThan(0)
    for (const pet of legends) {
      const owned = moves.filter((move) => move.exclusive === pet.id)
      expect(owned).toHaveLength(1)
      const move = owned[0]
      expect(move?.pp).toBe(move?.id === 'godwrath' ? 3 : 5)
      expect(move && move.power >= 110).toBe(true)
      expect(pet.types).toContain(move?.type)
      expect(pet.moves).toContain(move?.id)
      expect(movesLearnedAt(pet.id, 31)).toEqual([move?.id])
      expect(startingMoveIds(pet.id)).not.toContain(move?.id)
    }
    for (const pet of species) {
      for (const row of learnsets[pet.id] ?? []) {
        const move = moveById(row.move)
        if (move?.exclusive) expect(move.exclusive).toBe(pet.id)
      }
    }
  })

  it('每只宠物每 5 级学会一招，并且至少有一招别的属性的进攻', () => {
    for (const pet of species) {
      for (const level of cadence) {
        expect(movesLearnedAt(pet.id, level).length).toBeGreaterThan(0)
      }
      const coverage = (learnsets[pet.id] ?? []).some((row) => {
        const move = moveById(row.move)
        return Boolean(move && move.category !== 'status' && !pet.types.includes(move.type))
      })
      expect(coverage).toBe(true)
    }
  })

  it('觉醒要 500 点，只能一次，而且只有绝品', () => {
    const owned = [{ speciesId: 'tianshen', bonus: zeroBonus() }, { speciesId: 'fox', bonus: zeroBonus() }]
    expect(awakenRules.cost).toBe(500)
    expect(awakenRules.tiers).toEqual(['legend', 'divine'])
    expect(awakenPet({ points: 499, owned }, 'tianshen').ok).toBe(false)
    const once = awakenPet({ points: 500, owned }, 'tianshen')
    expect(once.ok).toBe(true)
    if (!once.ok) return
    expect(once.state.points).toBe(0)
    expect(once.state.owned.find((pet) => pet.speciesId === 'tianshen')?.awakened).toBe(true)
    expect(awakenPet(once.state, 'tianshen').ok).toBe(false)
    expect(awakenPet({ points: 500, owned }, 'fox').ok).toBe(false)
    expect(awakenPet({ points: 500, owned }, 'moth').ok).toBe(false)
    expect(speciesById('pansy')?.userDesigned).toBe(true)
    expect(tierOf('pansy').id).toBe('legend')
    expect(awakenPet({ points: 500, owned: [{ speciesId: 'pansy', bonus: zeroBonus() }] }, 'pansy').ok).toBe(true)
  })

  it('觉醒后开局就会专属技能，没觉醒则要到 31 级', () => {
    const plain = startRun('试', 'tianshen', 3, [{ speciesId: 'tianshen', bonus: zeroBonus() }])
    expect(plain.party[0]?.moves.map((slot) => slot.id)).toEqual(['tackle', 'ember', 'leer'])
    const awake = startRun('试', 'tianshen', 3, [{ speciesId: 'tianshen', bonus: zeroBonus(), awakened: true }])
    expect(awake.party[0]?.moves.map((slot) => slot.id)).toEqual(['tackle', 'ember', 'leer', 'godstrike'])
    const starter = createStarter('sunwyrm', 1, zeroBonus(), 'plain', true)
    expect(starter.moves.map((slot) => slot.id)).toContain('sunflare')
  })
})
