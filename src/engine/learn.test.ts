import { describe, expect, it } from 'vitest'
import { createStarter, resolveLearn, startRun } from './campaign.ts'
import { applyMoveChoice, grantExp, totalExpForLevel } from './exp.ts'
import { startingMoveIds } from './learn.ts'

describe('学习技能', () => {
  it('1 级只有一两招，第五招要替换或放弃', () => {
    expect(startingMoveIds('tianshen')).toEqual(['tackle', 'ember', 'leer'])
    const mon = createStarter('fox', 1)
    expect(mon.moves).toHaveLength(3)
    const levelFifteen = grantExp(mon, totalExpForLevel(15) - mon.exp, '焰尾狐')
    expect(levelFifteen.mon.moves).toHaveLength(4)
    expect(levelFifteen.pending).toEqual(['recover', 'quickattack'])
    expect(applyMoveChoice(levelFifteen.mon, 'quickattack', null).moves.map((slot) => slot.id)).toEqual(
      levelFifteen.mon.moves.map((slot) => slot.id),
    )
    expect(applyMoveChoice(levelFifteen.mon, 'quickattack', 0).moves[0]?.id).toBe('quickattack')
  })

  it('旅程里的提示可以跳过', () => {
    const run = startRun('试', 'gugu', 4)
    const mon = run.party[0]
    if (!mon) throw new Error('没有开局灵兽')
    const prompted = {
      ...run,
      phase: 'learn' as const,
      resume: 'route' as const,
      learns: [{ uid: mon.uid, moveId: 'recover' }],
    }
    const skipped = resolveLearn(prompted, null)
    expect(skipped.phase).toBe('route')
    expect(skipped.party[0]?.moves.some((slot) => slot.id === 'recover')).toBe(false)
    const learned = resolveLearn(prompted, 0)
    expect(learned.party[0]?.moves[0]?.id).toBe('recover')
  })
})
