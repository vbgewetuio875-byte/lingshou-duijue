/**
 * 绝品和神品的特性觉醒。一阶就是特性原来的效果。
 * 没写进存档的阶段当作一阶。
 */

export const abilityAwakenRules = {
  stage2Cost: 1000,
  stage3Cost: 2000,
  stage3Talents: ['elite', 'superb'],
}

export const abilityStageText: Record<string, { stage2: string; stage3: string }> = {
  flamewill: {
    stage2: '使用本系（焰、恶）招式时先制度加一，使用本系（焰、恶）物攻招式伤害增加 20%。',
    stage3: '使用本系（焰、恶）招式时无视其他招式必定先手，使用本系（焰、恶）物攻招式伤害增加 30%。',
  },
  rich: {
    stage2: '满血时攻击和特攻变为 1.75 倍，体力低于一半时速度变为 2.5 倍。',
    stage3: '满血时攻击和特攻变为 2 倍，体力低于一半时速度变为 3 倍。',
  },
  tianyi: {
    stage2: '出手顺序仍是各 50%。自己用的技能不会打到自己，对方用的技能仍有 50% 打到对方自己。',
    stage3: '自己 75% 先出手。自己用的技能不会打到自己，对方用的技能有 50% 打到对方自己。',
  },
  yihuai: {
    stage2: '它造成的能力下降、异常状态和混乱，不会因为换场或清除技能消失。',
    stage3: '同一坏辈坏，并且它让对方能力下降时多降 1 级。',
  },
  searscale: {
    stage2: '体力一半以下时，焰招式伤害变为 1.5 倍。',
    stage3: '体力一半以下时，焰招式伤害变为 2 倍。',
  },
  sourceless: {
    stage2: '出招后追加一个随机技能，追加的技能有 25% 打到自己。',
    stage3: '出招后追加一个随机技能，追加的技能必定打到对手。',
  },
  reflect: {
    stage2: '每场一次。受伤后回满体力，并反弹一半伤害。',
    stage3: '每场一次。受伤后回满体力，并反弹全部伤害。',
  },
  chenzhi: {
    stage2: '对方有强化时，自己使用物理或特殊招式后，对应的攻击或特攻提高一级。',
    stage3: '自己使用物理或特殊招式后，对应的攻击或特攻提高一级。不再要求对方有强化。',
  },
  nahow: {
    stage2: '体力一半以上时能扛住致命一击，留下 1 点体力。低于三分之一时攻击和特攻提高 2 级。',
    stage3: '每场一次，不管剩多少体力都能扛住致命一击，留下 1 点体力。低于三分之一时攻击和特攻提高 2 级。',
  },
  moonwing: {
    stage2: '每场一次。替补时救下同伴，留下 1 点体力，同伴五项能力提高 2 级。',
    stage3: '每场一次。替补时救下同伴，留下 1 点体力，同伴五项能力提高 3 级。',
  },
  fraud: {
    stage2: '上场时随机一项能力提高 2 级，不再下降。体力降到一半以下时再发动一次。',
    stage3: '上场时随机两项能力各提高 2 级，不再下降。体力降到一半以下时再发动一次。',
  },
  deity: {
    stage2: '上场时五项能力各提高 2 级。不会陷入中毒、剧毒或灼伤。',
    stage3: '上场时五项能力各提高 3 级。不会陷入中毒、剧毒、灼伤、麻痹、冰冻或睡眠。',
  },
  spring: {
    stage2: '每个回合结束时，回复最大体力的 1/16。第一次受到会扣体力的招式伤害时，防御和特防各提高 1 级。不再会因为挨打而无法行动。',
    stage3: '每个回合结束时，回复最大体力的 1/16。第一次受到会扣体力的招式伤害时，防御和特防各提高 2 级。不再会因为挨打而无法行动。',
  },
  huilan: {
    stage2: '使用任意招式后，回复最大体力的 10%。打空了也算使用。被挡住而没使出时不发动。',
    stage3: '使用任意招式后，回复最大体力的 10%，并且命中提高 1 级。打空了也算使用。被挡住而没使出时不发动。',
  },
  godforce: {
    stage2: '每场战斗一次。首次受到对手招式伤害后，攻击、防御、特攻、特防、速度各提高 2 级。对手等级比自己高时，各提高 4 级。',
    stage3: '每场战斗一次。首次受到对手招式伤害后，攻击、防御、特攻、特防、速度各提高 3 级。对手等级比自己高时，各提高 6 级。',
  },
}

export type AbilityStage = 1 | 2 | 3

export function abilityStage(value: number | undefined): AbilityStage {
  if (value === 2) return 2
  if (value === 3) return 3
  return 1
}

export function abilityBattleName(name: string, stage: number | undefined): string {
  const current = abilityStage(stage)
  if (current === 2) return `${name}〔二阶〕`
  if (current === 3) return `${name}〔三阶〕`
  return name
}

export function abilityStageDescription(abilityId: string, stage: number | undefined, base: string): string {
  const text = abilityStageText[abilityId]
  const current = abilityStage(stage)
  if (!text || current === 1) return base
  return current === 2 ? text.stage2 : text.stage3
}
