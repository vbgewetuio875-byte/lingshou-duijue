import { describe, expect, it } from 'vitest'
import { chooseReward, createRunBattle, givePet, rollOffers, settleBattle, startRun } from './campaign.ts'

describe('闯关奖励', () => {
  it('同一随机种子抽出的三选一相同', () => {
    const left = rollOffers(startRun('甲', 'fox', 8))
    const right = rollOffers(startRun('甲', 'fox', 8))
    expect(left.offers).toEqual(right.offers)
    expect(left.offers).toHaveLength(3)
    expect(left.offers[0]?.kind).toBe('money')

    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed += 1) {
      const offers = rollOffers(startRun('乙', 'bird', seed)).offers
      seen.add(JSON.stringify(offers))
      if (offers.some((offer) => offer.kind === 'recruit')) {
        expect(offerLevel(offers)).toBeGreaterThan(0)
      }
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it('队伍满了要替换或放弃，放弃就维持 6 只', () => {
    let run = startRun('满队', 'fox', 2)
    for (const id of ['koi', 'deer', 'bird', 'boulder', 'cat']) {
      run = givePet(run, id, 2, null).run
    }
    expect(run.party).toHaveLength(6)
    const reward = {
      ...run,
      phase: 'reward' as const,
      offers: [{ kind: 'recruit' as const, speciesId: 'tianshen', level: 4 }],
    }
    const blocked = chooseReward(reward, 0)
    expect(blocked.needsReplace).toBe(true)
    expect(blocked.run.party.map((mon) => mon.speciesId)).toEqual(reward.party.map((mon) => mon.speciesId))

    const replaced = chooseReward(reward, 0, reward.party[0]?.uid ?? '')
    expect(replaced.needsReplace).toBe(false)
    expect(replaced.run.party).toHaveLength(6)
    expect(replaced.run.party.some((mon) => mon.speciesId === 'tianshen')).toBe(true)
    expect(replaced.run.stage).toBe(reward.stage + 1)

    const skipped = chooseReward(reward, 0, 'skip')
    expect(skipped.run.party.every((mon) => mon.speciesId !== 'tianshen')).toBe(true)
    expect(skipped.run.party).toHaveLength(6)
  })

  it('胜利后给上场的灵兽经验，并生成奖励', () => {
    const run = startRun('胜', 'patient', 5)
    const node = run.choices.find((choice) => choice.kind === 'battle')
    if (!node) throw new Error('没有野路')
    const battle = createRunBattle({ ...run, phase: 'battle', node })
    const state = structuredClone(battle.state)
    for (const foe of state.foe.party) {
      foe.hp = 0
      foe.fainted = true
    }
    state.winner = 'player'
    state.phase = 'ended'
    const settled = settleBattle({ ...run, phase: 'battle', node }, state)
    expect(settled.party[0]?.exp).toBeGreaterThan(1)
    expect(settled.offers).toHaveLength(3)
    expect(settled.phase === 'reward' || settled.phase === 'learn').toBe(true)
  })
})

function offerLevel(offers: { kind: string; level?: number }[]): number {
  const recruit = offers.find((offer) => offer.kind === 'recruit')
  return recruit && 'level' in recruit ? recruit.level ?? 0 : 0
}
