import type { MajorStatus, StageStat } from '../../data/moves.ts'

export type SideId = 'player' | 'foe'

export interface Stages {
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
  acc: number
  eva: number
}

export interface BattleMoveSlot {
  id: string
  pp: number
  maxPp: number
}

export interface BattleMon {
  speciesId: string
  name: string
  types: string[]
  level: number
  /** 带入伤害公式的最终能力，已经算过等级、个体、努力、性格。 */
  stats: {
    hp: number
    atk: number
    def: number
    spa: number
    spd: number
    spe: number
  }
  maxHp: number
  hp: number
  moves: BattleMoveSlot[]
  status: MajorStatus | null
  /**
   * 睡眠：剩余的醒来计数（2–4，行动前先减 1）。
   * 剧毒：下一跳伤害的分子，从 1 开始，每回合 +1。
   */
  statusCounter: number
  /** 0 表示不混乱。否则是剩余的混乱判定次数（含本次）。 */
  confusion: number
  flinch: boolean
  movedThisTurn: boolean
  stages: Stages
  fainted: boolean
  /** data/abilities.ts 的 id。没有特性时为 null。 */
  abilityId: string | null
  /** 特性阶。缺省或 1 是一阶。 */
  abilityStage?: 1 | 2 | 3
  /** 三阶能奈我何这一场已经扛过。 */
  endureUsed?: boolean
  /** 闯关里带着的装备。对战模式不填。 */
  equipmentId?: string
  /** 闯关存档里的编号。对战模式不填。 */
  uid?: string
  /** 这场战斗里上场过，用来发经验。 */
  appeared?: boolean
  /** 遗物给某种属性招式的伤害加成，分子/分母。没有就不填。 */
  typeBoosts?: Record<string, { num: number; den: number }>
  /** 反射这一场已经发动过。记在这只身上，换下场也不清，下一场战斗重新生成时才没有。 */
  reflectUsed?: boolean
  /** 替补守护这一场已经用过。换下场也不清，下一场重新生成时才没有。 */
  benchSaveUsed?: boolean
  /** 欺诈的残血再发动，这一场已经用过。换下场也不清。 */
  gambleLowUsed?: boolean
  /** 源源不息这一场已经挨过几下会扣体力的招式伤害。连续攻击每一击各算一次。 */
  springHits?: number
  /** 源源不息一阶：挨满 3 下之后，还要空过这么多回合。 */
  springLock?: number
  /** 神之力这一场已经发动过。 */
  godforceUsed?: boolean
  /** 挖洞：正钻在地下，对手的招式打不中。下一回合攻出来。 */
  burrowed?: boolean
  /**
   * 被「留下负面」特性锁住的部分。
   * stages 是额外的负面等级（≤ 0），和 stages 相加后才是实际能力等级。
   * 换场、黑雾只清 stages，不动这里。正面强化加在 stages 上，可以抵消锁定的下降。
   */
  debuffLock: DebuffLock | null
}

export interface DebuffLock {
  abilityName: string
  sourceName: string
  stages: Stages
  status: boolean
  confusion: boolean
}

export interface Side {
  party: BattleMon[]
  active: number
}

export type Phase = 'battle' | 'playerMustSwitch' | 'ended'
export type Winner = 'player' | 'foe' | 'draw'

export interface BattleState {
  player: Side
  foe: Side
  turn: number
  phase: Phase
  winner: Winner | null
  seed: number
  log: string[]
  /** 这一仗带上的遗物。对战模式不填。 */
  relics?: string[]
  /** 不灭芯这一仗已经用过。 */
  relicGuardUsed?: boolean
  /** 先发这一仗已经用过。 */
  firstStrikeUsed?: boolean
}

export type Action =
  | { kind: 'move'; index: number }
  | { kind: 'switch'; index: number }
  | { kind: 'item'; itemId: string; target: number }

export type FrameHint = 'neutral' | 'hit' | 'heal' | 'faint' | 'switch' | 'status' | 'miss'

export interface Frame {
  message: string
  hint: FrameHint
  hintSide?: SideId
  delta?: number
  effectiveness?: number
  crit?: boolean
  state: BattleState
}

export interface TurnResult {
  state: BattleState
  frames: Frame[]
}

export function zeroStages(): Stages {
  return { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }
}

export function activeMon(side: Side): BattleMon {
  const mon = side.party[side.active]
  if (!mon) throw new Error('场上没有灵兽')
  return mon
}

const stageKeys: StageStat[] = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']

export function stageEntries(stages: Stages): { stat: StageStat; value: number }[] {
  return stageKeys
    .map((stat) => ({ stat, value: stages[stat] }))
    .filter((entry) => entry.value !== 0)
}

/** 实际能力等级 = 普通等级 + 被锁住的负面等级，限制在 -6 到 +6。 */
export function stageOf(mon: BattleMon, stat: StageStat): number {
  const locked = mon.debuffLock?.stages[stat] ?? 0
  return Math.max(-6, Math.min(6, mon.stages[stat] + locked))
}

export function effectiveStages(mon: BattleMon): Stages {
  return {
    atk: stageOf(mon, 'atk'),
    def: stageOf(mon, 'def'),
    spa: stageOf(mon, 'spa'),
    spd: stageOf(mon, 'spd'),
    spe: stageOf(mon, 'spe'),
    acc: stageOf(mon, 'acc'),
    eva: stageOf(mon, 'eva'),
  }
}

export function hasLockedDebuff(mon: BattleMon): boolean {
  const lock = mon.debuffLock
  if (!lock) return false
  if (lock.status || lock.confusion) return true
  return stageKeys.some((stat) => lock.stages[stat] < 0)
}

export function lockMessage(lock: DebuffLock): string {
  return `${lock.abilityName}！${lock.sourceName}留下的负面效果没有消失！`
}
