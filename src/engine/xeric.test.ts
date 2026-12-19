import { describe, expect, it } from 'vitest'
import { learnsets } from '../../data/learnsets.ts'
import { moveById } from '../../data/moves.ts'
import { speciesById } from '../../data/pets.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { startRun } from './campaign.ts'
import { awakenPet, tierOf, zeroBonus } from './collection.ts'
import { exclusiveMoveId, movesLearnedAt, startingMoveIds } from './learn.ts'
import { moveDescription } from './moveText.ts'
import { activeMon, stageOf, zeroStages } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'

const combat = ['atk', 'def', 'spa', 'spd', 'spe'] as const

function czar(level = 20, stage?: 2 | 3) {
  return makeMon({
    name: 'Xeric Czar',
    speciesId: 'xericczar',
    abilityId: 'godforce',
    abilityStage: stage,
    level,
    types: ['flame', 'steel'],
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 },
    moves: [{ id: 'leer', pp: 10, maxPp: 10 }],
  })
}

function striker(moveId: string, level = 20) {
  return makeMon({
    name: '打',
    level,
    stats: { hp: 120, atk: 30, def: 40, spa: 30, spd: 40, spe: 80 },
    moves: [{ id: moveId, pp: 10, maxPp: 10 }],
  })
}

describe('Xeric Czar', () => {
  it('绝品、焰钢、全 100，铁壁冲撞开局，帝王敕令 31 级', () => {
    const pet = speciesById('xericczar')
    expect(pet?.name).toBe('Xeric Czar')
    expect(pet?.userDesigned).toBe(true)
    expect(pet?.types).toEqual(['flame', 'steel'])
    expect(pet?.base).toEqual({ hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 })
    expect(pet?.ability).toBe('godforce')
    expect(tierOf('xericczar').name).toBe('神品')
    expect(startingMoveIds('xericczar')).toEqual(['ember', 'ironbash', 'leer'])
    expect(moveById('ironbash')?.power).toBe(40)
    expect(moveById('ironbash')?.type).toBe('steel')
    expect(exclusiveMoveId('xericczar')).toBe('edict')
    expect(movesLearnedAt('xericczar', 31)).toEqual(['edict'])
    const learned = (learnsets.xericczar ?? []).map((row) => row.move)
    expect(learned).toContain('wildfire')
    expect(learned).toContain('steelblade')
    const move = moveById('edict')
    expect(move?.name).toBe('帝王敕令')
    expect(move?.type).toBe('flame')
    expect(move?.category).toBe('special')
    expect(move?.power).toBe(120)
    expect(move?.pp).toBe(5)
    expect(move?.accuracy).toBe(100)
    expect(move?.ignorePositiveDefense).toBe(true)
    expect(moveDescription(move!)).toBe('专属。以帝王之名降下烈焰。无视对手防御和特防的能力等级提升。')
    const awakened = awakenPet({ points: 500, owned: [{ speciesId: 'xericczar', bonus: zeroBonus() }] }, 'xericczar')
    expect(awakened.ok).toBe(true)
    if (!awakened.ok) return
    expect(startRun('帝', ['xericczar'], 1, awakened.state.owned).party[0]?.moves.map((slot) => slot.id)).toEqual([
      'ember',
      'ironbash',
      'leer',
      'edict',
    ])
  })

  it('神之力挨下对手第一击后提升五项，等级更高时翻倍，多段和异常只算该算的', () => {
    const even = openFromSides({ party: [czar()], active: 0 }, { party: [striker('seismic')], active: 0 }, 1)
    resolveBoth(even.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    for (const stat of combat) expect(stageOf(activeMon(even.state.player), stat)).toBe(1)
    resolveBoth(even.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(even.state.player), 'atk')).toBe(1)

    const taller = openFromSides({ party: [czar(10)], active: 0 }, { party: [striker('seismic', 30)], active: 0 }, 2)
    resolveBoth(taller.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(taller.state.player), 'atk')).toBe(2)

    const second = openFromSides({ party: [czar(10, 2)], active: 0 }, { party: [striker('seismic', 40)], active: 0 }, 3)
    resolveBoth(second.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(second.state.player), 'spa')).toBe(4)

    const third = openFromSides({ party: [czar(10, 3)], active: 0 }, { party: [striker('seismic', 40)], active: 0 }, 4)
    resolveBoth(third.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(third.state.player), 'spe')).toBe(6)

    const poisoned = czar()
    poisoned.status = 'poison'
    const residual = openFromSides({ party: [poisoned], active: 0 }, { party: [striker('growth')], active: 0 }, 5)
    resolveBoth(residual.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(residual.state.player), 'atk')).toBe(0)
    expect(activeMon(residual.state.player).godforceUsed).toBeUndefined()

    const recoiler = czar()
    recoiler.moves = [{ id: 'takedown', pp: 5, maxPp: 5 }]
    recoiler.stats = { ...recoiler.stats, spe: 200 }
    const recoil = openFromSides({ party: [recoiler], active: 0 }, { party: [striker('growth', 5)], active: 0 }, 6)
    resolveBoth(recoil.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.1))
    expect(recoil.state.log.some((line) => line.includes('反作用'))).toBe(true)
    expect(stageOf(activeMon(recoil.state.player), 'atk')).toBe(0)

    const multi = openFromSides({ party: [czar()], active: 0 }, { party: [striker('furyswipes')], active: 0 }, 7)
    resolveBoth(multi.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1, 10, 16, 85, 16, 85]))
    expect(multi.state.log.some((line) => line.includes('击中了 2 次'))).toBe(true)
    expect(stageOf(activeMon(multi.state.player), 'atk')).toBe(1)
    expect(activeMon(multi.state.player).godforceUsed).toBe(true)
  })

  it('帝王敕令无视特防的提升，下降仍然计算', () => {
    const user = () =>
      makeMon({
        name: '帝',
        hp: 80,
        maxHp: 80,
        stats: { hp: 80, atk: 40, def: 40, spa: 100, spd: 40, spe: 90 },
        moves: [{ id: 'edict', pp: 5, maxPp: 5 }],
      })
    const wall = (spd: number) =>
      makeMon({
        name: '墙',
        hp: 400,
        maxHp: 400,
        stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
        stages: { ...zeroStages(), spd },
        moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
      })
    const hit = (spd: number) => {
      const opened = openFromSides({ party: [user()], active: 0 }, { party: [wall(spd)], active: 0 }, 1)
      resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.99))
      return 400 - (opened.state.foe.party[0]?.hp ?? 0)
    }
    const plain = hit(0)
    expect(hit(2)).toBe(plain)
    expect(hit(-2)).toBeGreaterThan(plain)
  })
})
