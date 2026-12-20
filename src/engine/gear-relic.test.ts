import { describe, expect, it } from 'vitest'
import { equipmentById } from '../../data/equipment.ts'
import { relicById } from '../../data/relics.ts'
import { openFromSides, resolveBoth } from './battle.ts'
import { settleBattle, startRun } from './campaign.ts'
import { makeDoublesBattle, makeMon } from './mon.ts'
import { stageOf } from './model.ts'
import { collectRelicMods } from './relics.ts'
import { constantRng } from './rng.ts'
import { effectiveSpeed } from './order.ts'

function fighter(name: string, partial: Parameters<typeof makeMon>[0] = {}) {
  return makeMon({
    name,
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 120, def: 80, spa: 120, spd: 80, spe: 80 },
    moves: [{ id: 'tackle', pp: 35, maxPp: 35 }],
    ...partial,
  })
}

describe('新遗物和新装备', () => {
  it('图鉴数据和商店价格都在', () => {
    expect(relicById('side-rope')?.description).toContain('单打')
    expect(relicById('army-banner')?.rarity).toBe('legendary')
    expect(relicById('lamp')?.name).toBe('长明灯')
    expect(equipmentById('gear-doubles')?.price).toBe(350)
    expect(equipmentById('gear-boots')?.price).toBe(450)
    expect(equipmentById('gear-exclusive')?.price).toBe(500)
    expect(collectRelicMods(['fate-pearl']).critMultiplier).toEqual({ num: 5, den: 2 })
    expect(relicById('fate-pearl')?.description).toBe('己方灵兽的要害造成 2.5 倍伤害。')
  })

  it('并肩绳和万军旗只在双打提高己方伤害，对手吃不到焰纹珠', () => {
    const base = () =>
      makeDoublesBattle(
        [
          fighter('甲', { stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 200 } }),
          fighter('乙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 20 } }),
        ],
        [
          fighter('丙', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } }),
          fighter('丁', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } }),
        ],
      )
    const plain = base()
    const boosted = base()
    boosted.relics = ['side-rope']
    const army = base()
    army.relics = ['army-banner']
    const hit = (state: typeof plain) => {
      resolveBoth(
        state,
        [
          { kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } },
          { kind: 'move', index: 0, slot: 1 },
        ],
        [
          { kind: 'move', index: 0, slot: 0 },
          { kind: 'move', index: 0, slot: 1 },
        ],
        constantRng(0.01),
      )
      return 400 - (state.foe.party[0]?.hp ?? 0)
    }
    expect(hit(boosted)).toBeGreaterThan(hit(plain))
    expect(hit(army)).toBeGreaterThan(hit(base()))

    const singles = openFromSides(
      { party: [fighter('甲', { stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      { party: [fighter('丙', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })], active: 0 },
      3,
      ['side-rope', 'army-banner', 'thin-plate'],
    )
    const bare = openFromSides(
      { party: [fighter('甲', { stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      { party: [fighter('丙', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })], active: 0 },
      3,
    )
    resolveBoth(singles.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    resolveBoth(bare.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(singles.state.foe.party[0]?.hp).toBe(bare.state.foe.party[0]?.hp)

    const foeHit = openFromSides(
      { party: [fighter('守', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })], active: 0 },
      { party: [fighter('打', { types: ['flame'], moves: [{ id: 'ember', pp: 25, maxPp: 25 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 200 } })], active: 0 },
      4,
      ['bead-flame'],
    )
    const foeBare = openFromSides(
      { party: [fighter('守', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })], active: 0 },
      { party: [fighter('打', { types: ['flame'], moves: [{ id: 'ember', pp: 25, maxPp: 25 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 200 } })], active: 0 },
      4,
    )
    resolveBoth(foeHit.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    resolveBoth(foeBare.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(foeHit.state.player.party[0]?.hp).toBe(foeBare.state.player.party[0]?.hp)
  })

  it('薄甲片、铁壁甲、净化露、稳扎带和净身符只保护玩家', () => {
    const guarded = openFromSides(
      { party: [fighter('守', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('打', { stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      5,
      ['thin-plate'],
      'doubles',
    )
    const open = openFromSides(
      { party: [fighter('守', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('打', { stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      5,
      [],
      'doubles',
    )
    resolveBoth(guarded.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    resolveBoth(open.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(guarded.state.player.party[0]?.hp).toBeGreaterThan(open.state.player.party[0]?.hp ?? 0)

    const plated = fighter('甲', { equipmentId: 'gear-plate', hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })
    const plateBattle = openFromSides({ party: [plated], active: 0 }, { party: [fighter('打', { stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 }, 6)
    const plateBare = openFromSides(
      { party: [fighter('甲', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('打', { stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      6,
    )
    resolveBoth(plateBattle.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    resolveBoth(plateBare.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(plateBattle.state.player.party[0]?.hp).toBeGreaterThan(plateBare.state.player.party[0]?.hp ?? 0)

    const purified = openFromSides(
      { party: [fighter('净', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('毒', { moves: [{ id: 'poisonpowder', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      7,
      ['purify-dew'],
    )
    resolveBoth(purified.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(purified.state.player.party[0]?.status).toBeNull()
    expect(purified.state.purifyUsed).toBe(true)

    const strapped = openFromSides(
      { party: [fighter('稳', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('瞪', { moves: [{ id: 'leer', pp: 30, maxPp: 30 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      8,
      ['steady-strap'],
    )
    resolveBoth(strapped.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(stageOf(strapped.state.player.party[0]!, 'def')).toBe(0)

    const clean = openFromSides(
      { party: [fighter('符', { equipmentId: 'gear-clean', moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('毒', { moves: [{ id: 'poisonpowder', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      9,
    )
    resolveBoth(clean.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(clean.state.player.party[0]?.status).toBeNull()

    const toxic = openFromSides(
      { party: [fighter('符', { equipmentId: 'gear-clean', moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('剧', { moves: [{ id: 'toxic', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      9,
    )
    resolveBoth(toxic.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(toxic.state.player.party[0]?.status).toBeNull()
  })

  it('双生印、援护铃、换位符、共鸣石、长明灯、天命珠和装备速度', () => {
    const twin = openFromSides(
      { party: [fighter('甲'), fighter('乙')], active: 0 },
      { party: [fighter('丙'), fighter('丁')], active: 0 },
      10,
      ['twin-seal'],
      'doubles',
    )
    expect(stageOf(twin.state.player.party[0]!, 'def')).toBe(1)
    expect(stageOf(twin.state.player.party[1]!, 'spd')).toBe(1)
    const twinSingle = openFromSides({ party: [fighter('甲')], active: 0 }, { party: [fighter('丙')], active: 0 }, 10, ['twin-seal'])
    expect(stageOf(twinSingle.state.player.party[0]!, 'def')).toBe(0)

    const bell = makeDoublesBattle(
      [
        fighter('甲', { hp: 10, maxHp: 10, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 5 } }),
        fighter('乙', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }] }),
      ],
      [fighter('丙', { stats: { hp: 200, atk: 200, def: 80, spa: 40, spd: 80, spe: 200 } }), fighter('丁', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })],
    )
    bell.relics = ['aid-bell']
    resolveBoth(
      bell,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      [
        { kind: 'move', index: 0, slot: 0, target: { side: 'player', slot: 0 } },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.01),
    )
    expect(stageOf(bell.player.party[1]!, 'atk')).toBe(1)
    expect(stageOf(bell.player.party[1]!, 'spa')).toBe(1)

    const swapped = openFromSides(
      { party: [fighter('甲', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }), fighter('乙')], active: 0 },
      { party: [fighter('丙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      11,
      ['swap-talisman'],
    )
    resolveBoth(swapped.state, { kind: 'switch', index: 1 }, { kind: 'move', index: 0 }, constantRng(0.2))
    expect(stageOf(swapped.state.player.party[1]!, 'spe')).toBe(1)

    const stone = openFromSides(
      { party: [fighter('共', { hp: 100, maxHp: 200, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      { party: [fighter('丙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 },
      12,
      ['resonance'],
    )
    resolveBoth(stone.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    expect(stone.state.player.party[0]?.hp).toBe(116)

    const lamp = openFromSides(
      { party: [fighter('灯', { stats: { hp: 200, atk: 200, def: 80, spa: 40, spd: 80, spe: 200 } }), fighter('倒', { hp: 0, maxHp: 80, fainted: true })], active: 0 },
      { party: [fighter('丙', { hp: 10, maxHp: 10, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 5 } })], active: 0 },
      13,
      ['lamp'],
    )
    resolveBoth(lamp.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(lamp.state.winner).toBe('player')
    expect(lamp.state.player.party[1]?.fainted).toBe(false)
    expect(lamp.state.player.party[1]?.hp).toBe(20)

    const pearl = openFromSides(
      { party: [fighter('珠', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      { party: [fighter('靶', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 } })], active: 0 },
      14,
      ['fate-pearl'],
    )
    const normalCrit = openFromSides(
      { party: [fighter('常', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 200 } })], active: 0 },
      { party: [fighter('靶', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 } })], active: 0 },
      14,
    )
    resolveBoth(pearl.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    resolveBoth(normalCrit.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.01))
    expect(pearl.state.log.some((line) => line.includes('要害'))).toBe(true)
    expect(normalCrit.state.log.some((line) => line.includes('要害'))).toBe(true)
    expect(400 - (pearl.state.foe.party[0]?.hp ?? 0)).toBeGreaterThan(400 - (normalCrit.state.foe.party[0]?.hp ?? 0))

    const boots = fighter('靴', { equipmentId: 'gear-boots', stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 100 } })
    expect(effectiveSpeed(boots)).toBe(100)
    const bootBattle = openFromSides({ party: [boots], active: 0 }, { party: [fighter('慢', { stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 105 }, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })], active: 0 }, 15)
    resolveBoth(bootBattle.state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.2))
    const used = bootBattle.state.log.filter((line) => line.includes('使出了'))
    expect(used[0]).toContain('靴')
  })

  it('闯关结算时长明灯复活倒下的灵兽，旧档仍能读', () => {
    const run = startRun('灯', 'fox', 3)
    const node = run.choices.find((choice) => choice.kind === 'battle')
    if (!node) throw new Error('没有野路')
    const ready = { ...run, phase: 'battle' as const, node, relics: ['lamp'] }
    const battle = {
      player: {
        party: ready.party.map((mon) => ({
          uid: mon.uid,
          name: mon.speciesId,
          hp: 0,
          maxHp: 40,
          fainted: true,
          status: null,
          statusCounter: 0,
          moves: mon.moves,
        })),
        active: 0,
      },
      foe: { party: node.foeIds.map((id) => ({ speciesId: id, level: node.foeLevel, hp: 0, fainted: true })), active: 0 },
      turn: 1,
      phase: 'ended' as const,
      winner: 'player' as const,
      seed: 1,
      log: [],
    }
    const settled = settleBattle(ready, battle as never)
    expect(settled.party[0]?.hp).toBeGreaterThan(0)
  })
})
