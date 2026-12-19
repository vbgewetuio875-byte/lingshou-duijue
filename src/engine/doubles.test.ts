import { describe, expect, it } from 'vitest'
import { runRules } from '../../data/campaign.ts'
import { moveById } from '../../data/moves.ts'
import { resolveBoth, resolveTurn, submitReplacement } from './battle.ts'
import { generateChoices, rollBattleFormat, startRun } from './campaign.ts'
import { makeDoublesBattle, makeMon } from './mon.ts'
import { livingSlots, monAt } from './model.ts'
import { constantRng, createRng } from './rng.ts'
import { decodeSlot } from './save.ts'
import { orderActions } from './order.ts'

function mon(name: string, partial: Parameters<typeof makeMon>[0] = {}) {
  return makeMon({
    name,
    hp: 200,
    maxHp: 200,
    stats: { hp: 200, atk: 100, def: 80, spa: 100, spd: 80, spe: 80 },
    ...partial,
  })
}

describe('双打招式数据', () => {
  it('新招式和地震目标都写进了招式表', () => {
    expect(moveById('heatwave')?.target).toBe('allFoes')
    expect(moveById('muddywater')?.target).toBe('allFoes')
    expect(moveById('rockslide')?.target).toBe('allFoes')
    expect(moveById('dazzlinggleam')?.target).toBe('allFoes')
    expect(moveById('icywind')?.target).toBe('allFoes')
    expect(moveById('discharge')?.target).toBe('allOthers')
    expect(moveById('strugglebug')?.target).toBe('allFoes')
    expect(moveById('fakeout')?.priority).toBe(3)
    expect(moveById('earthquake')?.target).toBe('allOthers')
    expect(moveById('protect')?.priority).toBe(4)
    expect(moveById('helpinghand')?.target).toBe('ally')
    expect(moveById('tailwind')?.target).toBe('allySide')
    expect(moveById('wideguard')?.target).toBe('allySide')
    expect(moveById('followme')?.priority).toBe(2)
    expect(moveById('trickroom')?.priority).toBe(-7)
    expect(moveById('healpulse')?.target).toBe('ally')
    expect(moveById('reflect')?.target).toBe('allySide')
    expect(moveById('lightscreen')?.target).toBe('allySide')
  })
})

describe('双打对战', () => {
  it('2v2 可以开打，一方只剩一只时也能继续', () => {
    const state = makeDoublesBattle(
      [mon('甲', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }] }), mon('乙', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }] })],
      [mon('丙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }), mon('丁', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })],
    )
    expect(livingSlots(state.player)).toHaveLength(2)
    expect(livingSlots(state.foe)).toHaveLength(2)
    resolveBoth(
      state,
      [
        { kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } },
        { kind: 'move', index: 0, slot: 1, target: { side: 'foe', slot: 1 } },
      ],
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.2),
    )
    expect(state.turn).toBe(2)

    const solo = makeDoublesBattle(
      [mon('独', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }] })],
      [mon('丙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }), mon('丁', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })],
    )
    expect(livingSlots(solo.player)).toHaveLength(1)
    const result = resolveTurn(solo, [{ kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } }])
    expect(result.frames.length).toBeGreaterThan(0)
  })

  it('群体招式命中两个目标时伤害乘 0.75', () => {
    const single = makeDoublesBattle(
      [mon('甲', { moves: [{ id: 'heatwave', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 80, def: 80, spa: 120, spd: 80, spe: 200 } })],
      [mon('靶', { hp: 400, maxHp: 400, stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })],
    )
    resolveBoth(single, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    const oneHit = 400 - (monAt(single.foe, 0)?.hp ?? 0)

    const pair = makeDoublesBattle(
      [mon('甲', { moves: [{ id: 'heatwave', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 80, def: 80, spa: 120, spd: 80, spe: 200 } })],
      [
        mon('靶1', { hp: 400, maxHp: 400, stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 }, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }),
        mon('靶2', { hp: 400, maxHp: 400, stats: { hp: 400, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 }, moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }),
      ],
    )
    resolveBoth(
      pair,
      [{ kind: 'move', index: 0, slot: 0 }],
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.01),
    )
    const twoHit = 400 - (monAt(pair.foe, 0)?.hp ?? 0)
    expect(twoHit).toBeLessThan(oneHit)
    expect(twoHit).toBeGreaterThan(Math.floor(oneHit * 0.7))
  })

  it('地震和放电会打到队友，风系免疫地面', () => {
    const state = makeDoublesBattle(
      [
        mon('震', { types: ['ground'], moves: [{ id: 'earthquake', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('飞', { types: ['gale'], hp: 180, maxHp: 180, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 180, atk: 40, def: 80, spa: 40, spd: 80, spe: 30 } }),
      ],
      [
        mon('敌1', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } }),
        mon('敌2', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } }),
      ],
    )
    const allyBefore = monAt(state.player, 1)?.hp ?? 0
    resolveBoth(
      state,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.01),
    )
    expect(monAt(state.player, 1)?.hp).toBe(allyBefore)
    expect(monAt(state.foe, 0)?.hp).toBeLessThan(200)

    const spark = makeDoublesBattle(
      [
        mon('电', { types: ['spark'], moves: [{ id: 'discharge', pp: 15, maxPp: 15 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 200 } }),
        mon('伴', { hp: 180, maxHp: 180, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 180, atk: 40, def: 80, spa: 40, spd: 80, spe: 20 } }),
      ],
      [
        mon('敌1', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 } }),
        mon('敌2', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 10 } }),
      ],
    )
    resolveBoth(
      spark,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.01),
    )
    expect(monAt(spark.player, 1)?.hp).toBeLessThan(180)
  })

  it('单体目标倒下后改打另一只', () => {
    const state = makeDoublesBattle(
      [
        mon('快', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 200, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('慢', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 200, def: 80, spa: 40, spd: 80, spe: 20 } }),
      ],
      [
        mon('脆', { hp: 10, maxHp: 10, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 5 } }),
        mon('厚', { hp: 300, maxHp: 300, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 10, def: 40, spa: 10, spd: 40, spe: 5 } }),
      ],
    )
    resolveBoth(
      state,
      [
        { kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } },
        { kind: 'move', index: 0, slot: 1, target: { side: 'foe', slot: 0 } },
      ],
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      constantRng(0.01),
    )
    expect(state.foe.party[0]?.fainted).toBe(true)
    expect(state.foe.party[1]?.hp).toBeLessThan(300)
  })

  it('守住、广域防守、看我嘛、帮助、顺风、戏法空间、反射壁、光墙和击掌奇袭', () => {
    const protect = makeDoublesBattle(
      [mon('守', { moves: [{ id: 'protect', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })],
      [mon('打', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 200 } })],
    )
    resolveBoth(protect, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    expect(monAt(protect.player, 0)?.hp).toBe(200)

    const wide = makeDoublesBattle(
      [
        mon('墙', { moves: [{ id: 'wideguard', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('伴', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 30 } }),
      ],
      [mon('热', { moves: [{ id: 'heatwave', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 10 } })],
    )
    resolveBoth(
      wide,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      [{ kind: 'move', index: 0, slot: 0 }],
      constantRng(0.01),
    )
    expect(monAt(wide.player, 0)?.hp).toBe(200)
    expect(monAt(wide.player, 1)?.hp).toBe(200)

    const follow = makeDoublesBattle(
      [
        mon('看', { moves: [{ id: 'followme', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('躲', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 30 } }),
      ],
      [mon('打', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 10 } })],
    )
    resolveBoth(
      follow,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1 },
      ],
      [{ kind: 'move', index: 0, slot: 0, target: { side: 'player', slot: 1 } }],
      constantRng(0.01),
    )
    expect(monAt(follow.player, 0)?.hp).toBeLessThan(200)
    expect(monAt(follow.player, 1)?.hp).toBe(200)

    const help = makeDoublesBattle(
      [
        mon('帮', { moves: [{ id: 'helpinghand', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('攻', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 80 } }),
      ],
      [mon('靶', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 } })],
    )
    const plain = makeDoublesBattle(
      [
        mon('闲', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('攻', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 120, def: 80, spa: 40, spd: 80, spe: 80 } }),
      ],
      [mon('靶', { hp: 400, maxHp: 400, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 } })],
    )
    resolveBoth(
      help,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1, target: { side: 'foe', slot: 0 } },
      ],
      [{ kind: 'move', index: 0, slot: 0 }],
      constantRng(0.01),
    )
    resolveBoth(
      plain,
      [
        { kind: 'move', index: 0, slot: 0 },
        { kind: 'move', index: 0, slot: 1, target: { side: 'foe', slot: 0 } },
      ],
      [{ kind: 'move', index: 0, slot: 0 }],
      constantRng(0.01),
    )
    expect(400 - (monAt(help.foe, 0)?.hp ?? 0)).toBeGreaterThan(400 - (monAt(plain.foe, 0)?.hp ?? 0))

    const wind = makeDoublesBattle(
      [mon('风', { moves: [{ id: 'tailwind', pp: 15, maxPp: 15 }] })],
      [mon('敌', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] })],
    )
    resolveBoth(wind, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.2))
    expect(wind.field?.tailwindPlayer).toBe(3)

    const room = makeDoublesBattle(
      [mon('慢', { moves: [{ id: 'trickroom', pp: 5, maxPp: 5 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 } })],
      [mon('快', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 200, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })],
    )
    resolveBoth(room, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.2))
    expect(room.field?.trickRoom).toBe(4)
    const ordered = orderActions(
      [
        { side: 'player', kind: 'move', index: 0, priority: 0, speed: 10 },
        { side: 'foe', kind: 'move', index: 0, priority: 0, speed: 200 },
      ],
      constantRng(0.2),
      { trickRoom: true },
    )
    expect(ordered[0]?.side).toBe('player')

    const reflect = makeDoublesBattle(
      [mon('壁', { moves: [{ id: 'reflect', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })],
      [mon('打', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 10 } })],
    )
    const raw = makeDoublesBattle(
      [mon('裸', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })],
      [mon('打', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 140, def: 80, spa: 40, spd: 80, spe: 10 } })],
    )
    resolveBoth(reflect, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    resolveBoth(raw, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    expect(300 - (monAt(reflect.player, 0)?.hp ?? 0)).toBeLessThan(300 - (monAt(raw.player, 0)?.hp ?? 0))

    const screen = makeDoublesBattle(
      [mon('墙', { moves: [{ id: 'lightscreen', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })],
      [mon('射', { moves: [{ id: 'ember', pp: 25, maxPp: 25 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 10 } })],
    )
    const open = makeDoublesBattle(
      [mon('裸', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 200 } })],
      [mon('射', { moves: [{ id: 'ember', pp: 25, maxPp: 25 }], stats: { hp: 200, atk: 40, def: 80, spa: 140, spd: 80, spe: 10 } })],
    )
    resolveBoth(screen, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    resolveBoth(open, [{ kind: 'move', index: 0, slot: 0 }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    expect(300 - (monAt(screen.player, 0)?.hp ?? 0)).toBeLessThan(300 - (monAt(open.player, 0)?.hp ?? 0))

    const fake = makeDoublesBattle(
      [mon('奇', { moves: [{ id: 'fakeout', pp: 10, maxPp: 10 }], stats: { hp: 200, atk: 80, def: 80, spa: 40, spd: 80, spe: 10 } })],
      [mon('靶', { hp: 300, maxHp: 300, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 300, atk: 10, def: 80, spa: 10, spd: 80, spe: 200 } })],
    )
    resolveBoth(fake, [{ kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    expect(fake.log.some((line) => line.includes('击掌奇袭'))).toBe(true)
    expect(monAt(fake.foe, 0)?.hp).toBeLessThan(300)
    resolveBoth(fake, [{ kind: 'move', index: 0, slot: 0, target: { side: 'foe', slot: 0 } }], [{ kind: 'move', index: 0, slot: 0 }], constantRng(0.01))
    expect(fake.log.some((line) => line.includes('但是失败了'))).toBe(true)
  })

  it('倒下后从后排补位，不会把同一只派到两个站位', () => {
    const state = makeDoublesBattle(
      [
        mon('甲', { hp: 10, maxHp: 10, moves: [{ id: 'growth', pp: 20, maxPp: 20 }], stats: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 5 } }),
        mon('乙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }),
        mon('丙', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }),
      ],
      [
        mon('丁', { moves: [{ id: 'tackle', pp: 35, maxPp: 35 }], stats: { hp: 200, atk: 200, def: 80, spa: 40, spd: 80, spe: 200 } }),
        mon('戊', { moves: [{ id: 'growth', pp: 20, maxPp: 20 }] }),
      ],
    )
    resolveBoth(
      state,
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
    expect(state.phase).toBe('playerMustSwitch')
    const next = submitReplacement(state, 2)
    expect(next.state.player.slots?.includes(2)).toBe(true)
    expect(new Set(next.state.player.slots).size).toBe(next.state.player.slots?.length)
  })
})

describe('闯关赛制', () => {
  it('配置写明双打概率，神品保持单打，旧档默认单打', () => {
    expect(runRules.doublesChance).toBe(0.45)
    expect(runRules.doublesChanceSolo).toBe(0)
    expect(rollBattleFormat(createRng(1), 1)).toBe('singles')
    expect(rollBattleFormat(constantRng(0.1), 2, true)).toBe('singles')
    expect(rollBattleFormat(constantRng(0.1), 2)).toBe('doubles')

    const solo = generateChoices(startRun('单', 'fox', 3))
    for (const node of solo.choices) {
      if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') {
        expect(node.format ?? 'singles').toBe('singles')
      }
    }

    const duo = startRun('双', ['fox', 'koi'], 9, undefined, 2)
    let sawDouble = false
    for (let seed = 1; seed < 40; seed += 1) {
      const route = generateChoices({ ...duo, seed, cursor: seed, stage: 6 })
      for (const node of route.choices) {
        if (node.format === 'doubles') {
          sawDouble = true
          expect(node.foeIds.length).toBeGreaterThanOrEqual(2)
        }
      }
    }
    expect(sawDouble).toBe(true)

    const legacy = decodeSlot(
      JSON.stringify({
        version: 2,
        name: '旧',
        meta: {},
        run: {
          ...startRun('旧', 'fox', 2),
          choices: [{ id: 'n', kind: 'battle', title: '野路', detail: 'x', foeIds: ['fox'], foeLevel: 1 }],
        },
      }),
    )
    expect(legacy.ok).toBe(true)
    if (!legacy.ok) return
    expect(legacy.file.run?.choices[0]?.format).toBe('singles')
  })
})
