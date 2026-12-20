/**
 * 闯关遗物。只在这一趟里生效，下一趟清空。
 *
 * 携带上限是 data/campaign.ts 的 runRules.relicMax（5）。
 * 商店里的旧遗物（焰纹、潮纹那些）占同一个名额。
 * 新遗物在强敌和关主胜利后一定出现三选一；奇遇「没上锁的匣子」也会出现。
 * 已经满 5 件时，要选一件卸下，也可以放弃新的这件。
 *
 * 稀有度权重（合计 100）。数字越大越容易出。
 * 野路不直接给遗物。强敌和关主用下面两行。奇遇用 event。
 *   elite：普通 40，稀有 34，史诗 18，传奇 8
 *   boss： 普通 18，稀有 32，史诗 32，传奇 18
 *   event：普通 55，稀有 28，史诗 13，传奇 4
 */

export type RelicRarity = 'common' | 'rare' | 'epic' | 'legendary'

export const relicRarityName: Record<RelicRarity, string> = {
  common: '普通',
  rare: '稀有',
  epic: '史诗',
  legendary: '传奇',
}

export const relicRarityColor: Record<RelicRarity, string> = {
  common: '#9aa3ad',
  rare: '#5b8def',
  epic: '#a06ad4',
  legendary: '#e6b15c',
}

export const relicWeights: Record<'elite' | 'boss' | 'event', Record<RelicRarity, number>> = {
  elite: { common: 40, rare: 34, epic: 18, legendary: 8 },
  boss: { common: 18, rare: 32, epic: 32, legendary: 18 },
  event: { common: 55, rare: 28, epic: 13, legendary: 4 },
}

export type RelicEffect =
  | { kind: 'typePower'; type: string; percent: number }
  | { kind: 'allPower'; percent: number }
  | { kind: 'exp'; percent: number }
  | { kind: 'money'; percent: number }
  | { kind: 'healAfter'; amount: number }
  | { kind: 'healAfterFraction'; fraction: number }
  | { kind: 'startStage'; stat: 'atk' | 'def' | 'spa' | 'spd' | 'spe'; stages: number }
  | { kind: 'critStage'; amount: number }
  | { kind: 'lowPower'; maxPower: number; bonus: number }
  | { kind: 'exclusivePower'; percent: number }
  | { kind: 'contactStatus'; status: 'burn' | 'poison' | 'paralysis'; chance: number }
  | { kind: 'guardOnce' }
  | { kind: 'foeFaintHeal'; amount: number }
  | { kind: 'foeFaintFraction'; fraction: number }
  | { kind: 'endTurnHeal'; fraction: number }
  | { kind: 'ppAfter'; amount: number }
  | { kind: 'switchStages'; stages: number }
  | { kind: 'recruitLevel'; amount: number }
  | { kind: 'damageReduce'; percent: number }
  | { kind: 'winMoney'; amount: number }
  | { kind: 'ppOnMove'; amount: number }
  | { kind: 'statusWard'; chance: number }
  | { kind: 'switchHeal'; fraction: number }
  | { kind: 'lowHpPower'; percent: number }
  | { kind: 'firstStrike'; percent: number }
  | { kind: 'statusHunt'; percent: number }
  | { kind: 'endTurnCure' }
  | { kind: 'flinchWard' }
  | { kind: 'critHeal'; fraction: number }
  | { kind: 'recoilReduce'; percent: number }
  | { kind: 'doublesPairPower'; percent: number }
  | { kind: 'spreadPower'; percent: number }
  | { kind: 'statDropWard'; chance: number }
  | { kind: 'doublesDamageReduce'; percent: number }
  | { kind: 'allyFaintBoost' }
  | { kind: 'purifyOnce' }
  | { kind: 'multiHitPower'; percent: number }
  | { kind: 'voluntarySwitchSpe'; stages: number }
  | { kind: 'doublesStartGuard' }
  | { kind: 'statusMoveHeal'; fraction: number }
  | { kind: 'underlevelPower'; percent: number }
  | { kind: 'doublesArmy'; percent: number }
  | { kind: 'reviveFainted'; fraction: number }
  | { kind: 'critMultiplier'; num: number; den: number }

export interface RelicData {
  id: string
  name: string
  rarity: RelicRarity
  description: string
  effects: RelicEffect[]
}

export const relics: RelicData[] = [
  {
    id: 'bead-flame',
    name: '焰纹珠',
    rarity: 'common',
    description: '焰属性招式的伤害提高 12%。',
    effects: [{ kind: 'typePower', type: 'flame', percent: 12 }],
  },
  {
    id: 'bead-tide',
    name: '潮纹珠',
    rarity: 'common',
    description: '潮属性招式的伤害提高 12%。',
    effects: [{ kind: 'typePower', type: 'tide', percent: 12 }],
  },
  {
    id: 'salve',
    name: '小药膏',
    rarity: 'common',
    description: '每场胜利后，还没倒下的灵兽回复 6 点体力。',
    effects: [{ kind: 'healAfter', amount: 6 }],
  },
  {
    id: 'booklet',
    name: '薄册',
    rarity: 'common',
    description: '战斗获得的经验提高 15%。',
    effects: [{ kind: 'exp', percent: 15 }],
  },
  {
    id: 'coin',
    name: '铜钱结',
    rarity: 'common',
    description: '战斗奖励里的钱提高 20%。',
    effects: [{ kind: 'money', percent: 20 }],
  },
  {
    id: 'edge',
    name: '开刃',
    rarity: 'common',
    description: '你的招式要害等级提高 1。',
    effects: [{ kind: 'critStage', amount: 1 }],
  },
  {
    id: 'pebble',
    name: '轻击石',
    rarity: 'common',
    description: '威力不超过 50 的攻击招式，威力再加 10。',
    effects: [{ kind: 'lowPower', maxPower: 50, bonus: 10 }],
  },
  {
    id: 'incense',
    name: '回气香',
    rarity: 'common',
    description: '每场胜利后，还没倒下的灵兽回复最大体力的 1/10。',
    effects: [{ kind: 'healAfterFraction', fraction: 1 / 10 }],
  },
  {
    id: 'sprout-charm',
    name: '叶芽坠',
    rarity: 'rare',
    description: '叶属性招式的伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'leaf', percent: 20 }],
  },
  {
    id: 'spark-bead',
    name: '雷珠',
    rarity: 'rare',
    description: '雷属性招式的伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'spark', percent: 20 }],
  },
  {
    id: 'stone-seal',
    name: '岩印',
    rarity: 'rare',
    description: '岩属性招式的伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'stone', percent: 20 }],
  },
  {
    id: 'bug-charm',
    name: '虫纹',
    rarity: 'rare',
    description: '虫属性招式的伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'bug', percent: 20 }],
  },
  {
    id: 'ground-seal',
    name: '地纹',
    rarity: 'rare',
    description: '地面属性招式的伤害提高 20%。',
    effects: [{ kind: 'typePower', type: 'ground', percent: 20 }],
  },
  {
    id: 'victor',
    name: '愈战',
    rarity: 'rare',
    description: '打倒对手的瞬间，场上的灵兽回复 12 点体力。',
    effects: [{ kind: 'foeFaintHeal', amount: 12 }],
  },
  {
    id: 'needle',
    name: '毒针匣',
    rarity: 'rare',
    description: '你的物理招式打中对手时，有 20% 几率让它中毒。',
    effects: [{ kind: 'contactStatus', status: 'poison', chance: 20 }],
  },
  {
    id: 'bell',
    name: '招募铃',
    rarity: 'rare',
    description: '招募来的灵兽等级额外 +2。',
    effects: [{ kind: 'recruitLevel', amount: 2 }],
  },
  {
    id: 'page',
    name: '余页',
    rarity: 'rare',
    description: '每场胜利后，每只上过场的灵兽，每个技能回复 2 点 PP。',
    effects: [{ kind: 'ppAfter', amount: 2 }],
  },
  {
    id: 'drum',
    name: '开场鼓',
    rarity: 'epic',
    description: '对战开始时，场上的灵兽攻击和特攻各提高 1 级。',
    effects: [
      { kind: 'startStage', stat: 'atk', stages: 1 },
      { kind: 'startStage', stat: 'spa', stages: 1 },
    ],
  },
  {
    id: 'frostmail',
    name: '霜甲',
    rarity: 'epic',
    description: '对战开始时，场上的灵兽防御和特防各提高 1 级。',
    effects: [
      { kind: 'startStage', stat: 'def', stages: 1 },
      { kind: 'startStage', stat: 'spd', stages: 1 },
    ],
  },
  {
    id: 'core',
    name: '不灭芯',
    rarity: 'epic',
    description: '每场战斗一次。招式伤害即将打倒你的灵兽时，留下 1 点体力。中毒、反作用和混乱自伤不算。',
    effects: [{ kind: 'guardOnce' }],
  },
  {
    id: 'shade-lamp',
    name: '影灯',
    rarity: 'epic',
    description: '影属性招式的伤害提高 25%。',
    effects: [{ kind: 'typePower', type: 'shade', percent: 25 }],
  },
  {
    id: 'seal',
    name: '专属印',
    rarity: 'epic',
    description: '专属技能的伤害提高 25%。',
    effects: [{ kind: 'exclusivePower', percent: 25 }],
  },
  {
    id: 'tidebreath',
    name: '潮息',
    rarity: 'epic',
    description: '每个回合结束时，场上还没倒下的灵兽回复最大体力的 1/16。',
    effects: [{ kind: 'endTurnHeal', fraction: 1 / 16 }],
  },
  {
    id: 'vase',
    name: '万象瓶',
    rarity: 'legendary',
    description: '所有属性的攻击招式伤害提高 10%。',
    effects: [{ kind: 'allPower', percent: 10 }],
  },
  {
    id: 'cycle',
    name: '轮回叶',
    rarity: 'legendary',
    description: '同伴倒下后，替补上场时攻击、防御、特攻、特防、速度各提高 1 级。',
    effects: [{ kind: 'switchStages', stages: 1 }],
  },
  {
    id: 'lastbell',
    name: '终焉钟',
    rarity: 'legendary',
    description: '打倒对手的瞬间，场上的灵兽回复最大体力的 1/4。',
    effects: [{ kind: 'foeFaintFraction', fraction: 1 / 4 }],
  },
  {
    id: 'balance',
    name: '天衡',
    rarity: 'legendary',
    description: '对战开始时，场上的灵兽攻击、特攻、速度各提高 1 级。',
    effects: [
      { kind: 'startStage', stat: 'atk', stages: 1 },
      { kind: 'startStage', stat: 'spa', stages: 1 },
      { kind: 'startStage', stat: 'spe', stages: 1 },
    ],
  },
  {
    id: 'scripture',
    name: '绝学卷',
    rarity: 'legendary',
    description: '专属技能的伤害提高 40%，并且要害等级提高 1。',
    effects: [
      { kind: 'exclusivePower', percent: 40 },
      { kind: 'critStage', amount: 1 },
    ],
  },
  {
    id: 'hide',
    name: '厚皮',
    rarity: 'common',
    description: '你受到的招式伤害降低 10%。中毒、反作用和混乱自伤不算。',
    effects: [{ kind: 'damageReduce', percent: 10 }],
  },
  {
    id: 'bounty',
    name: '赏钱',
    rarity: 'common',
    description: '每场胜利额外得到 20 钱。',
    effects: [{ kind: 'winMoney', amount: 20 }],
  },
  {
    id: 'echo',
    name: '回响',
    rarity: 'common',
    description: '你使出招式后，该招式回复 1 点 PP。',
    effects: [{ kind: 'ppOnMove', amount: 1 }],
  },
  {
    id: 'cleanse',
    name: '净心',
    rarity: 'rare',
    description: '你的灵兽即将陷入异常时，有 40% 的几率挡下。',
    effects: [{ kind: 'statusWard', chance: 40 }],
  },
  {
    id: 'return-rope',
    name: '归位',
    rarity: 'rare',
    description: '你主动换上场时，新上场的灵兽回复最大体力的 15%。',
    effects: [{ kind: 'switchHeal', fraction: 0.15 }],
  },
  {
    id: 'laststand',
    name: '背水',
    rarity: 'rare',
    description: '你的灵兽体力低于一半时，招式伤害提高 20%。',
    effects: [{ kind: 'lowHpPower', percent: 20 }],
  },
  {
    id: 'opener',
    name: '先发',
    rarity: 'epic',
    description: '每场战斗，你的第一下攻击伤害提高 25%。',
    effects: [{ kind: 'firstStrike', percent: 25 }],
  },
  {
    id: 'opening',
    name: '趁虚',
    rarity: 'epic',
    description: '对手处于异常状态时，你的招式伤害提高 20%。',
    effects: [{ kind: 'statusHunt', percent: 20 }],
  },
  {
    id: 'dew',
    name: '清露',
    rarity: 'epic',
    description: '每个回合结束，治好你场上灵兽的异常。',
    effects: [{ kind: 'endTurnCure' }],
  },
  {
    id: 'steady',
    name: '定心',
    rarity: 'legendary',
    description: '你的灵兽不会畏缩。',
    effects: [{ kind: 'flinchWard' }],
  },
  {
    id: 'critsip',
    name: '要害回',
    rarity: 'legendary',
    description: '你打出要害时，回复造成伤害的 1/4。',
    effects: [{ kind: 'critHeal', fraction: 0.25 }],
  },
  {
    id: 'brace',
    name: '稳身',
    rarity: 'legendary',
    description: '你受到的反作用伤害降低 50%。',
    effects: [{ kind: 'recoilReduce', percent: 50 }],
  },
  {
    id: 'side-rope',
    name: '并肩绳',
    rarity: 'common',
    description: '双打中，己方场上有两只时，己方招式伤害提高 10%。单打中不生效。',
    effects: [{ kind: 'doublesPairPower', percent: 10 }],
  },
  {
    id: 'scatter-talisman',
    name: '散击符',
    rarity: 'common',
    description: '己方群体招式的伤害提高 15%。',
    effects: [{ kind: 'spreadPower', percent: 15 }],
  },
  {
    id: 'steady-strap',
    name: '稳扎带',
    rarity: 'common',
    description: '对手让你的灵兽能力下降时，有 25% 几率无效。',
    effects: [{ kind: 'statDropWard', chance: 25 }],
  },
  {
    id: 'thin-plate',
    name: '薄甲片',
    rarity: 'common',
    description: '双打中，己方受到的招式伤害降低 8%。单打中不生效。',
    effects: [{ kind: 'doublesDamageReduce', percent: 8 }],
  },
  {
    id: 'aid-bell',
    name: '援护铃',
    rarity: 'rare',
    description: '双打中队友倒下时，仍在场的己方灵兽攻击和特攻各提高 1 级。单打中不生效。',
    effects: [{ kind: 'allyFaintBoost' }],
  },
  {
    id: 'purify-dew',
    name: '净化露',
    rarity: 'rare',
    description: '每场战斗一次，己方灵兽陷入异常状态时立刻解除。',
    effects: [{ kind: 'purifyOnce' }],
  },
  {
    id: 'combo-feather',
    name: '连击羽',
    rarity: 'rare',
    description: '己方连续攻击招式的每一击伤害提高 15%。',
    effects: [{ kind: 'multiHitPower', percent: 15 }],
  },
  {
    id: 'swap-talisman',
    name: '换位符',
    rarity: 'rare',
    description: '你主动换上场时，新上场的灵兽速度提高 1 级。',
    effects: [{ kind: 'voluntarySwitchSpe', stages: 1 }],
  },
  {
    id: 'twin-seal',
    name: '双生印',
    rarity: 'epic',
    description: '双打开始时，己方场上灵兽防御和特防各提高 1 级。单打中不生效。',
    effects: [{ kind: 'doublesStartGuard' }],
  },
  {
    id: 'resonance',
    name: '共鸣石',
    rarity: 'epic',
    description: '己方使用变化招式后，该灵兽回复最大体力的 8%。',
    effects: [{ kind: 'statusMoveHeal', fraction: 0.08 }],
  },
  {
    id: 'headwind',
    name: '逆风旗',
    rarity: 'epic',
    description: '对手等级高于你的灵兽时，你的灵兽招式伤害提高 20%。',
    effects: [{ kind: 'underlevelPower', percent: 20 }],
  },
  {
    id: 'army-banner',
    name: '万军旗',
    rarity: 'legendary',
    description: '双打中，己方全体招式伤害提高 15%，并且己方群体招式不再受 0.75 倍削减。单打中不生效。',
    effects: [{ kind: 'doublesArmy', percent: 15 }],
  },
  {
    id: 'lamp',
    name: '长明灯',
    rarity: 'legendary',
    description: '每场战斗结束时，已倒下的己方灵兽以最大体力的 25% 复活。闯关中有效。',
    effects: [{ kind: 'reviveFainted', fraction: 0.25 }],
  },
  {
    id: 'fate-pearl',
    name: '天命珠',
    rarity: 'legendary',
    description: '己方灵兽的要害造成 1.75 倍伤害。',
    effects: [{ kind: 'critMultiplier', num: 7, den: 4 }],
  },
]

const byId = new Map(relics.map((relic) => [relic.id, relic]))

export function relicById(id: string): RelicData | undefined {
  return byId.get(id)
}
