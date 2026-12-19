import { describe, expect, it } from 'vitest'
import { moveById } from '../../data/moves.ts'
import { species } from '../../data/pets.ts'
import { surrenderRun, startRun } from './campaign.ts'
import { pointsForClear, zeroBonus } from './collection.ts'
import { startingMoveIds } from './learn.ts'
import { emptySlot, storeRun } from './save.ts'

describe('开局技能和投降', () => {
  it('每只宠物开局都是两记不同属性的 40 威力攻击加一记变化', () => {
    for (const pet of species) {
      const ids = startingMoveIds(pet.id)
      expect(ids).toHaveLength(3)
      const known = ids.map((id) => moveById(id))
      const attacks = known.filter((move) => move && move.category !== 'status')
      const statuses = known.filter((move) => move?.category === 'status')
      expect(attacks).toHaveLength(2)
      expect(statuses).toHaveLength(1)
      expect(attacks[0]?.power).toBe(40)
      expect(attacks[1]?.power).toBe(40)
      expect(attacks[0]?.type).not.toBe(attacks[1]?.type)
      expect(attacks.some((move) => move && pet.types.includes(move.type))).toBe(true)
    }
  })

  it('觉醒开局是这三招再加专属', () => {
    const run = startRun('觉', 'tianshen', 1, [{ speciesId: 'tianshen', bonus: zeroBonus(), awakened: true }])
    expect(run.party[0]?.moves.map((slot) => slot.id)).toEqual(['tackle', 'ember', 'leer', 'godstrike'])
  })

  it('投降按已通关数结束旅程并发放点数', () => {
    const run = { ...startRun('认', 'fox', 3), cleared: 10, stage: 11, phase: 'battle' as const }
    const ended = surrenderRun(run)
    expect(ended.status).toBe('ended')
    expect(ended.phase).toBe('ended')
    expect(ended.cleared).toBe(10)
    const saved = storeRun(emptySlot(), run, ended)
    expect(saved.meta.points).toBe(pointsForClear(10).total)
    expect(saved.meta.lastAward?.points).toBe(pointsForClear(10).total)
    expect(saved.run?.status).toBe('ended')
  })
})
