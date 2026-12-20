/**
 * 闯关外用点数买的装备。买下后一直留着。
 * 每件同一时间只能给一只灵兽。效果只在闯关里、而且只作用于带着它的那一只。
 */

import { types } from './types.ts'

export type EquipmentEffect =
  | { kind: 'healAfterFraction'; fraction: number }
  | { kind: 'ppAfter'; amount: number }
  | { kind: 'typePower'; type: string; percent: number }
  | { kind: 'doublesPower'; percent: number }
  | { kind: 'damageReduce'; percent: number }
  | { kind: 'critStage'; amount: number }
  | { kind: 'endTurnHeal'; fraction: number }
  | { kind: 'statusImmune'; statuses: Array<'poison' | 'toxic' | 'burn'> }
  | { kind: 'speedPercent'; percent: number }
  | { kind: 'exclusivePower'; percent: number }

export interface EquipmentData {
  id: string
  name: string
  description: string
  price: number
  effect: EquipmentEffect
}

const typeGear: EquipmentData[] = types.map((type) => ({
  id: `gear-${type.id}`,
  name: `${type.name}纹`,
  description: `${type.name}属性招式的伤害提高 15%。只作用于带着这件装备的灵兽。`,
  price: 250,
  effect: { kind: 'typePower', type: type.id, percent: 15 },
}))

export const equipment: EquipmentData[] = [
  {
    id: 'gear-salve',
    name: '战后药膏',
    description: '每场胜利后，带着它、还没倒下的灵兽回复最大体力的 15%。',
    price: 300,
    effect: { kind: 'healAfterFraction', fraction: 0.15 },
  },
  {
    id: 'gear-ether',
    name: '战后香丸',
    description: '每场胜利后，带着它的灵兽每个技能回复 2 点 PP。倒下了也回复。',
    price: 300,
    effect: { kind: 'ppAfter', amount: 2 },
  },
  ...typeGear,
  {
    id: 'gear-doubles',
    name: '双打徽章',
    description: '双打中，带着它的灵兽招式伤害提高 20%。单打中不生效。',
    price: 350,
    effect: { kind: 'doublesPower', percent: 20 },
  },
  {
    id: 'gear-plate',
    name: '铁壁甲',
    description: '带着它的灵兽受到的招式伤害降低 10%。',
    price: 350,
    effect: { kind: 'damageReduce', percent: 10 },
  },
  {
    id: 'gear-crit',
    name: '会心坠',
    description: '带着它的灵兽要害等级提高 1。',
    price: 400,
    effect: { kind: 'critStage', amount: 1 },
  },
  {
    id: 'gear-spring',
    name: '回春珠',
    description: '带着它的灵兽每个回合结束回复最大体力的 1/16。',
    price: 400,
    effect: { kind: 'endTurnHeal', fraction: 1 / 16 },
  },
  {
    id: 'gear-clean',
    name: '净身符',
    description: '带着它的灵兽免疫中毒、剧毒和灼伤。',
    price: 350,
    effect: { kind: 'statusImmune', statuses: ['poison', 'toxic', 'burn'] },
  },
  {
    id: 'gear-boots',
    name: '先制靴',
    description: '带着它的灵兽速度提高 10%。',
    price: 450,
    effect: { kind: 'speedPercent', percent: 10 },
  },
  {
    id: 'gear-exclusive',
    name: '专属徽',
    description: '带着它的灵兽专属技能伤害提高 20%。',
    price: 500,
    effect: { kind: 'exclusivePower', percent: 20 },
  },
]

const byId = new Map(equipment.map((item) => [item.id, item]))

export function equipmentById(id: string | undefined): EquipmentData | undefined {
  if (!id) return undefined
  return byId.get(id)
}

/** 带着的属性纹给这招的伤害加成。没有就是 0。 */
export function equipmentTypePercent(id: string | undefined, moveType: string): number {
  const item = equipmentById(id)
  if (!item || item.effect.kind !== 'typePower' || item.effect.type !== moveType) return 0
  return item.effect.percent
}

export function equipmentEffect(id: string | undefined): EquipmentEffect | null {
  return equipmentById(id)?.effect ?? null
}
