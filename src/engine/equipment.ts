import { equipment, equipmentById, type EquipmentData } from '../../data/equipment.ts'
import type { MetaStats } from './save.ts'

export function buyEquipment(
  meta: MetaStats,
  id: string,
): { ok: true; meta: MetaStats } | { ok: false; error: string } {
  const item = equipmentById(id)
  if (!item) return { ok: false, error: '没有这件装备。' }
  if (meta.equipment.includes(id)) return { ok: false, error: '已经买过了。' }
  if (meta.points < item.price) return { ok: false, error: '点数不够。' }
  return {
    ok: true,
    meta: { ...meta, points: meta.points - item.price, equipment: [...meta.equipment, id] },
  }
}

/** 一件装备同时只给一只。再给另一只时，会从原来那只身上卸下。 */
export function assignEquipment(
  loadout: Readonly<Record<string, string>>,
  speciesId: string,
  equipmentId: string | null,
): Record<string, string> {
  const next: Record<string, string> = {}
  for (const [pet, gear] of Object.entries(loadout)) {
    if (pet === speciesId) continue
    if (equipmentId && gear === equipmentId) continue
    next[pet] = gear
  }
  if (equipmentId) next[speciesId] = equipmentId
  return next
}

export function equipmentCatalog(): EquipmentData[] {
  return equipment
}
