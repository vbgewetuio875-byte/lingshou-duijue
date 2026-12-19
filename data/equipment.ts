/**
 * 闯关外用点数买的装备。买下后一直留着。
 * 每件同一时间只能给一只灵兽。效果只在闯关里、而且只作用于带着它的那一只。
 */

import { types } from './types.ts'

export type EquipmentEffect =
  | { kind: 'healAfterFraction'; fraction: number }
  | { kind: 'ppAfter'; amount: number }
  | { kind: 'typePower'; type: string; percent: number }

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
