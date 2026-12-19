import type { MajorStatus } from './moves.ts'

/**
 * 特性。和宝可梦的特性一样，是「使用该能力时」才乘上去的修正，不是能力等级。
 *
 * 想加一个特性：在 abilities 里加一项，再把 id 写到灵兽的 ability 字段。
 *
 * 字段：
 * - id          引用名。
 * - name        界面上显示的名字，例如「富哥」。
 * - description 给玩家看的说明。
 * - effects     效果列表，可叠加。有三类：
 *
 *   { kind: "statMultiplier", condition, stat, multiplier }
 *     每次读取这项能力时，若条件成立，把「已经吃过能力等级」的数值再乘 multiplier。
 *     condition:
 *       "hpFull"      当前 HP ≥ 最大 HP（满血）
 *       "hpBelowHalf" 当前 HP × 2 < 最大 HP（严格低于一半；恰好一半不触发）
 *     stat: atk / def / spa / spd / spe
 *     multiplier: 正数。1.5 和 2 会按百分数精确换算后再做主系列舍入。
 *
 *   { kind: "turnOrder", mode: "coinFlip" }
 *     携带者在场时（任意一方、还没倒下），这一回合双方的招式不再比先制度和速度，
 *     各有 50% 率先出手。换场仍然最先发生，换场之间仍比速度。
 *
 *   { kind: "randomTarget", selfTargetChance }
 *     携带者在场时，双方每个实际使出的招式都重新指定目标。
 *     随机数 < selfTargetChance 则打自己，否则打对手。
 *     0.5 就是各一半。招式原来的目标如果被改掉，战斗日志会写一句。
 *     伤害仍按「使用者打被选中的那只」正常计算。
 *
 *   { kind: "typePower", type, multiplier, condition: "hpAtMostThird" }
 *     体力大于 0，且当前 HP × 3 ≤ 最大 HP 时，该属性的招式最终伤害再乘 multiplier。
 *     1.5 按 3/2 做主系列舍入。固定伤害不吃这个。
 *
 *   { kind: "statusImmunity", status }
 *     不会陷入这一种主要异常。可以写多条，挡住不同异常。
 *
 *   { kind: "entryStat", stat, stages }
 *     上场时（包括开场派出）给自己加上这么多能力等级。
 *
 *   { kind: "extraMove", selfTargetChance }
 *     成功使出招式（已经扣了 PP、没有被睡眠/麻痹/畏缩打断）之后，
 *     立刻再随机使用一个自己其他还有 PP 的招式。
 *     随机数 < selfTargetChance 则追加招式打自己，否则打对手。
 *     追加招式不会再次触发。任意一方已经倒下则不追加。
 *
 *   { kind: "contactStatus", status, chance }
 *     被物理招式打中、而且招式不是打到使用者自己时，有 chance% 让攻击方陷入该异常。
 *
 *   { kind: "reflectOnce" }
 *     每场战斗一次。受到对手招式的直接伤害并存活后，回复等量体力，
 *     再对伤害来源造成一半的固定伤害（至少 1）。间接伤害和打到自己的招式不发动。
 *
 *   { kind: "typePriority", type, bonus, damagingOnly }
 *     使用该属性的招式时，先制度再加上 bonus。
 *     damagingOnly 为真时，变化招式不加，物理和特殊才加。
 *     和招式自己的先制度相加。天意在场时仍改由硬币决定先后。
 *
 *   { kind: "boostFromFoeBoost", stages, selfPhysical, selfSpecial, foePhysical, foeSpecial }
 *     对方场上那只当前有至少一项正的能力等级（含命中、闪避）时：
 *     自己使出物理招式后，自己的 selfPhysical 加 stages；特殊则加 selfSpecial。
 *     对方的物理招式以自己为目标后，自己的 foePhysical 加 stages；特殊则加 foeSpecial。
 *     变化招式不加。打偏和属性无效也算已经使出。自己已经倒下则不加。上限仍是 +6。
 *
 *   { kind: "persistDebuffs" }
 *     这只灵兽对对手造成的能力下降、主要异常和混乱会被锁住。
 *     实际能力等级 = 普通等级 + 锁定的负面等级（锁定部分 ≤ 0）。
 *     换场和清除只把普通等级归零；别人的强化加在普通等级上，可以暂时抵消锁定。
 *     自然解除（睡醒、解冻、混乱计数耗尽）会解开对应的锁。
 *     别人造成的负面不锁。畏缩只有一瞬间，不锁。
 *     来源倒下或换下场之后，已经留下的锁还在。
 *
 * 顺序：能力等级 → 特性里的能力倍率 →（速度再吃麻痹 ×1/4）。
 * 全场效果在出手排序和出招时各看一次：当时场上还有没有活着的携带者。
 */

export type AbilityStat = 'atk' | 'def' | 'spa' | 'spd' | 'spe'
export type AbilityCondition = 'hpFull' | 'hpBelowHalf'

export type AbilityEffect =
  | {
      kind: 'statMultiplier'
      condition: AbilityCondition
      stat: AbilityStat
      multiplier: number
    }
  | {
      kind: 'turnOrder'
      /** 目前只有 coinFlip：无视先制和速度，双方各 50% 先出手。 */
      mode: 'coinFlip'
    }
  | {
      kind: 'randomTarget'
      /**
       * 落到自己身上的概率，0 到 1。
       * 随机数小于这个值就打自己，否则打对手。
       */
      selfTargetChance: number
    }
  | {
      kind: 'typePower'
      type: string
      multiplier: number
      condition: 'hpAtMostThird' | 'hpBelowHalf' | 'always'
      category?: 'physical' | 'special'
    }
  | {
      kind: 'statusImmunity'
      status: MajorStatus
    }
  | {
      kind: 'entryStat'
      stat: AbilityStat
      stages: number
    }
  | {
      kind: 'contactStatus'
      status: MajorStatus
      chance: number
    }
  | {
      /**
       * 这只灵兽成功使出招式后，立刻再从自己其余还有 PP 的招式里随机用一个。
       * 追加招式的目标按 selfTargetChance 决定打自己还是打对手，并且不再触发本效果。
       * 双方只要有一方已经倒下，就不再追加。
       */
      kind: 'extraMove'
      selfTargetChance: number
    }
  | {
      /**
       * 这只灵兽打在对手身上的能力下降、主要异常和混乱会被锁住。
       * 换场和清除技能去不掉；睡觉醒来、混乱回合耗尽这种自然解除仍然生效。
       * 锁在目标身上，来源换下场或倒下之后也还在。
       */
      kind: 'persistDebuffs'
    }
  | {
      /**
       * 每场战斗一次，记在这只灵兽身上，换下场也不清。
       * 受到对手招式的直接伤害并且没有倒下时，回复等量体力，再对伤害来源造成一半的固定伤害。
       * 中毒、反作用、混乱自伤、招式打到自己身上，都不发动。连续攻击只看活下来的第一下。
       */
      kind: 'reflectOnce'
    }
  | {
      /**
       * 使用该属性招式时，先制度再加上 bonus。
       * damagingOnly 为真时只加给物理和特殊，变化招式保持原先制。
       */
      kind: 'typePriority'
      type: string
      bonus: number
      damagingOnly: boolean
    }
  | {
      /**
       * 对方当前有正的能力等级时，物理/特殊招式使出后给自己加对应能力。
       * 自己用的招式加攻击侧，打到自己身上的对方招式加防御侧。
       */
      kind: 'boostFromFoeBoost'
      stages: number
      selfPhysical: AbilityStat
      selfSpecial: AbilityStat
      foePhysical: AbilityStat
      foeSpecial: AbilityStat
    }
  | { kind: 'endureFullHp' }
  | {
      /** 体力掉到 maxHP × belowNum / belowDen 以下时，给这些能力各加 stages。 */
      kind: 'boostOnThreshold'
      belowNum: number
      belowDen: number
      stats: AbilityStat[]
      stages: number
    }
  | {
      /** 替补时，每场一次，挡住同伴的致命伤并提升这些能力。 */
      kind: 'benchSave'
      stats: AbilityStat[]
      stages: number
    }
  | {
      /**
       * 上场时，随机一项能力提高 up 级，另一项降低 down 级。
       * 体力掉到一半以下时再发动一次，每场战斗只再发动这一次。
       */
      kind: 'gambleStages'
      up: number
      down: number
    }
  | {
      /**
       * 回合结束回复最大体力的 1/16。
       * 一场战斗里，第一次受到会扣体力的招式伤害时，防御和特防上升。
       * 一阶在累计挨了 3 次这样的伤害后，接下来 2 回合无法行动。
       * 连续攻击的每一击各算一次。反作用、中毒和混乱自伤不算。
       */
      kind: 'spring'
    }

export interface AbilityData {
  id: string
  name: string
  description: string
  effects: AbilityEffect[]
}

export const abilities: AbilityData[] = [
  {
    id: 'rich',
    name: '富哥',
    description: '满血时攻击和特攻提升 50%；体力低于一半时速度翻倍。',
    effects: [
      { kind: 'statMultiplier', condition: 'hpFull', stat: 'atk', multiplier: 1.5 },
      { kind: 'statMultiplier', condition: 'hpFull', stat: 'spa', multiplier: 1.5 },
      { kind: 'statMultiplier', condition: 'hpBelowHalf', stat: 'spe', multiplier: 2 },
    ],
  },
  {
    id: 'tianyi',
    name: '天意',
    description: '在场时，双方出手不受速度和先制度影响，各有 50% 率先行动；每个技能有 50% 落到自己身上。',
    effects: [
      { kind: 'turnOrder', mode: 'coinFlip' },
      { kind: 'randomTarget', selfTargetChance: 0.5 },
    ],
  },
  {
    id: 'yihuai',
    name: '一坏辈坏',
    description: '它造成的能力下降、异常状态和混乱，不会因为换场或清除技能消失。',
    effects: [{ kind: 'persistDebuffs' }],
  },
  {
    id: 'emberheart',
    name: '余烬',
    description: '体力降到三分之一或更少时，焰属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'flame', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'tidecore',
    name: '潮涌',
    description: '体力降到三分之一或更少时，潮属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'tide', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'mosshorn',
    name: '茂苔',
    description: '体力降到三分之一或更少时，叶属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'leaf', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'staticdown',
    name: '静电',
    description: '被物理招式打中时，有 30% 的几率让对方麻痹。',
    effects: [{ kind: 'contactStatus', status: 'paralysis', chance: 30 }],
  },
  {
    id: 'rockhide',
    name: '岩肤',
    description: '上场时，防御提高一级。',
    effects: [{ kind: 'entryStat', stat: 'def', stages: 1 }],
  },
  {
    id: 'frosthide',
    name: '霜肤',
    description: '不会被冰冻。',
    effects: [{ kind: 'statusImmunity', status: 'freeze' }],
  },
  {
    id: 'glimwing',
    name: '微光',
    description: '体力降到三分之一或更少时，光属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'gleam', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'tailwind',
    name: '顺风',
    description: '上场时，速度提高一级。',
    effects: [{ kind: 'entryStat', stat: 'spe', stages: 1 }],
  },
  {
    id: 'hardcase',
    name: '坚甲',
    description: '不会中毒，也不会中剧毒。',
    effects: [
      { kind: 'statusImmunity', status: 'poison' },
      { kind: 'statusImmunity', status: 'toxic' },
    ],
  },
  {
    id: 'frostbud',
    name: '寒芽',
    description: '体力降到三分之一或更少时，霜属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'frost', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'wisp',
    name: '鬼火',
    description: '被物理招式打中时，有 30% 的几率让对方灼伤。',
    effects: [{ kind: 'contactStatus', status: 'burn', chance: 30 }],
  },
  {
    id: 'charged',
    name: '带电',
    description: '被物理招式打中时，有 30% 的几率让对方麻痹。',
    effects: [{ kind: 'contactStatus', status: 'paralysis', chance: 30 }],
  },
  {
    id: 'dragonpress',
    name: '龙威',
    description: '上场时，攻击提高一级。',
    effects: [{ kind: 'entryStat', stat: 'atk', stages: 1 }],
  },
  {
    id: 'venomskin',
    name: '毒体',
    description: '不会中毒，也不会中剧毒。',
    effects: [
      { kind: 'statusImmunity', status: 'poison' },
      { kind: 'statusImmunity', status: 'toxic' },
    ],
  },
  {
    id: 'scalelight',
    name: '鳞光',
    description: '体力降到三分之一或更少时，光属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'gleam', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'searscale',
    name: '灼龙',
    description: '体力降到三分之一或更少时，焰属性招式的伤害变为 1.5 倍。',
    effects: [{ kind: 'typePower', type: 'flame', multiplier: 1.5, condition: 'hpAtMostThird' }],
  },
  {
    id: 'sourceless',
    name: '无源之思',
    description: '成功使出技能后，再随机使用一个自己还有 PP 的其他技能。追加技能的目标随机，且不会再次触发。',
    effects: [{ kind: 'extraMove', selfTargetChance: 0.5 }],
  },
  {
    id: 'reflect',
    name: '反射',
    description: '每场战斗一次。受到对手招式的直接伤害后如果还没倒下，回复等量体力，并对伤害来源造成一半伤害。',
    effects: [{ kind: 'reflectOnce' }],
  },
  {
    id: 'flamewill',
    name: '火之意志',
    description: '使用本系（焰、恶）的攻击招式时，先制度加 1。变化招式和其他属性不加。',
    effects: [{ kind: 'typePriority', type: 'flame', bonus: 1, damagingOnly: true }],
  },
  {
    id: 'chenzhi',
    name: '沉智',
    description: '对方有强化时，自己使用物理或特殊招式后，对应的攻击提高一级；对方的物理或特殊招式打到自己后，对应的防御提高一级。',
    effects: [
      {
        kind: 'boostFromFoeBoost',
        stages: 1,
        selfPhysical: 'atk',
        selfSpecial: 'spa',
        foePhysical: 'def',
        foeSpecial: 'spd',
      },
    ],
  },
  {
    id: 'nahow',
    name: '能奈我何',
    description: '满血时，会把自己打倒的直接伤害会留下 1 点体力。体力降到三分之一以下时，攻击和特攻各提高一级；回复到三分之一以上后再次降下，还会再提高。',
    effects: [
      { kind: 'endureFullHp' },
      { kind: 'boostOnThreshold', belowNum: 1, belowDen: 3, stats: ['atk', 'spa'], stages: 1 },
    ],
  },
  {
    id: 'moonwing',
    name: '月蝶之庇',
    description: '每场战斗一次。自己在替补席时，场上的同伴即将被打倒，就留下 1 点体力，并让它的攻击、防御、特攻、特防、速度各提高一级。',
    effects: [{ kind: 'benchSave', stats: ['atk', 'def', 'spa', 'spd', 'spe'], stages: 1 }],
  },
  {
    id: 'fraud',
    name: '欺诈',
    description: '上场时，随机一项能力提高 2 级，另一项降低 1 级。体力降到一半以下时，再这样变化一次，每场战斗只再发动一次。',
    effects: [{ kind: 'gambleStages', up: 2, down: 1 }],
  },
  {
    id: 'deity',
    name: '神明',
    description: '上场时，攻击、防御、特攻、特防、速度各提高 1 级。不会陷入中毒、剧毒或灼伤；上场时若已经中了，会治好。',
    effects: [
      { kind: 'entryStat', stat: 'atk', stages: 1 },
      { kind: 'entryStat', stat: 'def', stages: 1 },
      { kind: 'entryStat', stat: 'spa', stages: 1 },
      { kind: 'entryStat', stat: 'spd', stages: 1 },
      { kind: 'entryStat', stat: 'spe', stages: 1 },
      { kind: 'statusImmunity', status: 'poison' },
      { kind: 'statusImmunity', status: 'toxic' },
      { kind: 'statusImmunity', status: 'burn' },
    ],
  },
  {
    id: 'spring',
    name: '源源不息',
    description:
      '每个回合结束时，回复最大体力的 1/16。一场战斗中第一次受到会扣体力的招式伤害时，防御和特防各提高 1 级。累计受到 3 次这样的伤害后，接下来 2 回合无法行动。连续攻击的每一击各算一次。',
    effects: [{ kind: 'spring' }],
  },
  {
    id: 'huilan',
    name: '洄澜',
    description: '使用龙或潮属性的招式后，回复最大体力的 10%。打空了也算使用。被睡眠、畏缩挡住而没使出时不发动。',
    effects: [],
  },
  {
    id: 'godforce',
    name: '神之力',
    description:
      '每场战斗一次。首次受到对手招式伤害后，攻击、防御、特攻、特防、速度各提高 1 级。对手等级比自己高时，各提高 2 级。反作用、中毒和混乱自伤不算。连续攻击只算第一下。',
    effects: [],
  },
  {
    id: 'ironjaw',
    name: '铁颚',
    description: '使用虫属性物理招式时，伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'bug', multiplier: 1.2, condition: 'always', category: 'physical' }],
  },
  {
    id: 'swarm',
    name: '蜂群',
    description: '体力低于一半时，虫属性招式的伤害提高 30%。恰好一半不算。',
    effects: [{ kind: 'typePower', type: 'bug', multiplier: 1.3, condition: 'hpBelowHalf' }],
  },
  {
    id: 'sandarmor',
    name: '沙甲',
    description: '受到的特殊招式伤害降低 20%。',
    effects: [],
  },
  {
    id: 'mire',
    name: '泥沼',
    description: '自己的招式命中对手后，有 30% 的几率让对手的速度下降 1 级。',
    effects: [],
  },
]

const byId = new Map(abilities.map((ability) => [ability.id, ability]))

export function abilityById(id: string | null | undefined): AbilityData | undefined {
  if (!id) return undefined
  return byId.get(id)
}
