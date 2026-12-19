/**
 * 闯关规则、遭遇和奇遇。改这里就能调难度和路线，不用动结算。
 *
 * 每一关先看 2–3 个节点，选一个。普通关一定有一条「野路」。
 * 关卡号能被 bossEvery 整除时，只有关主，没有别的岔路。
 *
 * 对手等级
 *   普通 = 关卡 + levelPlus（默认 0，第 1 关就是 1 级）
 *   强敌 = 普通 + eliteBonus
 *   关主 = 普通 + bossBonus
 * 对手数量
 *   普通：关卡 >= pairFrom 时 2 只，否则 1 只
 *   强敌：达到 elitePairFrom 为 2 只，达到 eliteTripleFrom 为 3 只
 *   关主：1 + floor(关卡 / bossEvery)，最多 3 只
 *
 * 奖励三选一用存档 cursor 做种子，见 src/engine/campaign.ts 的 rollOffers。
 */

export const runRules = {
  partyMax: 6,
  relicMax: 5,
  bossEvery: 5,
  startMoney: 80,
  shopSize: 4,
  levelPlus: 0,
  eliteBonus: 2,
  bossBonus: 3,
  pairFrom: 6,
  elitePairFrom: 4,
  eliteTripleFrom: 8,
  recruitChance: { battle: 0.35, elite: 0.5, boss: 0.7 },
  /**
   * 闯关战斗进入双打的概率。
   * 玩家存活灵兽 ≥ 2 时用 doublesChance；只有 1 只时用 doublesChanceSolo（默认 0，避免 1 级单宠被双打压垮）。
   * 神品试炼始终单打。
   */
  doublesChance: 0.45,
  doublesChanceSolo: 0,
  moneyBase: 30,
  moneyPerStage: 12,
  moneyElite: 2,
  moneyBoss: 3,
}

/** 遭遇池。野路、强敌、关主都从这里抽，抽过的本队不重复。 */
export const encounterPool = [
  'fox',
  'koi',
  'deer',
  'bird',
  'boulder',
  'cat',
  'tianshen',
  'patient',
  'gugu',
  'moth',
  'bell',
  'crab',
  'hare',
  'candle',
  'ox',
  'sprout',
  'frog',
  'lampkoi',
  'sunwyrm',
  'pansy',
  'omiko',
  'peini',
  'fuwang',
  'cola',
  'chest',
  'sefa',
  'w',
  'xericczar',
  'jawbug',
  'honeybee',
  'dunearm',
  'mudcroc',
]

export type EventEffect =
  | { kind: 'money'; amount: number }
  | { kind: 'item'; itemId: string; count: number }
  | { kind: 'healFraction'; fraction: number }
  | { kind: 'damageFraction'; fraction: number }
  | { kind: 'recruit' }
  | { kind: 'relicOffer' }
  | { kind: 'divineAdvance' }
  | { kind: 'divineSkip' }

export interface EventOption {
  label: string
  result: string
  effect: EventEffect
}

export interface EventData {
  id: string
  title: string
  text: string
  options: EventOption[]
}

export const events: EventData[] = [
  {
    id: 'stall',
    title: '收摊的人',
    text: '夜市边上有人收摊，筐里还剩一瓶药，旁边的匣子也没上锁。',
    options: [
      { label: '拿伤药', result: '你把伤药收进背包。', effect: { kind: 'item', itemId: 'potion', count: 1 } },
      { label: '摸匣子', result: '匣子里是一把零钱。', effect: { kind: 'money', amount: 50 } },
    ],
  },
  {
    id: 'spring',
    title: '热气',
    text: '石缝里往外冒热气。喝一口会舒服些，待太久又烫。',
    options: [
      { label: '喝一口', result: '大家回复了一部分体力。', effect: { kind: 'healFraction', fraction: 1 / 2 } },
      { label: '绕开', result: '什么也没发生。', effect: { kind: 'money', amount: 0 } },
    ],
  },
  {
    id: 'stray',
    title: '跟着走的影子',
    text: '有只没人认领的灵兽跟在后面。喂它，或者把它赶走。',
    options: [
      { label: '分一口吃的', result: '它决定跟着你。', effect: { kind: 'recruit' } },
      { label: '赶走', result: '它留下一点钱跑了。', effect: { kind: 'money', amount: 40 } },
    ],
  },
  {
    id: 'relicbox',
    title: '没上锁的匣子',
    text: '路边的石匣没上锁，里面垫着丝绒，像是专门放遗物的。',
    options: [
      { label: '打开', result: '匣子里亮起三件遗物。', effect: { kind: 'relicOffer' } },
      { label: '走开', result: '你没有打开。', effect: { kind: 'money', amount: 0 } },
    ],
  },
  {
    id: 'thorn',
    title: '荆棘巷',
    text: '这条巷子近，但是扎人。也可以从铺子后面绕。',
    options: [
      { label: '穿过去', result: '大家被刮掉一点体力，但没人倒下。', effect: { kind: 'damageFraction', fraction: 1 / 8 } },
      { label: '绕路', result: '多花了些时间，口袋里还剩几个钱。', effect: { kind: 'money', amount: 20 } },
    ],
  },
]

/** 神品首领的三步奇遇。不进普通奇遇池，只会从第 4 关起的路线上单独出现。 */
export const divineEvents: EventData[] = [
  {
    id: 'divine-scent',
    title: '神秘的气息',
    text: '路边的风忽然沉下来，像有什么很老的东西在前面呼吸。说不清是什么味道。',
    options: [
      { label: '循着气息前进', result: '你顺着那股气息往前走。', effect: { kind: 'divineAdvance' } },
      { label: '绕开', result: '你没有跟着走。这股气息这一趟不会再出现。', effect: { kind: 'divineSkip' } },
    ],
  },
  {
    id: 'divine-gate',
    title: '古老的石门',
    text: '气息停在一扇没人开过的石门前。门缝里透出一点说不清的光。',
    options: [
      { label: '推开门', result: '石门无声地开了。', effect: { kind: 'divineAdvance' } },
      { label: '绕开', result: '你从石门旁边离开。这一趟到此为止。', effect: { kind: 'divineSkip' } },
    ],
  },
  {
    id: 'divine-realm',
    title: '神之领域',
    text: '门后是一片安静的空地。那里站着一只不该出现在野路上的灵兽。',
    options: [
      { label: '上前应战', result: '水面亮了起来。', effect: { kind: 'divineAdvance' } },
      { label: '绕开', result: '你退回了门外。这一趟不再进入这里。', effect: { kind: 'divineSkip' } },
    ],
  },
]

export const divineSpecies = ['pujie', 'dakaikai', 'xericczar'] as const
