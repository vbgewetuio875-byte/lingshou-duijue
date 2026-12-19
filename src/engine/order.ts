import { applyAbilityStat } from './ability.ts'
import { stageOf, type BattleMon } from './model.ts'
import type { Rng } from './rng.ts'
import { applyStage } from './stats.ts'

export interface OrderItem {
  side: 'player' | 'foe'
  kind: 'move' | 'switch' | 'item'
  index: number
  itemId?: string
  /** 双打站位。单打缺省 0。 */
  slot?: number
  targetSide?: 'player' | 'foe'
  targetSlot?: number
  /** 招式先制度。换场不看这个值，换场整体先于招式。 */
  priority: number
  /** 大于 0 时排在一切普通先制之上。两边相同再比速度。 */
  priorityClass?: number
  /** 已经算过能力等级和麻痹的速度。 */
  speed: number
}

/**
 * 速度：先能力等级，再特性（按当前 HP），最后麻痹变为 1/4。
 * 第五世代麻痹向下取整，最低 1。其他异常不影响速度。
 */
export function effectiveSpeed(mon: BattleMon): number {
  let speed = applyAbilityStat(mon, 'spe', applyStage(mon.stats.spe, stageOf(mon, 'spe')))
  if (mon.status === 'paralysis') speed = Math.floor(speed / 4)
  return Math.max(1, speed)
}

/**
 * 换场和使用道具先于任何招式（包括先制 +1 以上）。
 * 同一组里先制度高的先动，然后速度高的先动。
 * 仍然相同就用 rng 给每个动作一个平手键，小的先动。每回合重掷。
 */
function compareActions(
  a: { item: OrderItem; tie: number; switching: boolean },
  b: { item: OrderItem; tie: number; switching: boolean },
): number {
  if (a.switching !== b.switching) return a.switching ? -1 : 1
  const classA = a.item.priorityClass ?? 0
  const classB = b.item.priorityClass ?? 0
  if (classA !== classB) return classB - classA
  if (a.item.priority !== b.item.priority) return b.item.priority - a.item.priority
  if (a.item.speed !== b.item.speed) return b.item.speed - a.item.speed
  return a.tie - b.tie
}

/**
 * coinFlipMoves：招式不再比先制度和速度。
 * moveFirstChance 是保持传入顺序的概率，缺省 0.5。小于它就玩家先（传入的第一动），否则对调。
 * 换场仍按原规则排在招式前面。
 */
export function orderActions(
  items: readonly OrderItem[],
  rng: Rng,
  options?: { coinFlipMoves?: boolean; moveFirstChance?: number; trickRoom?: boolean },
): OrderItem[] {
  const keyed = items.map((item) => ({
    item,
    tie: rng.next(),
    switching: item.kind !== 'move',
  }))
  const moves = keyed.filter((entry) => !entry.switching)
  if (options?.coinFlipMoves && moves.length >= 2) {
    const switches = keyed.filter((entry) => entry.switching).sort(compareActions)
    const flip = rng.next()
    const orderedMoves = flip < (options.moveFirstChance ?? 0.5) ? moves : [...moves].reverse()
    return [...switches, ...orderedMoves].map((entry) => entry.item)
  }
  const compare = options?.trickRoom ? compareTrickRoom : compareActions
  keyed.sort(compare)
  return keyed.map((entry) => entry.item)
}

function compareTrickRoom(
  a: { item: OrderItem; tie: number; switching: boolean },
  b: { item: OrderItem; tie: number; switching: boolean },
): number {
  if (a.switching !== b.switching) return a.switching ? -1 : 1
  const classA = a.item.priorityClass ?? 0
  const classB = b.item.priorityClass ?? 0
  if (classA !== classB) return classB - classA
  if (a.item.priority !== b.item.priority) return b.item.priority - a.item.priority
  if (a.item.speed !== b.item.speed) return a.item.speed - b.item.speed
  return a.tie - b.tie
}
