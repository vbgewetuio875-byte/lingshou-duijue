import { describe, expect, it } from 'vitest'
import { createStarter } from './campaign.ts'
import { grantExp, statsFor, totalExpForLevel } from './exp.ts'

describe('经验和升级', () => {
  it('中速组用等级的立方，升级后按同一套能力公式重算', () => {
    expect(totalExpForLevel(1)).toBe(1)
    expect(totalExpForLevel(2)).toBe(8)
    expect(totalExpForLevel(5)).toBe(125)

    const mon = createStarter('fox', 1)
    expect(mon.level).toBe(1)
    expect(mon.hp).toBe(statsFor('fox', 1).hp)
    const hurt = { ...mon, hp: 5 }
    const grown = grantExp(hurt, totalExpForLevel(15) - mon.exp, '焰尾狐')
    expect(grown.mon.level).toBe(15)
    expect(grown.mon.exp).toBe(totalExpForLevel(15))
    const delta = statsFor('fox', 15).hp - statsFor('fox', 1).hp
    expect(grown.mon.hp).toBe(5 + delta)
    expect(grown.pending).toEqual(['recover', 'quickattack'])
    expect(grown.mon.moves.map((slot) => slot.id)).toEqual(['ember', 'tackle', 'leer', 'wildfire'])
  })

  it('倒下的灵兽升级后体力仍是 0', () => {
    const mon = { ...createStarter('deer', 1), hp: 0 }
    const grown = grantExp(mon, 100, '苔角鹿')
    expect(grown.mon.level).toBeGreaterThan(1)
    expect(grown.mon.hp).toBe(0)
  })
})
