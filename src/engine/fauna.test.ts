import { describe, expect, it } from 'vitest'
import { divineSpecies, encounterPool } from '../../data/campaign.ts'
import { equipmentById } from '../../data/equipment.ts'
import { gachaRules } from '../../data/collection.ts'
import { speciesById } from '../../data/pets.ts'
import { relicById } from '../../data/relics.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { chooseEvent, startRun } from './campaign.ts'
import { gachaRateText, runStarterIds, tierOf } from './collection.ts'
import { effectivenessOf } from './effectiveness.ts'
import { startingMoveIds } from './learn.ts'
import { activeMon, stageOf } from './model.ts'
import { makeMon } from './mon.ts'
import { constantRng } from './rng.ts'
import type { RunState } from './runmodel.ts'

describe('虫、地面和神品均分', () => {
  it('新相克只改指定的格子', () => {
    expect(effectivenessOf('bug', ['leaf']).value).toBe(2)
    expect(effectivenessOf('bug', ['gleam']).value).toBe(2)
    expect(effectivenessOf('bug', ['dark']).value).toBe(2)
    expect(effectivenessOf('bug', ['flame']).value).toBe(0.5)
    expect(effectivenessOf('bug', ['gale']).value).toBe(0.5)
    expect(effectivenessOf('bug', ['poison']).value).toBe(0.5)
    expect(effectivenessOf('bug', ['shade']).value).toBe(0.5)
    expect(effectivenessOf('bug', ['steel']).value).toBe(0.5)
    expect(effectivenessOf('bug', ['fairy']).value).toBe(0.5)
    expect(effectivenessOf('ground', ['flame']).value).toBe(2)
    expect(effectivenessOf('ground', ['spark']).value).toBe(2)
    expect(effectivenessOf('ground', ['poison']).value).toBe(2)
    expect(effectivenessOf('ground', ['stone']).value).toBe(2)
    expect(effectivenessOf('ground', ['steel']).value).toBe(2)
    expect(effectivenessOf('ground', ['leaf']).value).toBe(0.5)
    expect(effectivenessOf('ground', ['bug']).value).toBe(0.5)
    expect(effectivenessOf('ground', ['gale']).value).toBe(0)
    expect(effectivenessOf('spark', ['ground']).value).toBe(0)
    expect(effectivenessOf('flame', ['bug']).value).toBe(2)
    expect(effectivenessOf('gale', ['bug']).value).toBe(2)
    expect(effectivenessOf('stone', ['bug']).value).toBe(2)
    expect(effectivenessOf('leaf', ['bug']).value).toBe(0.5)
    expect(effectivenessOf('tide', ['ground']).value).toBe(2)
    expect(effectivenessOf('leaf', ['ground']).value).toBe(2)
    expect(effectivenessOf('frost', ['ground']).value).toBe(2)
    expect(effectivenessOf('poison', ['ground']).value).toBe(0.5)
    expect(effectivenessOf('stone', ['ground']).value).toBe(0.5)
    expect(effectivenessOf('flame', ['tide']).value).toBe(0.5)
    expect(equipmentById('gear-bug')?.name).toBe('虫纹')
    expect(equipmentById('gear-ground')?.name).toBe('地面纹')
    expect(relicById('bug-charm')?.effects).toEqual([{ kind: 'typePower', type: 'bug', percent: 20 }])
    expect(relicById('ground-seal')?.effects).toEqual([{ kind: 'typePower', type: 'ground', percent: 20 }])
  })

  it('Xeric Czar 是神品，三只平分 0.5%，试炼池里有它，仍能开局和招募', () => {
    expect(speciesById('xericczar')?.gachaTier).toBe('divine')
    expect(speciesById('xericczar')?.gachaOnly).toBeUndefined()
    expect(tierOf('xericczar').name).toBe('神品')
    expect(runStarterIds()).toContain('xericczar')
    expect(encounterPool).toContain('xericczar')
    expect(divineSpecies).toEqual(['pujie', 'dakaikai', 'xericczar'])
    const divine = gachaRules.tiers.find((tier) => tier.id === 'divine')
    expect(divine?.weight).toBe(100)
    expect(gachaRateText(100 / 3)).toBe('0.167%')
    const seen = new Set<string>()
    for (let cursor = 1; cursor <= 24; cursor += 1) {
      let run: RunState = { ...startRun('神', 'fox', cursor), stage: 4, phase: 'event', eventId: 'divine-scent', cursor }
      run = chooseEvent(run, 0).run
      run = chooseEvent(run, 0).run
      run = chooseEvent(run, 0).run
      seen.add(run.node?.foeIds[0] ?? '')
    }
    expect(seen.has('pujie')).toBe(true)
    expect(seen.has('dakaikai')).toBe(true)
    expect(seen.has('xericczar')).toBe(true)
  })

  it('四只凡品的种族值、特性和挖洞', () => {
    expect(speciesById('jawbug')?.base).toEqual({ hp: 65, atk: 105, def: 100, spa: 40, spd: 70, spe: 60 })
    expect(speciesById('honeybee')?.base).toEqual({ hp: 60, atk: 80, def: 45, spa: 75, spd: 60, spe: 110 })
    expect(speciesById('dunearm')?.base).toEqual({ hp: 80, atk: 100, def: 110, spa: 40, spd: 80, spe: 50 })
    expect(speciesById('mudcroc')?.base).toEqual({ hp: 95, atk: 110, def: 85, spa: 55, spd: 75, spe: 55 })
    for (const id of ['jawbug', 'honeybee', 'dunearm', 'mudcroc']) {
      expect(tierOf(id).name).toBe('凡品')
      expect(speciesById(id)?.userDesigned).toBeUndefined()
      expect(runStarterIds()).toContain(id)
      expect(encounterPool).toContain(id)
    }
    expect(startingMoveIds('jawbug')).toEqual(['bugbite', 'tackle', 'leer'])
    expect(startingMoveIds('honeybee')).toEqual(['bugbite', 'gust', 'leer'])
    expect(startingMoveIds('dunearm')).toEqual(['mudshot', 'tackle', 'sandattack'])
    expect(startingMoveIds('mudcroc')).toEqual(['mudshot', 'tidedrop', 'leer'])

    const foe = () =>
      makeMon({
        name: '靶',
        hp: 300,
        maxHp: 300,
        stats: { hp: 300, atk: 20, def: 80, spa: 20, spd: 80, spe: 10 },
        moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
      })
    const bite = (abilityId: string | null, hp = 80) =>
      makeMon({
        name: '虫',
        abilityId,
        hp,
        maxHp: 80,
        stats: { hp: 80, atk: 80, def: 40, spa: 80, spd: 40, spe: 90 },
        moves: [{ id: 'bugbite', pp: 10, maxPp: 10 }],
      })
    const dealt = (user: ReturnType<typeof bite>) => {
      const opened = openFromSides({ party: [user], active: 0 }, { party: [foe()], active: 0 }, 1)
      resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.99))
      return 300 - (opened.state.foe.party[0]?.hp ?? 0)
    }
    expect(dealt(bite('ironjaw'))).toBeGreaterThan(dealt(bite(null)))
    const buzz = (hp: number) =>
      makeMon({
        name: '蜂',
        abilityId: 'swarm',
        hp,
        maxHp: 100,
        stats: { hp: 100, atk: 40, def: 40, spa: 80, spd: 40, spe: 90 },
        moves: [{ id: 'bugbuzz', pp: 10, maxPp: 10 }],
      })
    expect(dealt(buzz(40) as never)).toBeGreaterThan(dealt(buzz(100) as never))

    const special = makeMon({
      name: '特',
      stats: { hp: 80, atk: 20, def: 40, spa: 100, spd: 40, spe: 90 },
      moves: [{ id: 'ember', pp: 10, maxPp: 10 }],
    })
    const shell = (abilityId: string | null) =>
      makeMon({
        name: '甲',
        abilityId,
        hp: 200,
        maxHp: 200,
        stats: { hp: 200, atk: 20, def: 80, spa: 20, spd: 80, spe: 10 },
        moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
      })
    const taken = (abilityId: string | null) => {
      const opened = openFromSides({ party: [special], active: 0 }, { party: [shell(abilityId)], active: 0 }, 2)
      resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.99))
      return 200 - (opened.state.foe.party[0]?.hp ?? 0)
    }
    expect(taken('sandarmor')).toBeLessThan(taken(null))

    const bog = () =>
      makeMon({
        name: '鳄',
        abilityId: 'mire',
        stats: { hp: 80, atk: 40, def: 40, spa: 80, spd: 40, spe: 90 },
        moves: [{ id: 'mudshot', pp: 10, maxPp: 10 }],
      })
    const slow = () =>
      makeMon({
        name: '慢',
        hp: 200,
        maxHp: 200,
        stats: { hp: 200, atk: 10, def: 40, spa: 10, spd: 40, spe: 10 },
        moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
      })
    const mired = openFromSides({ party: [bog()], active: 0 }, { party: [slow()], active: 0 }, 3)
    resolveBoth(mired.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0))
    expect(stageOf(activeMon(mired.state.foe), 'spe')).toBe(-1)
    const spared = openFromSides({ party: [bog()], active: 0 }, { party: [slow()], active: 0 }, 4)
    resolveBoth(spared.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(stageOf(activeMon(spared.state.foe), 'spe')).toBe(0)

    const digger = makeMon({
      name: '挖',
      stats: { hp: 90, atk: 80, def: 40, spa: 40, spd: 40, spe: 100 },
      moves: [{ id: 'dig', pp: 10, maxPp: 10 }],
    })
    const sitting = makeMon({
      name: '坐',
      hp: 200,
      maxHp: 200,
      stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 },
      moves: [{ id: 'seismic', pp: 10, maxPp: 10 }],
    })
    const hole = openFromSides({ party: [digger], active: 0 }, { party: [sitting], active: 0 }, 5)
    resolveBoth(hole.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    expect(activeMon(hole.state.player).burrowed).toBe(true)
    expect(activeMon(hole.state.foe).hp).toBe(200)
    expect(hole.state.log.some((line) => line.includes('钻在地下'))).toBe(true)
    resolveBoth(hole.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    expect(activeMon(hole.state.player).burrowed).toBe(false)
    expect(activeMon(hole.state.foe).hp).toBeLessThan(200)
    expect(activeMon(hole.state.player).moves[0]?.pp).toBe(9)
  })
})
