/**
 * 闯关存档外的点数、抽卡和种族值强化。对战模式不读这里。
 *
 * 点数：一趟旅程结束时（不论倒在哪一关），按「已经通关的关数」结算。
 *   每关 perStage 点，另外每到 milestones.every 的整数倍再加一份 bonus。
 *   通关 10 关 = 10×perStage + floor(10/5)×30 + floor(10/10)×80。
 *
 * 抽卡：从全图鉴里抽。稀有度看种族值总和落在哪一档（maxTotal 含本数，从低到高匹配第一档）。
 *   单抽 cost，十连 tenCost（比十次单抽便宜）。
 *   连续 pity 抽都没出绝品时，下一抽必出绝品，然后保底计数归零。
 *   神品不占这个保底，保底也不会改出神品。
 *   抽到已经拥有的，不重复入库，退回单抽价格的 duplicateRefund。
 *
 * 强化：某一基础种族值从 current 提到 current+1 的花费是 baseCost + perPoint × current。
 *   每项加到 cap 为止。只影响这个存档的闯关，不改图鉴原值，也不改对战模式。
 *
 * recruitBecomesOwned：路上招募（奖励、奇遇、灵契）要不要写入永久图鉴。
 *   默认 false：招募只在这一趟有效，永久宠物只来自开局自选和抽卡。
 */

export const pointRules = {
  perStage: 10,
  milestones: [
    { every: 5, bonus: 30 },
    { every: 10, bonus: 80 },
  ],
}

export const gachaRules = {
  cost: 100,
  tenCost: 900,
  pity: 10,
  duplicateRefund: 0.4,
  /**
   * weight 是单抽权重，加起来是 20000。神品 100，正好 0.5%。
   * 凡品、珍品、绝品仍是 70:25:5，分掉剩下的 99.5%（各乘 199）。
   * maxTotal 为 0 的档不参与种族值分档。pity 为真的档才是保底目标。
   */
  tiers: [
    { id: 'common', name: '凡品', maxTotal: 489, weight: 13930 },
    { id: 'rare', name: '珍品', maxTotal: 529, weight: 4975 },
    { id: 'legend', name: '绝品', maxTotal: 999, weight: 995, pity: true },
    { id: 'divine', name: '神品', maxTotal: 0, weight: 100 },
  ],
}

export const enhanceRules = {
  cap: 150,
  baseCost: 4,
  perPoint: 1,
}

/**
 * 觉醒。消耗 cost 点，让一只已拥有的宠物开局就会专属技能。
 * tiers 是允许觉醒的抽卡档 id。绝品和神品可以。
 */
export const awakenRules = {
  cost: 500,
  tiers: ['legend', 'divine'],
}

export const collectionRules = {
  recruitBecomesOwned: false,
}

/**
 * 开局能带几只。默认 1。
 * 从当前人数 n 扩到 n+1 的花费是 step × n。
 * n=1 → 200，n=2 → 400，…，n=5 → 1000。加满 6 人一共 3000。
 * 只限制「开始闯关时选几只」，局内招募仍然可以补到 partyMax（6）。
 */
export const startSlotRules = {
  max: 6,
  step: 200,
}

/**
 * 天赋。有效种族值 = min(cap, 图鉴基础 + 强化) + modifier，最后至少为 1。
 * 强化花费看 cap 之前的那一档，不算天赋。
 * 开局自选固定 starter。抽卡新宠和局内招募按 rate 随机。
 * 重复抽到时仍退点；若新天赋档次更高，就把已拥有的那只升到这一档。
 */
export const talentRules = {
  starter: 'plain',
  tiers: [
    { id: 'weak', name: '弱小', modifier: -10, rate: 0.2 },
    { id: 'plain', name: '平凡', modifier: 0, rate: 0.5 },
    { id: 'elite', name: '精英', modifier: 10, rate: 0.22 },
    { id: 'superb', name: '卓越', modifier: 20, rate: 0.08 },
  ],
}

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe'

export const statKeys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

export const statLabels: Record<StatKey, string> = {
  hp: 'HP',
  atk: '攻击',
  def: '防御',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
}
