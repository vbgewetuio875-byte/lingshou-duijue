import { describe, expect, it } from 'vitest'
import { awakenRules } from '../../data/collection.ts'
import { species } from '../../data/pets.ts'
import { abilityStage } from '../../data/abilityAwaken.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { givePet, startRun } from './campaign.ts'
import {
  abilityAwakenBlock,
  advanceAbility,
  tierOf,
  zeroBonus,
  type OwnedPet,
} from './collection.ts'
import {
  absolutePriority,
  applyAbilityStat,
  benchSaveRule,
  boostFromFoeBoostRule,
  endureFullRule,
  extraMoveRule,
  fieldCoinFlip,
  fieldRandomTarget,
  reflectOnceRule,
  statusImmunity,
  typePowerFactor,
  typePriorityBonus,
} from './ability.ts'
import { activeMon, stageOf } from './model.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'
import { decodeSlot } from './save.ts'

const owned = (speciesId: string, extra: Partial<OwnedPet> = {}): OwnedPet => ({
  speciesId,
  bonus: zeroBonus(),
  talent: 'plain',
  ...extra,
})

describe('特性觉醒', () => {
  it('绝品和神品一共 15 只，费用和天赋门槛按阶走', () => {
    const eligible = species.filter((pet) => awakenRules.tiers.includes(tierOf(pet.id).id)).map((pet) => pet.id)
    expect(eligible).toEqual([
      'tianshen',
      'patient',
      'gugu',
      'sunwyrm',
      'pansy',
      'omiko',
      'peini',
      'fuwang',
      'cola',
      'chest',
      'sefa',
      'pujie',
      'dakaikai',
      'w',
      'xericczar',
    ])
    const pet = owned('peini')
    expect(advanceAbility({ points: 999, owned: [pet] }, 'peini').ok).toBe(false)
    const step2 = advanceAbility({ points: 1000, owned: [pet] }, 'peini')
    expect(step2.ok).toBe(true)
    if (!step2.ok) return
    expect(step2.state.points).toBe(0)
    expect(step2.state.owned[0]?.abilityStage).toBe(2)
    expect(abilityAwakenBlock(step2.state.owned[0]!, 2000)).toBe('三阶需要精英或卓越天赋。')
    const weak = advanceAbility({ points: 2000, owned: [{ ...step2.state.owned[0]!, talent: 'weak' }] }, 'peini')
    expect(weak.ok).toBe(false)
    const plain = advanceAbility({ points: 2000, owned: [step2.state.owned[0]!] }, 'peini')
    expect(plain.ok).toBe(false)
    const step3 = advanceAbility({ points: 2000, owned: [{ ...step2.state.owned[0]!, talent: 'elite' }] }, 'peini')
    expect(step3.ok).toBe(true)
    if (!step3.ok) return
    expect(step3.state.owned[0]?.abilityStage).toBe(3)
    expect(advanceAbility(step3.state, 'peini').ok).toBe(false)
    expect(advanceAbility({ points: 2000, owned: [{ ...step2.state.owned[0]!, talent: 'superb' }] }, 'peini').ok).toBe(true)
    expect(advanceAbility({ points: 5000, owned: [owned('fox')] }, 'fox').ok).toBe(false)
  })

  it('旧档没有阶就是一阶，主人的阶带进闯关，招募的仍是一阶', () => {
    const decoded = decodeSlot(JSON.stringify({ version: 2, meta: { owned: [{ speciesId: 'peini', bonus: zeroBonus() }] }, run: null }))
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(abilityStage(decoded.file.meta.owned[0]?.abilityStage)).toBe(1)
    const run = startRun('觉', 'peini', 1, [owned('peini', { abilityStage: 2, talent: 'elite' })])
    expect(run.party[0]?.abilityStage).toBe(2)
    const joined = givePet(run, 'sefa', 4, null).run
    expect(joined.party.find((mon) => mon.speciesId === 'sefa')?.abilityStage).toBeUndefined()
  })

  it('火之意志、富哥、天意、灼龙按阶变化', () => {
    const flame = { abilityId: 'flamewill', abilityStage: 2 as const }
    expect(typePriorityBonus(flame, { type: 'flame', category: 'status' })).toBe(1)
    expect(typePriorityBonus({ abilityId: 'flamewill' }, { type: 'flame', category: 'status' })).toBe(0)
    expect(typePowerFactor({ ...flame, hp: 80, maxHp: 80 }, 'flame', 'physical')).toEqual({ num: 120, den: 100 })
    expect(absolutePriority({ abilityId: 'flamewill', abilityStage: 3 }, { type: 'flame' })).toBe(true)
    const slow = makeMon({
      name: '怪',
      abilityId: 'flamewill',
      abilityStage: 3,
      types: ['flame'],
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 },
      moves: [{ id: 'ember', pp: 10, maxPp: 10 }],
    })
    const fast = makeMon({
      name: '快',
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 200 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const raced = resolveBoth(makeBattle(slow, fast), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    const used = raced.state.log.filter((line) => line.includes('使出了'))
    expect(used[0]).toContain('火花')

    const rich = { abilityId: 'rich', hp: 80, maxHp: 80, abilityStage: 2 as const }
    expect(applyAbilityStat(rich, 'atk', 100)).toBe(175)
    expect(applyAbilityStat({ ...rich, abilityStage: 3, hp: 30 }, 'spe', 100)).toBe(300)

    const player = makeMon({ name: '天', abilityId: 'tianyi', abilityStage: 3 })
    const foe = makeMon({ name: '对' })
    expect(fieldCoinFlip([player, foe])?.firstChance).toBe(0.75)
    expect(fieldCoinFlip([makeMon({ abilityId: 'tianyi' }), foe])?.firstChance).toBe(0.5)
    const holder = makeMon({ name: '天', abilityId: 'tianyi', abilityStage: 2 })
    expect(fieldRandomTarget([holder, foe])?.exempt(holder)).toBe(true)
    expect(fieldRandomTarget([holder, foe])?.exempt(foe)).toBe(false)

    const low = { abilityId: 'searscale', hp: 40, maxHp: 100, abilityStage: 2 as const }
    expect(typePowerFactor({ ...low, abilityStage: 1 }, 'flame', 'special')).toBeNull()
    expect(typePowerFactor(low, 'flame', 'special')).toEqual({ num: 150, den: 100 })
    expect(typePowerFactor({ ...low, abilityStage: 3 }, 'flame', 'special')).toEqual({ num: 200, den: 100 })
    expect(typePowerFactor({ ...low, hp: 60 }, 'flame', 'special')).toBeNull()
  })

  it('无源之思、反射、沉智、能奈我何、月蝶、欺诈、神明、一坏辈坏按阶变化', () => {
    expect(extraMoveRule({ abilityId: 'sourceless', abilityStage: 2 })?.selfTargetChance).toBe(0.25)
    expect(extraMoveRule({ abilityId: 'sourceless', abilityStage: 3 })?.selfTargetChance).toBe(0)
    expect(reflectOnceRule({ abilityId: 'reflect', abilityStage: 2 })).toMatchObject({ fullHeal: true, fraction: 0.5 })
    expect(reflectOnceRule({ abilityId: 'reflect', abilityStage: 3 })?.fraction).toBe(1)
    expect(boostFromFoeBoostRule({ abilityId: 'chenzhi', abilityStage: 2 })).toMatchObject({ defend: false, requireFoeBoost: true })
    expect(boostFromFoeBoostRule({ abilityId: 'chenzhi', abilityStage: 3 })).toMatchObject({ defend: false, requireFoeBoost: false })
    expect(endureFullRule({ abilityId: 'nahow', abilityStage: 2 })).toMatchObject({ gate: 'half', once: false })
    expect(endureFullRule({ abilityId: 'nahow', abilityStage: 3 })).toMatchObject({ gate: 'any', once: true })
    expect(benchSaveRule({ abilityId: 'moonwing', abilityStage: 2 })?.stages).toBe(2)
    expect(benchSaveRule({ abilityId: 'moonwing', abilityStage: 3 })?.stages).toBe(3)

    const fraud = makeMon({
      name: '赛',
      abilityId: 'fraud',
      abilityStage: 3,
      stats: { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 },
    })
    const opened = openFromSides({ party: [fraud], active: 0 }, { party: [makeMon({ name: '对' })], active: 0 }, 5)
    const stages = activeMon(opened.state.player).stages
    const raised = ['atk', 'def', 'spa', 'spd', 'spe'].filter((stat) => stages[stat as 'atk'] === 2)
    expect(raised).toHaveLength(2)
    expect(['atk', 'def', 'spa', 'spd', 'spe'].some((stat) => stages[stat as 'atk'] < 0)).toBe(false)

    const deity = makeMon({
      name: '扑',
      abilityId: 'deity',
      abilityStage: 3,
      stats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    })
    const sent = openFromSides({ party: [deity], active: 0 }, { party: [makeMon({ name: '对' })], active: 0 }, 2)
    const up = activeMon(sent.state.player).stages
    expect([up.atk, up.def, up.spa, up.spd, up.spe]).toEqual([3, 3, 3, 3, 3])
    expect(statusImmunity(deity, 'sleep')?.name).toContain('三阶')
    expect(statusImmunity({ abilityId: 'deity', abilityStage: 2 }, 'sleep')).toBeNull()

    const dropper = makeMon({
      name: '坏',
      abilityId: 'yihuai',
      abilityStage: 3,
      stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 200 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const victim = makeMon({
      name: '被',
      stats: { hp: 80, atk: 20, def: 20, spa: 20, spd: 20, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const dropped = resolveBoth(makeBattle(dropper, victim), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([1]))
    const foe = dropped.state.foe.party[0]
    expect(foe && stageOf(foe, 'def')).toBe(-2)
  })

  it('三阶能奈我何每场只扛一次，二阶反射会回满', () => {
    const sturdy = makeMon({
      name: '瓶',
      abilityId: 'nahow',
      abilityStage: 3,
      hp: 20,
      maxHp: 80,
      stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const hammer = makeMon({
      name: '锤',
      level: 30,
      stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 10, spe: 200 },
      moves: [{ id: 'seismic', pp: 5, maxPp: 5 }],
    })
    const once = resolveBoth(makeBattle(sturdy, hammer), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(once.state.player.party[0]?.hp).toBe(1)
    const twice = resolveBoth(once.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(twice.state.player.party[0]?.hp).toBe(0)

    const mirror = makeMon({
      name: '巫',
      abilityId: 'reflect',
      abilityStage: 2,
      hp: 30,
      maxHp: 50,
      stats: { hp: 50, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const pebble = makeMon({
      name: '石',
      level: 8,
      stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 10, spe: 80 },
      moves: [{ id: 'seismic', pp: 5, maxPp: 5 }],
    })
    const healed = resolveBoth(makeBattle(mirror, pebble), { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(healed.state.player.party[0]?.hp).toBe(50)
    expect(healed.state.log.some((line) => line.includes('反射〔二阶〕'))).toBe(true)
  })
})
