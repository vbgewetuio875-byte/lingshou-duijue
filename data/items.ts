/**
 * 闯关道具。对战模式没有背包。
 *
 * use
 *   field   只能在路线、商店、休息、奖励界面用。用掉不占回合。
 *   battle  只能在战斗中用，用掉本回合，对手仍会出招。
 *   both    两种场合都能用。战斗中同样占用回合。
 *   held    遗物。买下或领到后装备，不占背包格，效果一直在。
 *
 * effect
 *   heal          回复固定体力。超上限的部分去掉。
 *   healFraction  回复最大体力的比例，1 就是回满。
 *   cureStatus    治愈主要异常。
 *   revive        让倒下的灵兽以一定比例的体力回来。
 *   restorePp     这只灵兽每个技能回复这么多 PP。
 *   statStage     战斗内给能力等级。只对场上那只有效。
 *   rareCandy     升 1 级。只在战斗外用，因为第五招要先问替换。
 *   recruit       随机邀请一只不在队伍里的灵兽，等级接近队伍平均。队伍满 6 只时要替换或放弃。
 *   damageType    遗物。该属性的招式伤害 +percent%。
 *   healAfterBattle 遗物。每场胜利后，没倒下的灵兽回复这么多体力。
 *   expBoost      遗物。经验 +percent%。
 *   moneyBoost    遗物。奖励里的钱 +percent%。
 *
 * price  商店售价。shop 为 false 的不会进货，但奖励仍可能抽到。
 */

import type { StageStat } from './moves.ts'

export type ItemUse = 'field' | 'battle' | 'both' | 'held'

export type ItemEffect =
  | { kind: 'heal'; amount: number }
  | { kind: 'healFraction'; fraction: number }
  | { kind: 'cureStatus' }
  | { kind: 'revive'; fraction: number }
  | { kind: 'restorePp'; amount: number }
  | { kind: 'statStage'; stat: StageStat; stages: number }
  | { kind: 'rareCandy' }
  | { kind: 'recruit' }
  | { kind: 'damageType'; type: string; percent: number }
  | { kind: 'healAfterBattle'; amount: number }
  | { kind: 'expBoost'; percent: number }
  | { kind: 'moneyBoost'; percent: number }

export interface ItemData {
  id: string
  name: string
  description: string
  price: number
  shop: boolean
  use: ItemUse
  effect: ItemEffect
}

export const items: ItemData[] = [
  {
    id: 'potion',
    name: '伤药',
    description: '回复 20 点体力。',
    price: 40,
    shop: true,
    use: 'both',
    effect: { kind: 'heal', amount: 20 },
  },
  {
    id: 'superpotion',
    name: '好伤药',
    description: '回复 60 点体力。',
    price: 120,
    shop: true,
    use: 'both',
    effect: { kind: 'heal', amount: 60 },
  },
  {
    id: 'fullrestore',
    name: '全满药',
    description: '体力回满，并治愈异常。',
    price: 220,
    shop: true,
    use: 'both',
    effect: { kind: 'healFraction', fraction: 1 },
  },
  {
    id: 'antidote',
    name: '万能药',
    description: '治愈烧伤、中毒、麻痹、睡眠和冰冻。',
    price: 60,
    shop: true,
    use: 'both',
    effect: { kind: 'cureStatus' },
  },
  {
    id: 'revive',
    name: '复活草',
    description: '让倒下的灵兽以一半体力回来。',
    price: 160,
    shop: true,
    use: 'both',
    effect: { kind: 'revive', fraction: 1 / 2 },
  },
  {
    id: 'ether',
    name: 'PP 剂',
    description: '这只灵兽的每个技能回复 10 点 PP。',
    price: 90,
    shop: true,
    use: 'both',
    effect: { kind: 'restorePp', amount: 10 },
  },
  {
    id: 'xattack',
    name: '力量强化',
    description: '战斗中让场上灵兽的攻击大幅提高。占用本回合。',
    price: 100,
    shop: true,
    use: 'battle',
    effect: { kind: 'statStage', stat: 'atk', stages: 2 },
  },
  {
    id: 'xspeed',
    name: '速度强化',
    description: '战斗中让场上灵兽的速度大幅提高。占用本回合。',
    price: 100,
    shop: true,
    use: 'battle',
    effect: { kind: 'statStage', stat: 'spe', stages: 2 },
  },
  {
    id: 'candy',
    name: '稀有糖果',
    description: '立刻升 1 级。只能在战斗外使用。',
    price: 280,
    shop: true,
    use: 'field',
    effect: { kind: 'rareCandy' },
  },
  {
    id: 'pact',
    name: '灵契',
    description: '邀请一只还没入队的灵兽。等级接近队伍平均。队伍满了就要换下一只。',
    price: 360,
    shop: true,
    use: 'field',
    effect: { kind: 'recruit' },
  },
  {
    id: 'relic-flame',
    name: '焰纹',
    description: '遗物。焰属性招式伤害提高 10%。',
    price: 240,
    shop: true,
    use: 'held',
    effect: { kind: 'damageType', type: 'flame', percent: 10 },
  },
  {
    id: 'relic-tide',
    name: '潮纹',
    description: '遗物。潮属性招式伤害提高 10%。',
    price: 240,
    shop: true,
    use: 'held',
    effect: { kind: 'damageType', type: 'tide', percent: 10 },
  },
  {
    id: 'relic-salve',
    name: '泉纹',
    description: '遗物。每场胜利后，没倒下的灵兽回复 8 点体力。',
    price: 200,
    shop: true,
    use: 'held',
    effect: { kind: 'healAfterBattle', amount: 8 },
  },
  {
    id: 'relic-book',
    name: '残页',
    description: '遗物。获得的经验提高 20%。',
    price: 220,
    shop: true,
    use: 'held',
    effect: { kind: 'expBoost', percent: 20 },
  },
  {
    id: 'relic-coin',
    name: '钱串',
    description: '遗物。战斗奖励里的钱提高 25%。',
    price: 180,
    shop: true,
    use: 'held',
    effect: { kind: 'moneyBoost', percent: 25 },
  },
]

const byId = new Map(items.map((item) => [item.id, item]))

export function itemById(id: string): ItemData | undefined {
  return byId.get(id)
}
