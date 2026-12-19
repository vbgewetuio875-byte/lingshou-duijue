/**
 * 技能表。新技能只加在这个文件里，再把 id 写进灵兽的 moves。
 *
 * ──── 每个字段 ────
 * id          引用名，例如 "ember"。全表唯一。
 * name        战斗里显示的名字。
 * description 图鉴短说明，不参与结算。
 * type        data/types.ts 里的属性 id。
 * category    "physical" 物理（用攻击打防御）
 *             "special"  特殊（用特攻打特防）
 *             "status"   变化（不走伤害公式，除非另有 fixedDamage）
 * power       威力。变化招式、固定伤害填 0。
 * accuracy    命中，1–100。null 表示必中，且不受命中/闪避等级影响。
 * pp          使用次数。战斗中各自扣减，换场不恢复。
 * priority    先制度。数字大的先出手。普通招式是 0。
 *             换场永远比任何招式更早，不受这个数字影响。
 * critStage   额外要害等级，缺省 0。高要害填 1。
 *             第五世代概率：0 级 1/16，1 级 1/8，2 级 1/2，3 级及以上必中。
 * target      "foe" 打对手单体；双打时若对面有两只，需要选择目标。
 *             "allFoes" 敌方全体。命中 2 个以上目标时伤害 ×0.75。
 *             "allOthers" 场上除自己外全部单位，包括队友。同样的群体修正。
 *             "ally" 仅己方队友。单打或没有队友时失败。
 *             "self" 强化或治疗自己。
 *             "allySide" 己方场地。
 *             "field" 全场。
 * effects     效果列表，按顺序结算。见下方「效果种类」。
 *
 * ──── 效果种类（可叠加，纯数据，不用改引擎）────
 * { kind: "status", status, chance }
 *     给对手挂主要异常。status 为 burn / paralysis / poison / toxic / sleep / freeze。
 *     chance 是 1–100 的百分比。变化招式一般写 100；攻击招式的追加效果写 10、30 这种。
 *     对手已经有主要异常时，变化招式会失败；追加效果则悄悄不生效。
 *
 * { kind: "stat", target, stat, stages, chance }
 *     改变能力等级。target 是 "self" 或 "foe"。
 *     stat 是 atk / def / spa / spd / spe / acc / eva。
 *     stages 是本次加减的级数，通常 -2、-1、+1、+2。结果被限制在 -6 到 +6。
 *
 * { kind: "heal", fraction }
 *     回复自己最大 HP 的 fraction。0.5 就是一半。写成分数 1/2 更清楚。
 *     体力已满时，纯回复招式失败。
 *
 * { kind: "drain", fraction }
 *     把实际造成伤害的 fraction 回复给自己。吸取是 1/2。
 *
 * { kind: "recoil", fraction }
 *     自己受到实际造成伤害的 fraction。猛撞是 1/4。至少 1 点，可以把自己打倒。
 *
 * { kind: "multiHit", min, max }
 *     连击。min === max 时固定次数。
 *     2–5 次使用主系列分布：35% / 35% / 15% / 15%。
 *     每次单独算伤害、单独判定要害；命中只判定一次。
 *
 * { kind: "fixedDamage", amount }
 *     固定伤害。amount 为数字，或 "level" 表示等于使用者等级。
 *     不受攻防、本系、要害、随机数、烧伤影响。属性无效时仍然打不中。
 *
 * { kind: "confuse", chance }
 *     混乱（非主要异常，可以和烧伤等并存）。持续 1–4 次行动判定。
 *
 * { kind: "flinch", chance }
 *     畏缩。只在这一回合、且对手还没行动时生效。
 *
 * { kind: "clearStages", scope }
 *     把能力等级里「没被锁住」的部分清零。scope 为 "target" 或 "both"。
 *     被特性锁住的负面等级还在。
 *
 * { kind: "cureStatus" }
 *     治愈招式目标的主要异常和混乱。被特性锁住的不会消失。
 *
 * 主要异常同一时间只能有一种。混乱和畏缩不算主要异常。
 * 有 PP、但全部用完时，引擎会自动使用内置招式「挣扎」（无属性、威力 50、反作用 1/4），不必写进本文件。
 */

import { poolMoves } from './pool-moves.ts'

export type MoveCategory = 'physical' | 'special' | 'status'
export type MoveTarget = 'foe' | 'self' | 'allFoes' | 'allOthers' | 'ally' | 'allySide' | 'field'
export type MajorStatus = 'burn' | 'paralysis' | 'poison' | 'toxic' | 'sleep' | 'freeze'
export type StageStat = 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'acc' | 'eva'

export type MoveEffect =
  | { kind: 'status'; status: MajorStatus; chance: number }
  | { kind: 'stat'; target: 'self' | 'foe'; stat: StageStat; stages: number; chance: number }
  | { kind: 'heal'; fraction: number }
  | { kind: 'drain'; fraction: number }
  | { kind: 'recoil'; fraction: number }
  | { kind: 'multiHit'; min: number; max: number }
  | { kind: 'fixedDamage'; amount: number | 'level' }
  | { kind: 'confuse'; chance: number }
  | { kind: 'flinch'; chance: number }
  | { kind: 'clearStages'; scope: 'target' | 'both' }
  | { kind: 'cureStatus' }
  | { kind: 'burrow' }
  | { kind: 'protect' }
  | { kind: 'wideGuard' }
  | { kind: 'helpingHand' }
  | { kind: 'followMe' }
  | { kind: 'tailwind' }
  | { kind: 'trickRoom' }
  | { kind: 'reflect' }
  | { kind: 'lightScreen' }
  | { kind: 'fakeOut' }

export interface MoveData {
  id: string
  name: string
  description: string
  type: string
  category: MoveCategory
  power: number
  accuracy: number | null
  pp: number
  priority: number
  critStage?: number
  /** 目标本回合已经行动过（出过招或换过场）时，这一招必定要害。打到自己身上不算。 */
  critAfterTarget?: boolean
  target: MoveTarget
  effects: MoveEffect[]
  /**
   * 可选。覆盖 data/fx.ts 里该属性的默认特效。
   * 不写就按属性自动选。可选值见 fxIds。
   */
  fx?: string
  /** 仅引擎内置的「挣扎」使用。数据表里不要设。 */
  typeless?: boolean
  /** 专属技能。只有这只灵兽的学习表和自由对战能用它。 */
  exclusive?: string
  /** 计算伤害时，对手防御或特防的正面能力等级不算。下降仍然算。 */
  ignorePositiveDefense?: boolean
}

export const moves: MoveData[] = [
  {
    id: 'ember',
    name: '火花',
    description: '小小的火焰。有时会灼伤对手。',
    type: 'flame',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 25,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'burn', chance: 10 }],
  },
  {
    id: 'wildfire',
    name: '燎原',
    description: '倾泻全部火力。自己的特攻会大幅下降。',
    type: 'flame',
    category: 'special',
    power: 130,
    accuracy: 90,
    pp: 5,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'stat', target: 'self', stat: 'spa', stages: -2, chance: 100 }],
  },
  {
    id: 'hydro',
    name: '水炮',
    description: '猛烈的水流。威力高，但容易打偏。',
    type: 'tide',
    category: 'special',
    power: 110,
    accuracy: 80,
    pp: 5,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'absorb',
    name: '吸取',
    description: '吸取对手的体力，回复自己造成伤害的一半。',
    type: 'leaf',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 25,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'drain', fraction: 1 / 2 }],
  },
  {
    id: 'thunder',
    name: '雷击',
    description: '强烈的电击。有时让对手麻痹。',
    type: 'spark',
    category: 'special',
    power: 90,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'paralysis', chance: 10 }],
  },
  {
    id: 'windblade',
    name: '风刃',
    description: '切开空气的刃。容易打中要害。',
    type: 'gale',
    category: 'special',
    power: 70,
    accuracy: 100,
    pp: 15,
    priority: 0,
    critStage: 1,
    target: 'foe',
    effects: [],
  },
  {
    id: 'rockslide',
    name: '岩崩',
    description: '落石砸向对手全体。有时让对手畏缩。双打命中多个目标时伤害降低。',
    type: 'stone',
    category: 'physical',
    power: 75,
    accuracy: 90,
    pp: 10,
    priority: 0,
    target: 'allFoes',
    effects: [{ kind: 'flinch', chance: 30 }],
  },
  {
    id: 'iceclaw',
    name: '冰爪',
    description: '冰凉的爪击。有时把对手冻住。',
    type: 'frost',
    category: 'physical',
    power: 65,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'freeze', chance: 10 }],
  },
  {
    id: 'shadebeam',
    name: '影波',
    description: '占位。影属性的波动。',
    type: 'shade',
    category: 'special',
    power: 80,
    accuracy: 100,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'shadespark',
    name: '影火',
    description: '占位。影属性的小闪光。',
    type: 'shade',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 25,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'shadowstrike',
    name: '影袭',
    description: '从影子里切出的一击。容易打中要害。',
    type: 'shade',
    category: 'physical',
    power: 70,
    accuracy: 100,
    pp: 15,
    priority: 0,
    critStage: 1,
    target: 'foe',
    effects: [],
  },
  {
    id: 'furyswipes',
    name: '连斩',
    description: '连续切割 2 到 5 次。',
    type: 'plain',
    category: 'physical',
    power: 18,
    accuracy: 90,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'multiHit', min: 2, max: 5 }],
  },
  {
    id: 'takedown',
    name: '猛撞',
    description: '全力撞上去，自己也会受到反作用伤害。',
    type: 'plain',
    category: 'physical',
    power: 90,
    accuracy: 85,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'recoil', fraction: 1 / 4 }],
  },
  {
    id: 'quickattack',
    name: '先制',
    description: '抢在普通招式之前打出的快速一击。',
    type: 'plain',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 30,
    priority: 1,
    target: 'foe',
    effects: [],
  },
  {
    id: 'seismic',
    name: '念力投',
    description: '造成与自身等级相同的固定伤害。',
    type: 'plain',
    category: 'physical',
    power: 0,
    accuracy: 100,
    pp: 20,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'fixedDamage', amount: 'level' }],
  },
  {
    id: 'leer',
    name: '瞪眼',
    description: '瞪视对手，降低它的防御。',
    type: 'plain',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 30,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'stat', target: 'foe', stat: 'def', stages: -1, chance: 100 }],
  },
  {
    id: 'sandattack',
    name: '泼沙',
    description: '把沙子扬进眼里，降低对手的命中。',
    type: 'stone',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'stat', target: 'foe', stat: 'acc', stages: -1, chance: 100 }],
  },
  {
    id: 'growth',
    name: '生长',
    description: '催动身体，攻击和特攻都上升。',
    type: 'leaf',
    category: 'status',
    power: 0,
    accuracy: null,
    pp: 20,
    priority: 0,
    target: 'self',
    effects: [
      { kind: 'stat', target: 'self', stat: 'atk', stages: 1, chance: 100 },
      { kind: 'stat', target: 'self', stat: 'spa', stages: 1, chance: 100 },
    ],
  },
  {
    id: 'agility',
    name: '疾风',
    description: '放松身体，速度大幅上升。',
    type: 'gale',
    category: 'status',
    power: 0,
    accuracy: null,
    pp: 20,
    priority: 0,
    target: 'self',
    effects: [{ kind: 'stat', target: 'self', stat: 'spe', stages: 2, chance: 100 }],
  },
  {
    id: 'recover',
    name: '自我修复',
    description: '回复自己最大体力的一半。',
    type: 'plain',
    category: 'status',
    power: 0,
    accuracy: null,
    pp: 10,
    priority: 0,
    target: 'self',
    effects: [{ kind: 'heal', fraction: 1 / 2 }],
  },
  {
    id: 'sleeppowder',
    name: '催眠粉',
    description: '撒出催眠的粉末，让对手睡去。',
    type: 'leaf',
    category: 'status',
    power: 0,
    accuracy: 75,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'sleep', chance: 100 }],
  },
  {
    id: 'poisonpowder',
    name: '毒粉',
    description: '撒出有毒的粉末。',
    type: 'leaf',
    category: 'status',
    power: 0,
    accuracy: 75,
    pp: 25,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'poison', chance: 100 }],
  },
  {
    id: 'toxic',
    name: '剧毒',
    description: '剧毒会一轮比一轮疼。',
    type: 'shade',
    category: 'status',
    power: 0,
    accuracy: 90,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'toxic', chance: 100 }],
  },
  {
    id: 'confuseray',
    name: '迷惑光',
    description: '奇异的光让对手混乱。',
    type: 'shade',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'confuse', chance: 100 }],
  },
  {
    id: 'poisonjab',
    name: '毒击',
    description: '占位。毒属性的物理攻击，有时让对手中毒。',
    type: 'poison',
    category: 'physical',
    power: 80,
    accuracy: 100,
    pp: 20,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'poison', chance: 30 }],
  },
  {
    id: 'sludgebomb',
    name: '污泥炸弹',
    description: '占位。毒属性的特殊攻击，有时让对手中毒。',
    type: 'poison',
    category: 'special',
    power: 90,
    accuracy: 100,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'poison', chance: 30 }],
  },
  {
    id: 'dragonclaw',
    name: '龙爪',
    description: '占位。龙属性的物理攻击。',
    type: 'dragon',
    category: 'physical',
    power: 80,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'dragonbreath',
    name: '龙息',
    description: '占位。龙属性的特殊攻击，有时让对手麻痹。',
    type: 'dragon',
    category: 'special',
    power: 60,
    accuracy: 100,
    pp: 20,
    priority: 0,
    target: 'foe',
    fx: 'breath',
    effects: [{ kind: 'status', status: 'paralysis', chance: 30 }],
  },
  {
    id: 'flash',
    name: '闪光',
    description: '刺眼的光。占位用的光属性特殊攻击。',
    type: 'gleam',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 30,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'aurabeam',
    name: '灵光',
    description: '凝成一束的光。占位用的光属性强力攻击。',
    type: 'gleam',
    category: 'special',
    power: 80,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'fairywind',
    name: '妖风',
    description: '占位。妖精属性的轻风。',
    type: 'fairy',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 30,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'moonlight',
    name: '月华',
    description: '占位。妖精属性的强光。',
    type: 'fairy',
    category: 'special',
    power: 90,
    accuracy: 100,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'poisonsting',
    name: '毒针',
    description: '占位。毒属性的剧毒。',
    type: 'poison',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 20,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'toxic', chance: 100 }],
  },
  {
    id: 'haze',
    name: '黑雾',
    description: '占位。清除场上没被锁住的能力等级。',
    type: 'plain',
    category: 'status',
    power: 0,
    accuracy: null,
    pp: 30,
    priority: 0,
    target: 'self',
    effects: [{ kind: 'clearStages', scope: 'both' }],
  },
  {
    id: 'refresh',
    name: '清新',
    description: '占位。治愈自己的异常状态和混乱。',
    type: 'plain',
    category: 'status',
    power: 0,
    accuracy: null,
    pp: 20,
    priority: 0,
    target: 'self',
    effects: [{ kind: 'cureStatus' }],
  },
  {
    id: 'blazeclaw',
    name: '炎爪',
    description: '占位。焰属性的近身抓击。',
    type: 'flame',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 30,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'flarecharge',
    name: '烈冲',
    description: '占位。焰属性的全力冲撞。',
    type: 'flame',
    category: 'physical',
    power: 80,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'flamejab',
    name: '火冲',
    description: '占位。抢先打出的焰属性一击。',
    type: 'flame',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 20,
    priority: 1,
    target: 'foe',
    effects: [],
  },
  {
    id: 'kindle',
    name: '火种',
    description: '占位。焰属性的变化招式，用来灼伤对手。',
    type: 'flame',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [{ kind: 'status', status: 'burn', chance: 100 }],
  },
  {
    id: 'steelflash',
    name: '钢闪',
    description: '占位。钢属性的闪光。',
    type: 'steel',
    category: 'special',
    power: 80,
    accuracy: 100,
    pp: 10,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'ironbash',
    name: '铁壁冲撞',
    description: '占位。钢属性的近身冲撞。',
    type: 'steel',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 30,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  {
    id: 'steelblade',
    name: '钢刃',
    description: '占位。钢属性的锋利斩击。',
    type: 'steel',
    category: 'physical',
    power: 80,
    accuracy: 100,
    pp: 15,
    priority: 0,
    target: 'foe',
    effects: [],
  },
  ...poolMoves,
]

const byId = new Map(moves.map((move) => [move.id, move]))

export function moveById(id: string): MoveData | undefined {
  return byId.get(id)
}
