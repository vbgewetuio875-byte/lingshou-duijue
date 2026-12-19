import { describe, expect, it } from 'vitest'
import { absolutePriority, typePowerFactor, typePriorityBonus } from './ability.ts'
import { learnsets } from '../../data/learnsets.ts'
import { speciesById } from '../../data/pets.ts'
import { startingMoveIds } from './learn.ts'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { constantRng, scriptedRng } from './rng.ts'
import type { BattleMon } from './model.ts'

function slot(id: string) {
  return { id, pp: 10, maxPp: 10 }
}

function holder(moveId: string, extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '陪你奇怪',
    abilityId: 'flamewill',
    types: ['flame'],
    hp: 300,
    maxHp: 300,
    stats: { hp: 300, atk: 80, def: 80, spa: 80, spd: 80, spe: 20 },
    moves: [slot(moveId)],
    ...extra,
  })
}

function fast(moveId = 'growth', extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '快',
    hp: 300,
    maxHp: 300,
    stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 },
    moves: [slot(moveId)],
    ...extra,
  })
}

function used(
  playerMove: string,
  foeMove = 'growth',
  foeExtra: Partial<BattleMon> = {},
  next: number[] = [],
  ints: number[] = [],
) {
  const state = makeBattle(holder(playerMove), fast(foeMove, foeExtra))
  const rng = next.length > 0 || ints.length > 0 ? scriptedRng(ints, next) : constantRng(0.5)
  resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, rng)
  return state.log.filter((line) => line.includes('使出了'))
}

describe('火之意志', () => {
  it('焰属性的物理和特殊招式先制加 1，慢于对手也能先手', () => {
    for (const moveId of ['blazeclaw', 'ember']) {
      const lines = used(moveId)
      expect(lines[0]).toContain('陪你奇怪')
      expect(lines[1]).toContain('快')
    }
    expect(typePriorityBonus(holder('blazeclaw'), { type: 'flame', category: 'physical' })).toBe(1)
    expect(typePriorityBonus(holder('ember'), { type: 'flame', category: 'special' })).toBe(1)
  })

  it('残血也加，不看体力', () => {
    const lines = used('flarecharge')
    const low = holder('flarecharge', { hp: 1 })
    expect(lines[0]).toContain('陪你奇怪')
    expect(typePriorityBonus(low, { type: 'flame', category: 'physical' })).toBe(1)
  })

  it('变化招式和其他属性不加', () => {
    expect(used('leer')[0]).toContain('快')
    expect(used('kindle')[0]).toContain('快')
    expect(used('takedown')[0]).toContain('快')
    expect(typePriorityBonus(holder('leer'), { type: 'plain', category: 'status' })).toBe(0)
    expect(typePriorityBonus(holder('kindle'), { type: 'flame', category: 'status' })).toBe(0)
    expect(typePriorityBonus(holder('takedown'), { type: 'plain', category: 'physical' })).toBe(0)
  })

  it('先制招式本身不是焰属性时，不额外加', () => {
    const lines = used('quickattack', 'quickattack')
    expect(lines[0]).toContain('快')
    expect(lines[1]).toContain('陪你奇怪')
  })

  it('和招式原有先制度相加', () => {
    const lines = used('flamejab', 'quickattack')
    expect(lines[0]).toContain('陪你奇怪')
    expect(lines[1]).toContain('快')
    expect(typePriorityBonus(holder('flamejab'), { type: 'flame', category: 'physical' })).toBe(1)
  })

  it('本系包含恶，恶属性的攻击也先制加 1', () => {
    expect(speciesById('peini')?.types).toEqual(['flame', 'dark'])
    expect(startingMoveIds('peini')).toEqual(['blazeclaw', 'bite', 'leer'])
    const later = (learnsets.peini ?? []).filter((row) => row.level > 1 && row.level !== 31).map((row) => row.move)
    expect(later).toEqual([
      'flarecharge',
      'flamejab',
      'takedown',
      'kindle',
      'quickattack',
      'blaze',
      'flamewave',
      'ember',
      'snarl',
      'wildfire',
      'heatwave',
      'fakeout',
    ])
    expect(typePriorityBonus(holder('bite'), { type: 'dark', category: 'physical' })).toBe(1)
    expect(typePriorityBonus(holder('snarl'), { type: 'dark', category: 'special' })).toBe(1)
    expect(typePriorityBonus({ abilityId: 'flamewill', abilityStage: 2 }, { type: 'dark', category: 'status' })).toBe(1)
    expect(typePowerFactor({ abilityId: 'flamewill', abilityStage: 2, hp: 80, maxHp: 80 }, 'dark', 'physical')).toEqual({
      num: 120,
      den: 100,
    })
    expect(absolutePriority({ abilityId: 'flamewill', abilityStage: 3 }, { type: 'dark' })).toBe(true)
  })

  it('天意在场时仍由硬币决定先后', () => {
    const flipped = used('blazeclaw', 'growth', { abilityId: 'tianyi' })
    expect(flipped[0]).toContain('快')
    const kept = used('blazeclaw', 'growth', { abilityId: 'tianyi' }, [0.5, 0.5, 0], [9, 100])
    expect(kept[0]).toContain('陪你奇怪')
  })
})
