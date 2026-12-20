import { describe, expect, it } from 'vitest'
import { relicWeights, relics } from '../../data/relics.ts'
import { declineRelic, replaceRelic, settleBattle, startRun, takeRelic } from './campaign.ts'
import { createRunBattle } from './campaign.ts'
import { decodeSlot, emptySlot, encodeSlot, SAVE_VERSION } from './save.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { makeMon } from './mon.ts'
import { relicDamageMultiplier, rollRarity } from './relics.ts'
import { moveById } from '../../data/moves.ts'
import { constantRng, scriptedRng } from './rng.ts'

describe('遗物', () => {
  it('四档数量和稀有度权重', () => {
    expect(relics.filter((relic) => relic.rarity === 'common')).toHaveLength(15)
    expect(relics.filter((relic) => relic.rarity === 'rare')).toHaveLength(16)
    expect(relics.filter((relic) => relic.rarity === 'epic')).toHaveLength(12)
    expect(relics.filter((relic) => relic.rarity === 'legendary')).toHaveLength(11)
    expect(rollRarity(scriptedRng([1]), relicWeights.event)).toBe('common')
    expect(rollRarity(scriptedRng([90]), relicWeights.elite)).toBe('epic')
    expect(rollRarity(scriptedRng([90]), relicWeights.boss)).toBe('legendary')
  })

  it('满 5 件要替换，也可以放下新的', () => {
    const held = ['bead-flame', 'bead-tide', 'salve', 'booklet', 'coin']
    const base = {
      ...startRun('带', 'fox', 4),
      phase: 'relic' as const,
      relics: held,
      relicOffer: ['edge'],
      pendingRelic: null,
      relicThen: 'reward' as const,
    }
    const pending = takeRelic(base, 'edge')
    expect(pending.relics).toEqual(held)
    expect(pending.pendingRelic).toBe('edge')
    const swapped = replaceRelic(pending, 'salve')
    expect(swapped.relics).toEqual(['bead-flame', 'bead-tide', 'edge', 'booklet', 'coin'])
    expect(swapped.pendingRelic).toBeNull()
    expect(swapped.phase).toBe('reward')
    const dropped = declineRelic(pending)
    expect(dropped.relics).toEqual(held)
    expect(dropped.pendingRelic).toBeNull()
  })

  it('强敌胜利后进入遗物三选一，焰纹珠提高焰伤害，不灭芯每场只挡一次', () => {
    const run = startRun('强', 'fox', 6)
    const node = run.choices.find((choice) => choice.kind === 'battle')
    if (!node) throw new Error('没有野路')
    const elite = { ...node, kind: 'elite' as const }
    const battle = createRunBattle({ ...run, phase: 'battle', node: elite })
    const state = structuredClone(battle.state)
    for (const foe of state.foe.party) {
      foe.hp = 0
      foe.fainted = true
    }
    state.winner = 'player'
    state.phase = 'ended'
    const settled = settleBattle({ ...run, phase: 'battle', node: elite }, state)
    expect(settled.relicOffer).toHaveLength(3)
    expect(settled.phase === 'relic' || settled.resume === 'relic').toBe(true)

    const ember = moveById('ember')
    if (!ember) throw new Error('没有火花')
    const factor = relicDamageMultiplier(['bead-flame'], ember, 'fox')
    expect(factor && factor.num / factor.den).toBeCloseTo(1.12)

    const holder = makeMon({
      name: '甲',
      hp: 10,
      maxHp: 30,
      stats: { hp: 30, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const foe = makeMon({
      name: '攻',
      level: 40,
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 80 },
      moves: [{ id: 'seismic', pp: 5, maxPp: 5 }],
    })
    const opened = openFromSides({ party: [holder], active: 0 }, { party: [foe], active: 0 }, 1, ['core'])
    resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(opened.state.player.party[0]?.hp).toBe(1)
    expect(opened.state.relicGuardUsed).toBe(true)
    expect(opened.state.log.some((line) => line.includes('不灭芯'))).toBe(true)
    resolveBoth(opened.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(opened.state.player.party[0]?.fainted).toBe(true)

    const attacker = makeMon({
      name: '打',
      level: 40,
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 80 },
      moves: [{ id: 'seismic', pp: 5, maxPp: 5 }],
    })
    const frail = makeMon({
      name: '脆',
      hp: 10,
      maxHp: 40,
      stats: { hp: 40, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'leer', pp: 5, maxPp: 5 }],
    })
    const ko = openFromSides({ party: [attacker], active: 0 }, { party: [frail], active: 0 }, 2, ['core'])
    resolveBoth(ko.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(ko.state.foe.party[0]?.fainted).toBe(true)
    expect(ko.state.foe.party[0]?.hp).toBe(0)
    expect(ko.state.relicGuardUsed).toBe(false)
  })

  it('旧档没有遗物三选一字段也能读', () => {
    const encoded = encodeSlot({
      version: SAVE_VERSION,
      name: '旧',
      meta: emptySlot().meta,
      run: startRun('旧', 'fox', 2),
    })
    const raw = JSON.parse(encoded) as { run: Record<string, unknown> }
    delete raw.run.relicOffer
    delete raw.run.pendingRelic
    delete raw.run.relicThen
    const loaded = decodeSlot(JSON.stringify(raw))
    expect(loaded.ok).toBe(true)
    if (!loaded.ok || !loaded.file.run) return
    expect(loaded.file.run.relicOffer).toEqual([])
    expect(loaded.file.run.pendingRelic).toBeNull()
  })
})
