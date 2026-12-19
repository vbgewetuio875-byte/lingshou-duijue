import { describe, expect, it } from 'vitest'
import { encounterPool } from '../../data/campaign.ts'
import { gachaRules } from '../../data/collection.ts'
import { learnsets } from '../../data/learnsets.ts'
import { speciesById } from '../../data/pets.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { startRun } from './campaign.ts'
import {
  advanceAbility,
  awakenPet,
  drawPets,
  enhanceStat,
  gachaRateText,
  runStarterIds,
  tierOf,
  zeroBonus,
} from './collection.ts'
import { exclusiveMoveId, startingMoveIds } from './learn.ts'
import { pickRecruitSpecies } from './items.ts'
import { activeMon, stageOf } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng, createRng, scriptedRng } from './rng.ts'

function kai(stage?: 2 | 3, hp = 80) {
  return makeMon({
    name: '大开开',
    speciesId: 'dakaikai',
    abilityId: 'spring',
    abilityStage: stage,
    types: ['tide', 'leaf'],
    hp,
    maxHp: 160,
    stats: { hp: 160, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
    moves: [{ id: 'leer', pp: 20, maxPp: 20 }],
  })
}

function striker(moveId: string, level = 8) {
  return makeMon({
    name: '打',
    level,
    stats: { hp: 90, atk: 30, def: 40, spa: 30, spd: 40, spe: 200 },
    moves: [{ id: moveId, pp: 20, maxPp: 20 }],
  })
}

describe('大开开', () => {
  it('神品、潮叶、全 100，只能抽卡，没有专属技能', () => {
    const pet = speciesById('dakaikai')
    expect(pet?.name).toBe('大开开')
    expect(pet?.userDesigned).toBe(true)
    expect(pet?.gachaOnly).toBe(true)
    expect(pet?.types).toEqual(['tide', 'leaf'])
    expect(pet?.base).toEqual({ hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 })
    expect(pet?.ability).toBe('spring')
    expect(tierOf('dakaikai').name).toBe('神品')
    expect(startingMoveIds('dakaikai')).toEqual(['tidedrop', 'leafcut', 'leer'])
    expect(exclusiveMoveId('dakaikai')).toBe('wellspring')
    const learned = (learnsets.dakaikai ?? []).map((row) => row.move)
    expect(learned).toContain('tidecrush')
    expect(learned).toContain('leafblade')
    expect(learned).toContain('wellspring')
    expect(learned).not.toContain('godwrath')
    expect(runStarterIds()).not.toContain('dakaikai')
    expect(encounterPool).not.toContain('dakaikai')
    const picks = new Set<string>()
    for (let seed = 1; seed <= 40; seed += 1) picks.add(pickRecruitSpecies(createRng(seed), []) ?? '')
    expect(picks.has('dakaikai')).toBe(false)
    expect(gachaRateText(50)).toBe('0.25%')
    const second = drawPets({ points: gachaRules.cost, pity: 0, owned: [] }, 1, scriptedRng([1], [0.999, 0]))
    expect(second.cards[0]?.speciesId).toBe('dakaikai')
    expect(second.cards[0]?.tierName).toBe('神品')
    for (let seed = 1; seed <= 12; seed += 1) {
      const forced = drawPets({ points: gachaRules.cost, pity: gachaRules.pity - 1, owned: [] }, 1, createRng(seed))
      expect(forced.cards[0]?.speciesId).not.toBe('dakaikai')
    }
    const owned = second.state.owned
    expect(runStarterIds(owned.map((pet) => pet.speciesId))).toContain('dakaikai')
    expect(startRun('开', ['dakaikai'], 2, owned).party[0]?.speciesId).toBe('dakaikai')
    expect(enhanceStat({ ...second.state, points: 500 }, 'dakaikai', 'hp').ok).toBe(true)
    const awakened = awakenPet({ points: 500, owned: [{ speciesId: 'dakaikai', bonus: zeroBonus() }] }, 'dakaikai')
    expect(awakened.ok).toBe(true)
    if (awakened.ok) {
      const run = startRun('开', ['dakaikai'], 4, awakened.state.owned)
      expect(run.party[0]?.moves.map((slot) => slot.id)).toEqual(['tidedrop', 'leafcut', 'leer', 'wellspring'])
    }
    const step2 = advanceAbility({ points: 1000, owned: [{ speciesId: 'dakaikai', bonus: zeroBonus(), talent: 'elite' }] }, 'dakaikai')
    expect(step2.ok).toBe(true)
    if (!step2.ok) return
    const step3 = advanceAbility({ points: 2000, owned: step2.state.owned }, 'dakaikai')
    expect(step3.ok).toBe(true)
  })

  it('三阶的回合回复都是 1/16，一阶和二阶挨第一下防御特防加 1，三阶加 2', () => {
    for (const stage of [undefined, 2, 3] as const) {
      const opened = openFromSides({ party: [kai(stage, 80)], active: 0 }, { party: [striker('growth', 5)], active: 0 }, 1)
      resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
      expect(activeMon(opened.state.player).hp).toBe(90)
      expect(stageOf(activeMon(opened.state.player), 'def')).toBe(0)
    }

    const first = openFromSides({ party: [kai(undefined, 140)], active: 0 }, { party: [striker('seismic')], active: 0 }, 2)
    resolveBoth(first.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    const hit = activeMon(first.state.player)
    expect(stageOf(hit, 'def')).toBe(1)
    expect(stageOf(hit, 'spd')).toBe(1)
    expect(hit.springHits).toBe(1)
    expect(hit.hp).toBe(140 - 8 + 10)

    const second = openFromSides({ party: [kai(2, 160)], active: 0 }, { party: [striker('seismic')], active: 0 }, 3)
    resolveBoth(second.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(second.state.player), 'def')).toBe(1)
    expect(stageOf(activeMon(second.state.player), 'spd')).toBe(1)

    const third = openFromSides({ party: [kai(3, 160)], active: 0 }, { party: [striker('seismic')], active: 0 }, 4)
    resolveBoth(third.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(third.state.player), 'def')).toBe(2)
    expect(stageOf(activeMon(third.state.player), 'spd')).toBe(2)
  })

  it('一阶挨满 3 下停 2 回合，二阶和三阶不停；连续攻击每一击各算一次', () => {
    const locked = openFromSides({ party: [kai(undefined, 160)], active: 0 }, { party: [striker('seismic')], active: 0 }, 5)
    for (let turn = 0; turn < 3; turn += 1) {
      resolveBoth(locked.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    }
    expect(activeMon(locked.state.player).springHits).toBe(3)
    expect(activeMon(locked.state.player).springLock).toBe(1)
    expect(locked.state.log.some((line) => line.includes('无法行动'))).toBe(true)
    const before = locked.state.log.length
    resolveBoth(locked.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(locked.state.log.slice(before).some((line) => line.includes('无法行动'))).toBe(true)
    expect(activeMon(locked.state.player).springLock).toBe(0)
    const freed = locked.state.log.length
    resolveBoth(locked.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(locked.state.log.slice(freed).some((line) => line.includes('使出了瞪眼'))).toBe(true)

    for (const stage of [2, 3] as const) {
      const free = openFromSides({ party: [kai(stage, 160)], active: 0 }, { party: [striker('seismic')], active: 0 }, 6)
      for (let turn = 0; turn < 3; turn += 1) {
        resolveBoth(free.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
      }
      expect(activeMon(free.state.player).springLock ?? 0).toBe(0)
      const mark = free.state.log.length
      resolveBoth(free.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
      expect(free.state.log.slice(mark).some((line) => line.includes('使出了瞪眼'))).toBe(true)
    }

    const multi = openFromSides(
      { party: [kai(undefined, 160)], active: 0 },
      { party: [striker('furyswipes', 20)], active: 0 },
      7,
    )
    resolveBoth(
      multi.state,
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      scriptedRng([1, 50, 16, 85, 16, 85, 16, 85]),
    )
    expect(multi.state.log.some((line) => line.includes('击中了 3 次'))).toBe(true)
    expect(activeMon(multi.state.player).springHits).toBe(3)
    expect(activeMon(multi.state.player).springLock).toBe(1)
    expect(multi.state.log.some((line) => line.includes('无法行动'))).toBe(true)
  })
})
