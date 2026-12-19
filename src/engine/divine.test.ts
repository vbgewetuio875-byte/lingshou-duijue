import { describe, expect, it } from 'vitest'
import { encounterPool } from '../../data/campaign.ts'
import { moveById } from '../../data/moves.ts'
import {
  chooseEvent,
  chooseReward,
  createRunBattle,
  generateChoices,
  rollOffers,
  settleBattle,
  startRun,
} from './campaign.ts'
import type { RunState } from './runmodel.ts'
import { movesLearnedAt, startingMoveIds } from './learn.ts'
import { pickRecruitSpecies } from './items.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { activeMon, stageOf } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng, createRng } from './rng.ts'
import { decodeSlot, emptySlot, encodeSlot, storeRun } from './save.ts'

describe('不竭泉涌和神品试炼', () => {
  it('不竭泉涌在 31 级学会，打中后回复一半伤害并加防御特防', () => {
    const move = moveById('wellspring')
    expect(move?.name).toBe('不竭泉涌')
    expect(move?.type).toBe('tide')
    expect(move?.category).toBe('special')
    expect(move?.power).toBe(120)
    expect(move?.pp).toBe(5)
    expect(move?.accuracy).toBe(100)
    expect(move?.exclusive).toBe('dakaikai')
    expect(movesLearnedAt('dakaikai', 31)).toEqual(['wellspring'])
    expect(startingMoveIds('dakaikai')).not.toContain('wellspring')

    const user = makeMon({
      name: '大开开',
      speciesId: 'dakaikai',
      hp: 40,
      maxHp: 200,
      stats: { hp: 200, atk: 40, def: 40, spa: 180, spd: 40, spe: 120 },
      moves: [{ id: 'wellspring', pp: 5, maxPp: 5 }],
    })
    const foe = makeMon({
      name: '靶',
      hp: 30,
      maxHp: 30,
      stats: { hp: 30, atk: 10, def: 30, spa: 10, spd: 30, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const opened = openFromSides({ party: [user], active: 0 }, { party: [foe], active: 0 }, 1)
    resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    const self = activeMon(opened.state.player)
    expect(opened.state.foe.party[0]?.fainted).toBe(true)
    expect(self.hp).toBeGreaterThan(40)
    expect(stageOf(self, 'def')).toBe(1)
    expect(stageOf(self, 'spd')).toBe(1)
    expect(opened.state.log.some((line) => line.includes('吸取了体力'))).toBe(true)
  })

  it('气息三步走到神品首领，绕开则这一趟不再出现', () => {
    const early = generateChoices({ ...startRun('早', 'fox', 2), stage: 3, divineTrail: 'none' })
    expect(early.choices.every((choice) => choice.eventId !== 'divine-scent')).toBe(true)
    const bossStage = generateChoices({ ...startRun('关', 'fox', 2), stage: 5, divineTrail: 'none' })
    expect(bossStage.choices.every((choice) => choice.eventId !== 'divine-scent')).toBe(true)

    let hits = 0
    for (let seed = 1; seed <= 80; seed += 1) {
      const route = generateChoices({ ...startRun('路', 'fox', seed), stage: 4, cursor: seed, divineTrail: 'none' })
      if (route.choices.some((choice) => choice.eventId === 'divine-scent')) hits += 1
    }
    expect(hits).toBeGreaterThan(8)
    expect(hits).toBeLessThan(40)

    let run: RunState = {
      ...startRun('神', 'fox', 3),
      stage: 4,
      phase: 'event' as const,
      eventId: 'divine-scent',
      divineTrail: 'none' as const,
    }
    run = chooseEvent(run, 0).run
    expect(run.eventId).toBe('divine-gate')
    expect(run.phase).toBe('event')
    run = chooseEvent(run, 0).run
    expect(run.eventId).toBe('divine-realm')
    run = chooseEvent(run, 0).run
    expect(run.phase).toBe('battle')
    expect(run.divineTrail).toBe('done')
    expect(run.node?.divine).toBe(true)
    expect(run.node?.foeIds).toHaveLength(1)
    expect(['pujie', 'dakaikai', 'xericczar']).toContain(run.node?.foeIds[0])
    expect(run.node?.foeLevel).toBe(8)
    expect(encounterPool).not.toContain(run.node?.foeIds[0])
    expect(pickRecruitSpecies(createRng(9), [])).not.toBe('pujie')
    expect(pickRecruitSpecies(createRng(9), [])).not.toBe('dakaikai')

    const skipped = chooseEvent({ ...startRun('绕', 'fox', 4), stage: 6, phase: 'event', eventId: 'divine-gate' }, 1).run
    expect(skipped.divineTrail).toBe('skip')
    expect(skipped.phase).toBe('route')
    const again = generateChoices({ ...skipped, stage: 7 })
    expect(again.choices.every((choice) => choice.eventId !== 'divine-scent')).toBe(true)

    const saved = decodeSlot(encodeSlot({ ...emptySlot(), run: skipped }))
    expect(saved.ok).toBe(true)
    if (saved.ok) expect(saved.file.run?.divineTrail).toBe('skip')
  })

  it('打赢神品首领可以以卓越加入，只在这一趟；打输则正常结束', () => {
    const boss = {
      ...startRun('战', 'fox', 5),
      stage: 4,
      phase: 'battle' as const,
      divineTrail: 'done' as const,
      node: {
        id: 'boss',
        kind: 'boss' as const,
        title: '神之试炼',
        detail: 'Lv.8 · 大开开',
        foeIds: ['dakaikai'],
        foeLevel: 8,
        divine: true,
      },
    }
    const battle = createRunBattle(boss)
    const plain = createRunBattle({ ...boss, node: { ...boss.node, divine: false } })
    expect(battle.state.foe.party[0]?.maxHp).toBe(Math.floor((plain.state.foe.party[0]?.maxHp ?? 0) * 1.2))
    expect(battle.state.foe.party[0]?.name).toBe('大开开')
    expect(battle.state.foe.party[0]?.level).toBe(8)

    const offers = rollOffers(boss)
    const recruit = offers.offers.find((offer) => offer.kind === 'recruit')
    expect(recruit && recruit.kind === 'recruit' && recruit.speciesId).toBe('dakaikai')
    expect(recruit && recruit.kind === 'recruit' && recruit.talent).toBe('superb')
    expect(recruit && recruit.kind === 'recruit' && recruit.level).toBe(8)
    const index = offers.offers.findIndex((offer) => offer.kind === 'recruit')
    const joined = chooseReward({ ...offers, phase: 'reward' }, index)
    const pet = joined.run.party.find((mon) => mon.speciesId === 'dakaikai')
    expect(pet?.talent).toBe('superb')
    const stored = storeRun(emptySlot(), null, { ...joined.run, status: 'ended', phase: 'ended' })
    expect(stored.meta.owned.some((owned) => owned.speciesId === 'dakaikai')).toBe(false)

    const full = {
      ...offers,
      phase: 'reward' as const,
      party: Array.from({ length: 6 }, (_, n) => ({ ...offers.party[0]!, uid: `fox-${n}`, speciesId: 'fox' })),
    }
    expect(chooseReward(full, index).needsReplace).toBe(true)
    const swapped = chooseReward(full, index, full.party[0]?.uid ?? null)
    expect(swapped.run.party.filter((mon) => mon.speciesId === 'dakaikai')).toHaveLength(1)
    expect(swapped.run.party.find((mon) => mon.speciesId === 'dakaikai')?.talent).toBe('superb')
    const passed = chooseReward(full, index, 'skip')
    expect(passed.run.party.every((mon) => mon.speciesId !== 'dakaikai')).toBe(true)

    const lost = settleBattle(boss, { ...battle.state, winner: 'foe', phase: 'ended' })
    expect(lost.status).toBe('ended')
    expect(lost.party.some((mon) => mon.speciesId === 'dakaikai')).toBe(false)
  })
})
