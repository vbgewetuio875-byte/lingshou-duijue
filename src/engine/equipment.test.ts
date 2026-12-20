import { describe, expect, it } from 'vitest'
import { equipment } from '../../data/equipment.ts'
import { relics } from '../../data/relics.ts'
import { settleBattle, startRun } from './campaign.ts'
import { assignEquipment, buyEquipment } from './equipment.ts'
import { collectRelicMods } from './relics.ts'
import { decodeSlot, emptySlot, storeRun } from './save.ts'

describe('装备和遗物图鉴', () => {
  it('买装备扣点数，一件同时只给一只', () => {
    const meta = { ...emptySlot().meta, points: 800 }
    const bought = buyEquipment(meta, 'gear-salve')
    expect(bought.ok).toBe(true)
    if (!bought.ok) return
    expect(bought.meta.points).toBe(500)
    expect(bought.meta.equipment).toEqual(['gear-salve'])
    expect(buyEquipment(bought.meta, 'gear-salve').ok).toBe(false)
    const poor = buyEquipment({ ...meta, points: 100 }, 'gear-ether')
    expect(poor.ok).toBe(false)

    const first = assignEquipment({}, 'fox', 'gear-salve')
    const moved = assignEquipment(first, 'deer', 'gear-salve')
    expect(moved.fox).toBeUndefined()
    expect(moved.deer).toBe('gear-salve')
    const both = assignEquipment(moved, 'fox', 'gear-flame')
    expect(both.deer).toBe('gear-salve')
    expect(both.fox).toBe('gear-flame')
    expect(assignEquipment(both, 'fox', null).fox).toBeUndefined()
  })

  it('出发时带着装备，胜利后只回复那一只', () => {
    const run = startRun('装', ['fox', 'deer'], 3, undefined, 2, { fox: 'gear-salve' })
    expect(run.party[0]?.equipmentId).toBe('gear-salve')
    expect(run.party[1]?.equipmentId).toBeUndefined()
    const node = run.choices.find((choice) => choice.kind === 'battle')
    if (!node) throw new Error('没有野路')
    const ready = {
      ...run,
      phase: 'battle' as const,
      node,
      party: run.party.map((mon) => ({ ...mon, level: 20, exp: 8000, hp: 20 })),
    }
    const battle = {
      player: {
        party: ready.party.map((mon) => ({
          uid: mon.uid,
          name: mon.speciesId,
          hp: 20,
          fainted: false,
          status: null,
          statusCounter: 0,
          moves: mon.moves,
        })),
        active: 0,
      },
      foe: {
        party: node.foeIds.map((id) => ({ speciesId: id, level: node.foeLevel, hp: 0, fainted: true })),
        active: 0,
      },
      turn: 1,
      phase: 'ended' as const,
      winner: 'player' as const,
      seed: 1,
      log: [],
    }
    const settled = settleBattle(ready, battle as never)
    expect(settled.notices.some((line) => line.includes('战后药膏'))).toBe(true)
    expect(settled.party[0]?.hp).toBeGreaterThan(20)
    expect(settled.party[1]?.hp).toBe(20)
  })

  it('新遗物有各自的效果，见过的会进图鉴，旧档只算带着的', () => {
    const ids = ['hide', 'bounty', 'echo', 'cleanse', 'return-rope', 'laststand', 'opener', 'opening', 'dew', 'steady', 'critsip', 'brace']
    expect(new Set(relics.map((relic) => relic.id)).size).toBe(relics.length)
    for (const id of ids) expect(relics.some((relic) => relic.id === id)).toBe(true)
    expect(collectRelicMods(['hide']).damageReduce).toBe(10)
    expect(collectRelicMods(['bounty']).winMoney).toBe(20)
    expect(collectRelicMods(['steady']).flinchWard).toBe(true)
    expect(equipment.length).toBe(26)

    const run = { ...startRun('见', 'fox', 4), seenRelics: ['hide', 'core'], relics: ['hide'] }
    const saved = storeRun(emptySlot(), null, run)
    expect(saved.meta.discoveredRelics).toEqual(expect.arrayContaining(['hide', 'core']))

    const old = decodeSlot(JSON.stringify({ version: 2, meta: { points: 10 }, run: { ...startRun('旧', 'deer', 2), relics: ['booklet'] } }))
    expect(old.ok).toBe(true)
    if (!old.ok) return
    expect(old.file.meta.discoveredRelics).toEqual(['booklet'])
    expect(old.file.meta.equipment).toEqual([])
  })
})
