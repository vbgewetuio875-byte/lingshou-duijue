import { describe, expect, it } from 'vitest'
import { resolveBoth } from './battle.ts'
import { makeBattle, makeMon } from './mon.ts'
import { zeroStages, type BattleMon, type Stages } from './model.ts'
import { constantRng, scriptedRng } from './rng.ts'

function slot(id: string) {
  return { id, pp: 12, maxPp: 12 }
}

function stages(partial: Partial<Stages> = {}): Stages {
  return { ...zeroStages(), ...partial }
}

function holder(moveId: string, extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '阜望东',
    abilityId: 'chenzhi',
    types: ['steel', 'fairy'],
    hp: 400,
    maxHp: 400,
    stats: { hp: 400, atk: 70, def: 80, spa: 110, spd: 70, spe: 40 },
    moves: [slot(moveId)],
    ...extra,
    stages: extra.stages ?? zeroStages(),
  })
}

function rival(moveId: string, boost: Partial<Stages> = {}, extra: Partial<BattleMon> = {}): BattleMon {
  return makeMon({
    name: '对手',
    hp: 400,
    maxHp: 400,
    stats: { hp: 400, atk: 80, def: 80, spa: 80, spd: 80, spe: 180 },
    moves: [slot(moveId)],
    ...extra,
    stages: stages(boost),
  })
}

function play(playerMove: string, foeMove: string, boost: Partial<Stages> = {}, foeExtra: Partial<BattleMon> = {}, holderExtra: Partial<BattleMon> = {}) {
  const state = makeBattle(holder(playerMove, holderExtra), rival(foeMove, boost, foeExtra))
  resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
  return state
}

describe('沉智', () => {
  it('对方没有强化时不发动，只有下降也不算', () => {
    const plain = play('moonlight', 'recover')
    expect(plain.player.party[0]?.stages.spa).toBe(0)
    expect(plain.log.some((line) => line.includes('沉智'))).toBe(false)
    const down = play('moonlight', 'recover', { atk: -2 })
    expect(down.player.party[0]?.stages.spa).toBe(0)
    expect(down.log.some((line) => line.includes('沉智'))).toBe(false)
  })

  it('命中或闪避的强化也算', () => {
    const state = play('moonlight', 'recover', { acc: 1 })
    expect(state.player.party[0]?.stages.spa).toBe(1)
    expect(state.log.some((line) => line.includes('阜望东的沉智！'))).toBe(true)
    expect(state.log.some((line) => line.includes('特攻提高了'))).toBe(true)
  })

  it('自己的物理招式加攻击，特殊招式加特攻', () => {
    const physical = play('ironbash', 'recover', { spe: 1 })
    expect(physical.player.party[0]?.stages.atk).toBe(1)
    expect(physical.player.party[0]?.stages.spa).toBe(0)
    const special = play('moonlight', 'recover', { spe: 1 })
    expect(special.player.party[0]?.stages.spa).toBe(1)
    expect(special.player.party[0]?.stages.atk).toBe(0)
  })

  it('对方的物理招式加防御，特殊招式加特防', () => {
    const physical = play('leer', 'ironbash', { atk: 1 })
    expect(physical.player.party[0]?.stages.def).toBe(1)
    expect(physical.player.party[0]?.stages.spd).toBe(0)
    expect(physical.player.party[0]?.stages.atk).toBe(0)
    const special = play('leer', 'ember', { atk: 1 })
    expect(special.player.party[0]?.stages.spd).toBe(1)
    expect(special.player.party[0]?.stages.def).toBe(0)
  })

  it('变化招式不发动', () => {
    const state = play('growth', 'recover', { atk: 1 })
    expect(state.player.party[0]?.stages.atk).toBe(1)
    expect(state.player.party[0]?.stages.spa).toBe(1)
    expect(state.player.party[0]?.stages.def).toBe(0)
    expect(state.player.party[0]?.stages.spd).toBe(0)
    expect(state.log.some((line) => line.includes('沉智'))).toBe(false)
  })

  it('打偏和属性无效也算对方已经使出', () => {
    const missed = makeBattle(holder('leer'), rival('takedown', { atk: 1 }))
    resolveBoth(missed, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([100]))
    expect(missed.log.some((line) => line.includes('没有命中'))).toBe(true)
    expect(missed.player.party[0]?.stages.def).toBe(1)
    expect(missed.player.party[0]?.hp).toBe(400)

    const immune = play('leer', 'dragonclaw', { atk: 1 })
    expect(immune.log.some((line) => line.includes('没有效果'))).toBe(true)
    expect(immune.player.party[0]?.stages.def).toBe(1)
    expect(immune.player.party[0]?.hp).toBe(400)
  })

  it('能力等级停在 +6', () => {
    const state = play('moonlight', 'recover', { spe: 1 }, {}, { stages: stages({ spa: 5 }) })
    expect(state.player.party[0]?.stages.spa).toBe(6)
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, constantRng(0.5))
    expect(state.player.party[0]?.stages.spa).toBe(6)
    expect(state.log.some((line) => line.includes('已经无法再提高'))).toBe(true)
  })

  it('被这一下打倒后不发动', () => {
    const state = play(
      'leer',
      'seismic',
      { atk: 1 },
      { level: 40, stats: { hp: 200, atk: 40, def: 40, spa: 40, spd: 40, spe: 200 } },
      { hp: 8 },
    )
    expect(state.player.party[0]?.fainted).toBe(true)
    expect(state.player.party[0]?.stages.def).toBe(0)
    expect(state.log.some((line) => line.includes('沉智'))).toBe(false)
  })

  it('招式被改到自己身上时，仍按使用者加攻击侧', () => {
    const state = makeBattle(
      holder('moonlight', { stats: { hp: 400, atk: 70, def: 80, spa: 110, spd: 70, spe: 200 } }),
      rival('recover', { atk: 1 }, { abilityId: 'tianyi', stats: { hp: 400, atk: 10, def: 80, spa: 10, spd: 80, spe: 10 } }),
    )
    resolveBoth(state, { kind: 'move', index: 0 }, { kind: 'move', index: 0 }, scriptedRng([9, 100], [0.5, 0.5, 0, 0.1]))
    expect(state.log.some((line) => line.includes('落到了自己身上'))).toBe(true)
    expect(state.player.party[0]?.stages.spa).toBe(1)
    expect(state.player.party[0]?.stages.def).toBe(0)
    expect(state.player.party[0]?.stages.spd).toBe(0)
  })
})
