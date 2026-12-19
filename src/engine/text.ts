import type { MajorStatus, StageStat } from '../../data/moves.ts'

export const statLabel: Record<StageStat, string> = {
  atk: '攻击',
  def: '防御',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
  acc: '命中',
  eva: '闪避',
}

export const statShort: Record<StageStat, string> = {
  atk: '攻',
  def: '防',
  spa: '特攻',
  spd: '特防',
  spe: '速',
  acc: '命中',
  eva: '闪避',
}

export const statusLabel: Record<MajorStatus, string> = {
  burn: '烧伤',
  paralysis: '麻痹',
  poison: '中毒',
  toxic: '剧毒',
  sleep: '睡眠',
  freeze: '冰冻',
}

export const categoryLabel = {
  physical: '物理',
  special: '特殊',
  status: '变化',
} as const

export function inflictedText(name: string, status: MajorStatus): string {
  switch (status) {
    case 'burn':
      return `${name} 烧伤了！`
    case 'paralysis':
      return `${name} 麻痹了！`
    case 'poison':
      return `${name} 中毒了！`
    case 'toxic':
      return `${name} 中了剧毒！`
    case 'sleep':
      return `${name} 睡着了！`
    case 'freeze':
      return `${name} 冻住了！`
  }
}

export function stageChangeText(name: string, stat: StageStat, applied: number): string {
  const word = statLabel[stat]
  const up = applied > 0
  const mag = Math.abs(applied)
  const degree =
    mag >= 3
      ? up
        ? '巨幅提高了'
        : '巨幅降低了'
      : mag >= 2
        ? up
          ? '大幅提高了'
          : '大幅降低了'
        : up
          ? '提高了'
          : '降低了'
  return `${name} 的${word}${degree}！`
}

export function stageCapText(name: string, stat: StageStat, delta: number): string {
  const word = statLabel[stat]
  return delta > 0
    ? `${name} 的${word}已经无法再提高了！`
    : `${name} 的${word}已经无法再降低了！`
}
