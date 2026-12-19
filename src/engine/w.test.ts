import { describe, expect, it } from 'vitest'
import { encounterPool } from '../../data/campaign.ts'
import { learnsets } from '../../data/learnsets.ts'
import { moveById } from '../../data/moves.ts'
import { speciesById } from '../../data/pets.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { startRun } from './campaign.ts'
import { awakenPet, tierOf, zeroBonus } from './collection.ts'
import { exclusiveMoveId, movesLearnedAt, startingMoveIds } from './learn.ts'
import { moveDescription } from './moveText.ts'
import { activeMon, stageOf } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'

function holder(stage?: 2 | 3, moveId = 'tidedrop', hp = 50) {
  return makeMon({
    name: 'w',
    speciesId: 'w',
    abilityId: 'huilan',
    abilityStage: stage,
    types: ['dragon', 'tide'],
    hp,
    maxHp: 100,
    stats: { hp: 100, atk: 40, def: 40, spa: 40, spd: 40, spe: 150 },
    moves: [{ id: moveId, pp: 10, maxPp: 10 }],
  })
}

function quiet() {
  return makeMon({
    name: '静',
    stats: { hp: 80, atk: 10, def: 40, spa: 10, spd: 40, spe: 10 },
    moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
  })
}

describe('w', () => {
  it('绝品、龙潮、全 90，开局三招，苍龙怒涛 31 级', () => {
    const pet = speciesById('w')
    expect(pet?.name).toBe('w')
    expect(pet?.userDesigned).toBe(true)
    expect(pet?.gachaOnly).toBeUndefined()
    expect(pet?.types).toEqual(['dragon', 'tide'])
    expect(pet?.base).toEqual({ hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 })
    expect(pet?.ability).toBe('huilan')
    expect(tierOf('w').name).toBe('绝品')
    expect(encounterPool).toContain('w')
    expect(startingMoveIds('w')).toEqual(['dragonpuff', 'tidedrop', 'leer'])
    expect(exclusiveMoveId('w')).toBe('canglong')
    expect(movesLearnedAt('w', 31)).toEqual(['canglong'])
    const learned = (learnsets.w ?? []).map((row) => row.move)
    expect(learned).toContain('dragonpulse')
    expect(learned).toContain('tidecrush')
    const move = moveById('canglong')
    expect(move?.name).toBe('苍龙怒涛')
    expect(move?.type).toBe('dragon')
    expect(move?.category).toBe('special')
    expect(move?.power).toBe(120)
    expect(move?.pp).toBe(5)
    expect(move?.accuracy).toBe(100)
    expect(move?.effects).toEqual([
      { kind: 'stat', target: 'foe', stat: 'acc', stages: -1, chance: 20 },
      { kind: 'stat', target: 'foe', stat: 'spe', stages: -1, chance: 20 },
    ])
    const awakened = awakenPet({ points: 500, owned: [{ speciesId: 'w', bonus: zeroBonus() }] }, 'w')
    expect(awakened.ok).toBe(true)
    if (!awakened.ok) return
    const run = startRun('w', ['w'], 1, awakened.state.owned)
    expect(run.party[0]?.moves.map((slot) => slot.id)).toEqual(['dragonpuff', 'tidedrop', 'leer', 'canglong'])
  })

  it('洄澜：本系才回血，二阶任意招式，三阶再加命中；打空算，没使出不算', () => {
    const tide = openFromSides({ party: [holder()], active: 0 }, { party: [quiet()], active: 0 }, 1)
    resolveBoth(tide.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(tide.state.player).hp).toBe(60)

    const plain = openFromSides({ party: [holder(undefined, 'leer')], active: 0 }, { party: [quiet()], active: 0 }, 2)
    resolveBoth(plain.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(plain.state.player).hp).toBe(50)

    const any = openFromSides({ party: [holder(2, 'leer')], active: 0 }, { party: [quiet()], active: 0 }, 3)
    resolveBoth(any.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(any.state.player).hp).toBe(60)
    expect(stageOf(activeMon(any.state.player), 'acc')).toBe(0)

    const third = openFromSides({ party: [holder(3, 'leer', 100)], active: 0 }, { party: [quiet()], active: 0 }, 4)
    resolveBoth(third.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(third.state.player).hp).toBe(100)
    expect(stageOf(activeMon(third.state.player), 'acc')).toBe(1)

    const missed = openFromSides({ party: [holder(undefined, 'tidestorm')], active: 0 }, { party: [quiet()], active: 0 }, 5)
    resolveBoth(missed.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([100]))
    expect(missed.state.log.some((line) => line.includes('没有命中'))).toBe(true)
    expect(activeMon(missed.state.player).hp).toBe(60)

    const asleep = holder()
    asleep.status = 'sleep'
    asleep.statusCounter = 3
    const slept = openFromSides({ party: [asleep], active: 0 }, { party: [quiet()], active: 0 }, 6)
    resolveBoth(slept.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(slept.state.player).hp).toBe(50)
    expect(slept.state.log.some((line) => line.includes('洄澜'))).toBe(false)

    const flinched = holder()
    flinched.flinch = true
    const skipped = openFromSides({ party: [flinched], active: 0 }, { party: [quiet()], active: 0 }, 7)
    resolveBoth(skipped.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(activeMon(skipped.state.player).hp).toBe(50)
    expect(skipped.state.log.some((line) => line.includes('畏缩'))).toBe(true)
  })

  it('苍龙怒涛有时降低命中和速度，不竭泉涌的说明不重复', () => {
    const user = makeMon({
      name: 'w',
      speciesId: 'w',
      abilityId: 'huilan',
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 40, def: 40, spa: 80, spd: 40, spe: 150 },
      moves: [{ id: 'canglong', pp: 5, maxPp: 5 }],
    })
    const foe = makeMon({
      name: '靶',
      stats: { hp: 200, atk: 10, def: 40, spa: 10, spd: 40, spe: 10 },
      moves: [{ id: 'leer', pp: 10, maxPp: 10 }],
    })
    const opened = openFromSides({ party: [user], active: 0 }, { party: [foe], active: 0 }, 8)
    resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([16, 85, 1, 1, 1]))
    const target = activeMon(opened.state.foe)
    expect(stageOf(target, 'acc')).toBe(-1)
    expect(stageOf(target, 'spe')).toBe(-1)

    const text = moveDescription(moveById('wellspring')!)
    expect(text.match(/吸取造成伤害的一半/g)?.length).toBe(1)
    expect(text.match(/提高自己的防御/g)?.length).toBe(1)
    expect(text.match(/提高自己的特防/g)?.length).toBe(1)
    expect(text.includes('回复伤害的一半')).toBe(false)
  })
})
