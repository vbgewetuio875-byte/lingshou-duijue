/**
 * 性格。影响五项战斗能力（不影响 HP）。
 *
 * - plus  该项 ×1.1（向下取整）
 * - minus 该项 ×0.9（向下取整）
 * - 两者相同，或都是 null：中性，全部 ×1
 *
 * 灵兽的 nature 字段填这里的 id。不写则视为认真（中性）。
 * 下面是主系列同名性格的加减项，只是名字借来用，方便记忆。
 */

export type NatureStat = 'atk' | 'def' | 'spa' | 'spd' | 'spe'

export interface NatureData {
  id: string
  name: string
  plus: NatureStat | null
  minus: NatureStat | null
}

export const natures: NatureData[] = [
  { id: 'hardy', name: '勤奋', plus: null, minus: null },
  { id: 'lonely', name: '怕寂寞', plus: 'atk', minus: 'def' },
  { id: 'brave', name: '勇敢', plus: 'atk', minus: 'spe' },
  { id: 'adamant', name: '固执', plus: 'atk', minus: 'spa' },
  { id: 'naughty', name: '顽皮', plus: 'atk', minus: 'spd' },
  { id: 'bold', name: '大胆', plus: 'def', minus: 'atk' },
  { id: 'docile', name: '坦率', plus: null, minus: null },
  { id: 'relaxed', name: '悠闲', plus: 'def', minus: 'spe' },
  { id: 'impish', name: '淘气', plus: 'def', minus: 'spa' },
  { id: 'lax', name: '乐天', plus: 'def', minus: 'spd' },
  { id: 'timid', name: '胆小', plus: 'spe', minus: 'atk' },
  { id: 'hasty', name: '急躁', plus: 'spe', minus: 'def' },
  { id: 'serious', name: '认真', plus: null, minus: null },
  { id: 'jolly', name: '爽朗', plus: 'spe', minus: 'spa' },
  { id: 'naive', name: '天真', plus: 'spe', minus: 'spd' },
  { id: 'modest', name: '内敛', plus: 'spa', minus: 'atk' },
  { id: 'mild', name: '慢吞吞', plus: 'spa', minus: 'def' },
  { id: 'quiet', name: '冷静', plus: 'spa', minus: 'spe' },
  { id: 'bashful', name: '害羞', plus: null, minus: null },
  { id: 'rash', name: '马虎', plus: 'spa', minus: 'spd' },
  { id: 'calm', name: '温和', plus: 'spd', minus: 'atk' },
  { id: 'gentle', name: '温顺', plus: 'spd', minus: 'def' },
  { id: 'sassy', name: '自大', plus: 'spd', minus: 'spe' },
  { id: 'careful', name: '慎重', plus: 'spd', minus: 'spa' },
  { id: 'quirky', name: '浮躁', plus: null, minus: null },
]

export function natureById(id: string | undefined): NatureData | undefined {
  if (!id) return undefined
  return natures.find((nature) => nature.id === id)
}
