import type { StatBlock } from '../../data/pets.ts'
import type { MajorStatus } from '../../data/moves.ts'

export interface RunMove {
  id: string
  pp: number
  maxPp: number
}

export interface RunMon {
  uid: string
  speciesId: string
  level: number
  exp: number
  hp: number
  status: MajorStatus | null
  statusCounter: number
  moves: RunMove[]
  /** 这只灵兽开局时带上的种族值加成。没有则全是 0。 */
  bonus?: StatBlock
  /** 天赋 id。没有则按平凡。局内招募的天赋只在这一趟有效。 */
  talent?: string
  /** 特性阶。缺省是一阶。招募来的不带主人的阶。 */
  abilityStage?: 2 | 3
  /** 这一趟带着的装备。只在闯关里生效。 */
  equipmentId?: string
}

export type NodeKind = 'battle' | 'elite' | 'boss' | 'shop' | 'rest' | 'event'

export interface RouteNode {
  id: string
  kind: NodeKind
  title: string
  detail: string
  foeIds: string[]
  foeLevel: number
  /** 这条路线固定进入的奇遇。没有就进奇遇时再随机。 */
  eventId?: string
  /** 神品试炼。打赢后可以招募这只，天赋固定卓越，只在这一趟里。 */
  divine?: boolean
  /** 本场赛制。旧档没有时按单打。 */
  format?: 'singles' | 'doubles'
}

export type RewardOffer =
  | { kind: 'item'; itemId: string; count: number }
  | { kind: 'money'; amount: number }
  | { kind: 'recruit'; speciesId: string; level: number; talent?: string }

export interface LearnPrompt {
  uid: string
  moveId: string
}

export interface ShopEntry {
  itemId: string
  price: number
}

export type RunPhase = 'route' | 'battle' | 'reward' | 'learn' | 'shop' | 'rest' | 'event' | 'relic' | 'ended'

export interface RunState {
  name: string
  seed: number
  cursor: number
  serial: number
  status: 'active' | 'ended'
  stage: number
  cleared: number
  money: number
  bag: { id: string; count: number }[]
  relics: string[]
  /** 当前三选一的遗物。没有就是空的。 */
  relicOffer: string[]
  /** 带满之后准备换上的新遗物。 */
  pendingRelic: string | null
  /** 选完遗物之后去奖励，还是直接进入下一关。 */
  relicThen: 'reward' | 'advance'
  party: RunMon[]
  /** 这一趟里，已拥有宠物的种族值加成。招募到同种时沿用。 */
  speciesBonus: Record<string, StatBlock>
  phase: RunPhase
  resume: 'route' | 'reward' | 'shop' | 'rest' | 'event' | 'relic'
  choices: RouteNode[]
  node: RouteNode | null
  offers: RewardOffer[]
  learns: LearnPrompt[]
  shop: ShopEntry[]
  eventId: string | null
  notices: string[]
  summary: string
  /** 这一趟见过或拿到的遗物，用来点亮图鉴。 */
  seenRelics?: string[]
  /** 神品气息。none 还没碰上，skip 绕开了，done 已经走到试炼。一趟最多一次。 */
  divineTrail?: 'none' | 'skip' | 'done'
}
