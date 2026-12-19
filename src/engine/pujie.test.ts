import { describe, expect, it } from 'vitest'
import { encounterPool } from '../../data/campaign.ts'
import { learnsets } from '../../data/learnsets.ts'
import { speciesById } from '../../data/pets.ts'
import { startingMoveIds } from './learn.ts'
import { moveById } from '../../data/moves.ts'
import { givePet, resolveLearn, settleBattle, startRun } from './campaign.ts'
import { awakenPet, drawPets, enhanceStat, gachaRateText, gachaWeightSum, rollGachaTier, runStarterIds, speciesInTier, tierOf, zeroBonus } from './collection.ts'
import { gachaRules } from '../../data/collection.ts'
import { totalExpForLevel } from './exp.ts'
import { pickRecruitSpecies } from './items.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { activeMon } from './model.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng, createRng, scriptedRng } from './rng.ts'

const combat = ['atk', 'def', 'spa', 'spd', 'spe'] as const

describe('全队经验和小扑街', () => {
  it('胜利后每只灵兽都拿同样的经验，倒下的也拿，薄册对全队生效', () => {
    const plain = partyRun(false)
    const boosted = partyRun(true)
    const plainGain = expAmount(plain.notices)
    const boostedGain = expAmount(boosted.notices)
    expect(plain.notices.filter((line) => line.includes('获得了'))).toHaveLength(3)
    expect(new Set(plainGain).size).toBe(1)
    expect(boostedGain[0]).toBe(Math.floor(((plainGain[0] ?? 0) * 115) / 100))
    expect(plain.party.every((mon) => mon.exp === plain.party[0]?.exp)).toBe(true)
    expect(plain.party[2]?.hp).toBe(0)
    expect(plain.party[0]?.level).toBeGreaterThanOrEqual(5)
    expect(plain.learns.length).toBeGreaterThanOrEqual(2)
    const mid = resolveLearn(plain, null)
    expect(mid.phase).toBe('learn')
    expect(mid.learns).toHaveLength(plain.learns.length - 1)
    let rest = mid
    while (rest.learns.length > 0) rest = resolveLearn(rest, 0)
    expect(rest.phase).toBe('reward')
    expect(rest.learns).toHaveLength(0)
  })

  it('小扑街不在建档选宠和招募里，抽卡档是神品，单抽正好 0.5%', () => {
    expect(runStarterIds()).not.toContain('pujie')
    expect(runStarterIds([])).not.toContain('pujie')
    expect(encounterPool).not.toContain('pujie')
    const picks = new Set<string>()
    for (let seed = 1; seed <= 40; seed += 1) picks.add(pickRecruitSpecies(createRng(seed), []) ?? '')
    expect(picks.has('pujie')).toBe(false)
    expect(speciesById('pujie')?.userDesigned).toBe(true)
    expect(speciesById('pujie')?.types).toEqual(['tide', 'fairy'])
    expect(startingMoveIds('pujie')).toEqual(['tidedrop', 'fairywind', 'leer'])
    expect((learnsets.pujie ?? []).map((row) => row.move)).toContain('moonlight')
    expect((learnsets.pujie ?? []).map((row) => row.move)).toContain('dazzle')
    expect((learnsets.pujie ?? []).map((row) => row.move)).toContain('charm')
    expect((learnsets.pujie ?? []).map((row) => row.move)).not.toContain('dragonpuff')
    expect(speciesById('pujie')?.gachaOnly).toBe(true)
    expect(tierOf('pujie').name).toBe('神品')
    expect(speciesInTier('divine')).toEqual(['pujie', 'dakaikai', 'xericczar'])
    expect(speciesInTier('legend')).not.toContain('pujie')
    const sum = gachaWeightSum()
    const divine = gachaRules.tiers.find((tier) => tier.id === 'divine')
    const others = gachaRules.tiers.filter((tier) => tier.id !== 'divine')
    expect(divine?.weight).toBe(100)
    expect(divine && divine.weight * 200).toBe(sum)
    expect(gachaRateText(divine?.weight ?? 0)).toBe('0.5%')
    expect(others.map((tier) => tier.weight / 199)).toEqual([70, 25, 5])
    const rng = createRng(11)
    let hits = 0
    const samples = 20000
    for (let i = 0; i < samples; i += 1) if (rollGachaTier(rng).id === 'divine') hits += 1
    expect(hits / samples).toBeGreaterThan(0.003)
    expect(hits / samples).toBeLessThan(0.007)
    for (let seed = 1; seed <= 24; seed += 1) {
      const forced = drawPets({ points: gachaRules.cost, pity: gachaRules.pity - 1, owned: [] }, 1, createRng(seed))
      expect(forced.cards[0]?.tierId).toBe('legend')
      expect(forced.cards[0]?.speciesId).not.toBe('pujie')
    }
    expect(moveById('godwrath')?.pp).toBe(3)
    expect(moveById('godwrath')?.power).toBe(150)
    expect(moveById('godwrath')?.critAfterTarget).toBe(true)
  })

  it('抽到小扑街之后，出发选队能带上，并且这一趟就由它开场', () => {
    const drawn = drawPets({ points: gachaRules.cost, pity: 0, owned: [] }, 1, scriptedRng([0], [0.999, 0]))
    expect(drawn.cards[0]?.speciesId).toBe('pujie')
    expect(drawn.cards[0]?.tierName).toBe('神品')
    expect(drawn.state.pity).toBe(1)
    const ownedIds = drawn.state.owned.map((pet) => pet.speciesId)
    expect(runStarterIds(ownedIds)).toContain('pujie')
    const run = startRun('扑', ['pujie'], 3, drawn.state.owned)
    expect(run.party[0]?.speciesId).toBe('pujie')
    expect(run.party[0]?.moves.map((slot) => slot.id)).toEqual(['tidedrop', 'fairywind', 'leer'])
    const enhanced = enhanceStat({ ...drawn.state, points: 500 }, 'pujie', 'hp')
    expect(enhanced.ok).toBe(true)
    const awakened = awakenPet({ points: 500, owned: [{ speciesId: 'pujie', bonus: zeroBonus() }] }, 'pujie')
    expect(awakened.ok).toBe(true)
  })

  it('神明上场五项加一，并挡下中毒、剧毒和灼伤', () => {
    const holder = makeMon({
      name: '小扑街',
      abilityId: 'deity',
      status: 'poison',
      types: ['tide', 'dragon'],
      stats: { hp: 120, atk: 100, def: 100, spa: 100, spd: 100, spe: 40 },
      moves: [{ id: 'leer', pp: 10, maxPp: 10 }],
    })
    const foe = makeMon({
      name: '对面',
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const opened = openFromSides({ party: [holder], active: 0 }, { party: [structuredClone(foe)], active: 0 }, 4)
    const entered = activeMon(opened.state.player)
    for (const stat of combat) expect(entered.stages[stat]).toBe(1)
    expect(entered.status).toBeNull()
    expect(opened.state.log.some((line) => line.includes('小扑街的神明！'))).toBe(true)
    expect(opened.state.log.some((line) => line.includes('治好了中毒'))).toBe(true)

    const burned = makeBattle(
      makeMon({
        name: '点火',
        stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
        moves: [{ id: 'kindle', pp: 10, maxPp: 10 }],
      }),
      makeMon({
        name: '小扑街',
        abilityId: 'deity',
        stats: { hp: 120, atk: 100, def: 100, spa: 100, spd: 100, spe: 10 },
        moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
      }),
    )
    resolveBoth(burned, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1]))
    expect(burned.foe.party[0]?.status).toBeNull()
    expect(burned.log.some((line) => line.includes('没有中招'))).toBe(true)

    const poisoned = makeBattle(
      makeMon({
        name: '撒粉',
        stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
        moves: [{ id: 'poisonpowder', pp: 10, maxPp: 10 }],
      }),
      makeMon({
        name: '小扑街',
        abilityId: 'deity',
        stats: { hp: 120, atk: 100, def: 100, spa: 100, spd: 100, spe: 10 },
        moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
      }),
    )
    resolveBoth(poisoned, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1]))
    expect(poisoned.foe.party[0]?.status).toBeNull()

    const toxic = makeBattle(
      makeMon({
        name: '下毒',
        stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
        moves: [{ id: 'toxic', pp: 10, maxPp: 10 }],
      }),
      makeMon({
        name: '小扑街',
        abilityId: 'deity',
        stats: { hp: 120, atk: 100, def: 100, spa: 100, spd: 100, spe: 10 },
        moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
      }),
    )
    resolveBoth(toxic, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1]))
    expect(toxic.foe.party[0]?.status).toBeNull()
  })

  it('神之怒只有在对手本回合已经行动之后必定要害', () => {
    const slow = makeMon({
      name: '小扑街',
      types: ['tide', 'dragon'],
      stats: { hp: 200, atk: 80, def: 80, spa: 80, spd: 80, spe: 10 },
      moves: [{ id: 'godwrath', pp: 3, maxPp: 3 }],
    })
    const fast = makeMon({
      name: '对面',
      stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const after = makeBattle(structuredClone(slow), structuredClone(fast))
    resolveBoth(after, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(after.log.some((line) => line.includes('要害'))).toBe(true)

    const before = makeBattle(
      makeMon({ ...slow, stats: { ...slow.stats, spe: 200 } }),
      makeMon({ ...fast, stats: { ...fast.stats, spe: 10 } }),
    )
    resolveBoth(before, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(before.log.some((line) => line.includes('要害'))).toBe(false)
  })
})

function speciesName(id: string): string {
  return speciesById(id)?.name ?? id
}

function expAmount(notices: readonly string[]): number[] {
  return notices.flatMap((line) => {
    const matched = line.match(/获得了 (\d+) 点经验/)
    return matched?.[1] ? [Number(matched[1])] : []
  })
}

function partyRun(booklet: boolean) {
  let run = startRun('队', 'fox', 4)
  run = givePet(run, 'deer', 4, null).run
  run = givePet(run, 'bird', 4, null).run
  const node = run.choices.find((choice) => choice.kind === 'battle')
  if (!node) throw new Error('没有野路')
  const ready = {
    ...run,
    relics: booklet ? ['booklet'] : run.relics,
    phase: 'battle' as const,
    node,
    party: run.party.map((mon, index) => ({
      ...mon,
      level: 4,
      exp: totalExpForLevel(5) - 1,
      hp: index === 2 ? 0 : mon.hp,
      moves: [
        { id: 'tackle', pp: 10, maxPp: 10 },
        { id: 'ember', pp: 10, maxPp: 10 },
        { id: 'leer', pp: 10, maxPp: 10 },
        { id: 'gust', pp: 10, maxPp: 10 },
      ],
    })),
  }
  const battle = settleReady(ready)
  return settleBattle(ready, battle)
}

function settleReady(run: ReturnType<typeof startRun>) {
  const node = run.node
  if (!node) throw new Error('没有对手')
  const state = {
    player: {
      party: run.party.map((mon) =>
        makeMon({
          uid: mon.uid,
          speciesId: mon.speciesId,
          name: speciesName(mon.speciesId),
          hp: mon.hp,
          maxHp: 40,
          fainted: mon.hp <= 0,
          appeared: mon.hp > 0 && mon.speciesId === 'fox',
          moves: mon.moves.map((slot) => ({ ...slot })),
        }),
      ),
      active: 0,
    },
    foe: {
      party: node.foeIds.map((id) => makeMon({ speciesId: id, name: id, level: node.foeLevel, hp: 0, fainted: true })),
      active: 0,
    },
    turn: 1,
    phase: 'ended' as const,
    winner: 'player' as const,
    seed: 1,
    log: [],
  }
  return state
}
