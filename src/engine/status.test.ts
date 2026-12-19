import { describe, expect, it } from 'vitest'
import { chooseAiAction } from './ai.ts'
import { resolveBoth, submitReplacement } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { type BattleMon } from './model.ts'
import { constantRng, scriptedRng } from './rng.ts'
import { applyResidual, resolveInterrupt } from './status.ts'

function growthMon(partial: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    moves: [{ id: 'growth', pp: 20, maxPp: 20 }],
    ...partial,
    stats: { hp: 80, atk: 100, def: 100, spa: 100, spd: 100, spe: 100, ...partial.stats },
  })
}

describe('异常状态', () => {
  it('睡眠会跳过 1 次行动，下一次先醒来再出招', () => {
    const mon = makeMon({ name: '眠', status: 'sleep', statusCounter: 2 })
    const asleep = resolveInterrupt(mon, scriptedRng([]))
    expect(asleep.canMove).toBe(false)
    expect(asleep.events[0]?.message).toContain('睡得很熟')
    expect(mon.statusCounter).toBe(1)

    const awake = resolveInterrupt(mon, scriptedRng([]))
    expect(awake.canMove).toBe(true)
    expect(mon.status).toBeNull()
    expect(awake.events[0]?.message).toContain('醒了')
  })

  it('实战中睡着不扣 PP，醒来后才出招', () => {
    const player = growthMon({
      name: '眠',
      status: 'sleep',
      statusCounter: 2,
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 110 },
      moves: [{ id: 'ember', pp: 25, maxPp: 25 }],
    })
    const foe = growthMon({ name: '醒', stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 20 } })
    const state = makeBattle(player, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.player.party[0]?.status).toBe('sleep')
    expect(state.player.party[0]?.moves[0]?.pp).toBe(25)
    expect(state.foe.party[0]?.hp).toBe(200)

    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(state.player.party[0]?.status).toBeNull()
    expect(state.player.party[0]?.moves[0]?.pp).toBe(24)
    expect(state.foe.party[0]?.hp).toBeLessThan(200)
  })

  it('冰冻 20% 解除，否则无法行动', () => {
    const thaw = makeMon({ status: 'freeze' })
    const thawed = resolveInterrupt(thaw, scriptedRng([1]))
    expect(thawed.canMove).toBe(true)
    expect(thaw.status).toBeNull()

    const stuck = makeMon({ status: 'freeze' })
    const frozen = resolveInterrupt(stuck, scriptedRng([5]))
    expect(frozen.canMove).toBe(false)
    expect(stuck.status).toBe('freeze')
    expect(frozen.events[0]?.message).toContain('被冻住了')
  })

  it('麻痹 25% 无法行动，速度变为 1/4', () => {
    const full = makeMon({ status: 'paralysis' })
    expect(resolveInterrupt(full, scriptedRng([1])).canMove).toBe(false)
    expect(full.status).toBe('paralysis')

    const moving = makeMon({ status: 'paralysis' })
    expect(resolveInterrupt(moving, scriptedRng([4])).canMove).toBe(true)
  })

  it('混乱在计数耗尽时解除；否则 1/3 打到自己', () => {
    const snapping = makeMon({ confusion: 1, hp: 80 })
    const snapped = resolveInterrupt(snapping, scriptedRng([]))
    expect(snapped.canMove).toBe(true)
    expect(snapping.confusion).toBe(0)
    expect(snapping.hp).toBe(80)

    const hurting = makeMon({
      name: '乱',
      confusion: 3,
      hp: 200,
      stats: { hp: 200, atk: 100, def: 50, spa: 10, spd: 10, spe: 10 },
    })
    const hurt = resolveInterrupt(hurting, scriptedRng([1, 100]))
    expect(hurt.canMove).toBe(false)
    expect(hurt.events[0]?.message).toContain('攻击了自己')
    expect(hurting.hp).toBeLessThan(200)

    const lucid = makeMon({ confusion: 3, hp: 80 })
    expect(resolveInterrupt(lucid, scriptedRng([3])).canMove).toBe(true)
    expect(lucid.hp).toBe(80)
  })

  it('畏缩会让还没行动的一方跳过本回合', () => {
    const player = makeMon({
      name: '慢',
      stats: { hp: 300, atk: 40, def: 80, spa: 40, spd: 80, spe: 10 },
      moves: [{ id: 'growth', pp: 20, maxPp: 20 }],
    })
    const foe = makeMon({
      name: '快',
      stats: { hp: 300, atk: 120, def: 80, spa: 40, spd: 80, spe: 180 },
      moves: [{ id: 'rockslide', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(player, foe)
    // 岩崩：命中 50、不要害 9、随机 100、畏缩骰 1
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([50, 9, 100, 1]))
    expect(state.player.party[0]?.moves[0]?.pp).toBe(20)
    expect(state.foe.party[0]?.moves[0]?.pp).toBe(9)
    expect(state.player.party[0]?.hp).toBeLessThan(300)
    expect(state.log.some((line) => line.includes('畏缩'))).toBe(true)
    expect(state.player.party[0]?.flinch).toBe(false)
  })

  it('烧伤、中毒每回合掉 1/8，剧毒按 1/16、2/16 递增', () => {
    const burned = makeMon({ status: 'burn', hp: 80, maxHp: 80 })
    expect(applyResidual(burned)).toMatchObject({ damage: 10 })
    expect(burned.hp).toBe(70)

    const poisoned = makeMon({ status: 'poison', hp: 16, maxHp: 16 })
    expect(applyResidual(poisoned).damage).toBe(2)

    const tiny = makeMon({ status: 'burn', hp: 1, maxHp: 1 })
    expect(applyResidual(tiny).damage).toBe(1)
    expect(tiny.hp).toBe(0)

    const toxic = makeMon({ status: 'toxic', statusCounter: 1, hp: 160, maxHp: 160 })
    expect(applyResidual(toxic).damage).toBe(10)
    expect(toxic.statusCounter).toBe(2)
    expect(applyResidual(toxic).damage).toBe(20)
    expect(toxic.statusCounter).toBe(3)
  })

  it('一个完整回合会结算烧伤伤害，并让生长真的加能力', () => {
    const player = growthMon({
      name: '伤',
      status: 'burn',
      hp: 80,
      maxHp: 80,
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 80 },
    })
    const foe = growthMon({
      name: '对方',
      stats: { hp: 80, atk: 40, def: 40, spa: 40, spd: 40, spe: 40 },
    })
    const state = makeBattle(player, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.player.party[0]?.hp).toBe(70)
    expect(state.player.party[0]?.stages.atk).toBe(1)
    expect(state.player.party[0]?.stages.spa).toBe(1)
    expect(state.log.some((line) => line.includes('烧伤的伤害'))).toBe(true)
  })

  it('火花的追加烧伤会挂上，并且当回合就跳伤害', () => {
    const player = makeMon({
      name: '狐',
      types: ['plain'],
      stats: { hp: 100, atk: 10, def: 10, spa: 100, spd: 10, spe: 120 },
      moves: [{ id: 'ember', pp: 25, maxPp: 25 }],
    })
    const foe = growthMon({
      name: '靶',
      hp: 80,
      maxHp: 80,
      stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 100, spe: 10 },
    })
    const state = makeBattle(player, foe)
    // 命中必中不掷骰；不要害、随机 100、烧伤概率命中
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100, 1]))
    expect(state.foe.party[0]?.status).toBe('burn')
    expect(state.foe.party[0]?.hp).toBe(80 - 19 - 10)
    expect(state.log.some((line) => line.includes('烧伤了'))).toBe(true)
  })

  it('能力等级到 +6 后不能再涨', () => {
    const player = growthMon({ name: '甲', stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 10, spe: 50 } })
    const foe = growthMon({ name: '乙', stats: { hp: 80, atk: 10, def: 10, spa: 10, spd: 10, spe: 40 } })
    const state = makeBattle(player, foe)
    for (let turn = 0; turn < 6; turn += 1) {
      resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    }
    expect(state.player.party[0]?.stages.atk).toBe(6)
    const before = state.log.length
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([]))
    expect(state.player.party[0]?.stages.atk).toBe(6)
    expect(state.log.slice(before).some((line) => line.includes('无法再提高'))).toBe(true)
  })

  it('换场先于先制，而且打到换上来的那一只', () => {
    const lead = makeMon({
      name: '先发',
      hp: 150,
      maxHp: 150,
      stats: { hp: 150, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const next = makeMon({
      name: '替补',
      hp: 150,
      maxHp: 150,
      stats: { hp: 150, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
    })
    const foe = makeMon({
      name: '敌',
      stats: { hp: 150, atk: 100, def: 10, spa: 10, spd: 10, spe: 200 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(lead, foe)
    state.player.party.push(next)
    resolveBoth(state, { kind: 'switch', index: 1 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(state.player.active).toBe(1)
    expect(state.player.party[0]?.hp).toBe(150)
    expect(state.player.party[1]?.hp).toBeLessThan(150)
    const recall = state.log.findIndex((line) => line.includes('回来吧'))
    const strike = state.log.findIndex((line) => line.includes('先制'))
    expect(recall).toBeGreaterThanOrEqual(0)
    expect(recall).toBeLessThan(strike)
  })

  it('素属性打不到影，猛撞因此也不会反伤', () => {
    const player = makeMon({
      name: '撞',
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 200, def: 50, spa: 10, spd: 50, spe: 100 },
      moves: [{ id: 'takedown', pp: 10, maxPp: 10 }],
    })
    const foe = makeMon({
      name: '影',
      types: ['frost', 'shade'],
      hp: 100,
      maxHp: 100,
      stats: { hp: 100, atk: 10, def: 50, spa: 10, spd: 50, spe: 10 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(player, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([50]))
    expect(state.foe.party[0]?.hp).toBe(100)
    expect(state.player.party[0]?.hp).toBe(100)
    expect(state.log.some((line) => line.includes('没有效果'))).toBe(true)
  })

  it('打中时猛撞会反伤自己', () => {
    const player = makeMon({
      name: '撞',
      hp: 200,
      maxHp: 200,
      stats: { hp: 200, atk: 150, def: 50, spa: 10, spd: 50, spe: 80 },
      moves: [{ id: 'takedown', pp: 10, maxPp: 10 }],
    })
    const foe = makeMon({
      name: '靶',
      types: ['plain'],
      hp: 200,
      maxHp: 200,
      stats: { hp: 200, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(player, foe)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([40, 9, 100]))
    expect(state.foe.party[0]?.hp).toBeLessThan(200)
    expect(state.player.party[0]?.hp).toBeLessThan(200)
    expect(state.log.some((line) => line.includes('反作用力'))).toBe(true)
  })

  it('倒下后必须换上后备，对方全倒则获胜', () => {
    const lead = makeMon({
      name: '先发',
      hp: 1,
      maxHp: 40,
      stats: { hp: 40, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const backup = makeMon({ name: '替补', hp: 90, maxHp: 90 })
    const foe = makeMon({
      name: '敌',
      stats: { hp: 120, atk: 200, def: 50, spa: 10, spd: 50, spe: 100 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(lead, foe)
    state.player.party.push(backup)
    const mid = resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(mid.state.phase).toBe('playerMustSwitch')
    expect(mid.state.winner).toBeNull()
    const swapped = submitReplacement(mid.state, 1)
    expect(swapped.state.phase).toBe('battle')
    expect(swapped.state.player.active).toBe(1)
    expect(swapped.state.player.party[1]?.name).toBe('替补')

    const last = makeMon({
      name: '仅存',
      hp: 1,
      maxHp: 30,
      stats: { hp: 30, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const finisher = makeMon({
      name: '收尾',
      stats: { hp: 80, atk: 160, def: 40, spa: 10, spd: 40, spe: 90 },
      moves: [{ id: 'quickattack', pp: 10, maxPp: 10 }],
    })
    const ending = resolveBoth(
      makeBattle(last, finisher),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      constantRng(0.5),
    )
    expect(ending.state.phase).toBe('ended')
    expect(ending.state.winner).toBe('foe')
    expect(ending.state.log.some((line) => line.includes('全部倒下了'))).toBe(true)
  })

  it('我方击倒对方最后一只时获胜', () => {
    const player = makeMon({
      name: '攻',
      types: ['flame'],
      stats: { hp: 100, atk: 10, def: 50, spa: 180, spd: 50, spe: 150 },
      moves: [{ id: 'ember', pp: 10, maxPp: 10 }],
    })
    const foe = makeMon({
      name: '残',
      types: ['leaf'],
      hp: 1,
      maxHp: 40,
      stats: { hp: 40, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 },
      moves: [{ id: 'growth', pp: 5, maxPp: 5 }],
    })
    const result = resolveBoth(
      makeBattle(player, foe),
      { kind: 'move', index: 0 },
      { kind: 'move', index: 0 },
      constantRng(0.5),
    )
    expect(result.state.winner).toBe('player')
    expect(result.state.phase).toBe('ended')
    expect(result.state.log.some((line) => line.includes('赢得了对决'))).toBe(true)
  })
})

describe('对手会偏向克制招式，但仍有随机', () => {
  it('面对叶属性时，稳定随机下会选效果拔群的火花而不是素属性', () => {
    const foe = makeMon({
      name: '狐',
      types: ['flame'],
      stats: { hp: 100, atk: 100, def: 80, spa: 100, spd: 80, spe: 100 },
      moves: [
        { id: 'quickattack', pp: 10, maxPp: 10 },
        { id: 'ember', pp: 10, maxPp: 10 },
      ],
    })
    const player = makeMon({
      name: '叶',
      types: ['leaf'],
      stats: { hp: 200, atk: 50, def: 80, spa: 50, spd: 80, spe: 50 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(player, foe)
    // 0.5 不会走进 25% 的纯随机分支
    const action = chooseAiAction(state, constantRng(0.5))
    expect(action).toEqual({ kind: 'move', index: 1 })
  })

  it('换一批种子时，不会把每一回合都锁死在同一招', () => {
    const foe = makeMon({
      types: ['flame'],
      stats: { hp: 100, atk: 100, def: 80, spa: 100, spd: 80, spe: 100 },
      moves: [
        { id: 'quickattack', pp: 10, maxPp: 10 },
        { id: 'ember', pp: 10, maxPp: 10 },
        { id: 'leer', pp: 10, maxPp: 10 },
      ],
    })
    const player = makeMon({
      types: ['leaf'],
      stats: { hp: 400, atk: 50, def: 80, spa: 50, spd: 80, spe: 50 },
      moves: [{ id: 'growth', pp: 10, maxPp: 10 }],
    })
    const state = makeBattle(player, foe)
    const picks = new Set<number>()
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = constantRng(seed / 41)
      const action = chooseAiAction(state, rng)
      if (action.kind === 'move') picks.add(action.index)
    }
    expect(picks.size).toBeGreaterThan(1)
  })
})
