import { typeById } from '../../data/types.ts'
import type { MoveData, MoveEffect } from '../../data/moves.ts'
import { statLabel, statusLabel } from './text.ts'

/** 从效果数据生成的说明。占位文案会被换成这些句子。 */
export function moveDescription(move: MoveData): string {
  const written = move.description.trim()
  const placeholder = written.length === 0 || written.startsWith('占位')
  const flavor = placeholder ? generatedFlavor(move) : written
  const extra = moveEffectLines(move).filter((line) => {
    if (line.startsWith('专属') && flavor.includes('专属')) return false
    const bare = line.replace(/。$/, '')
    return !flavor.includes(bare)
  })
  return `${flavor}${extra.join('')}`
}

export function moveEffectLines(move: MoveData): string[] {
  const lines: string[] = []
  if (move.exclusive) lines.push('专属技能。')
  if ((move.critStage ?? 0) > 0) lines.push('更容易打中要害。')
  if (move.critAfterTarget) lines.push('若在对手本回合已经行动之后使出，必定击中要害。')
  if (move.target === 'self') lines.push('以自己为目标。')
  if (move.target === 'allFoes') lines.push('攻击对手全体。命中多个目标时伤害降低。')
  if (move.target === 'allOthers') lines.push('攻击场上除自己外的全部单位，包括队友。命中多个目标时伤害降低。')
  if (move.target === 'ally') lines.push('以己方队友为目标。')
  if (move.target === 'allySide') lines.push('作用于己方场地。')
  if (move.target === 'field') lines.push('作用于全场。')
  for (const effect of move.effects) lines.push(effectLine(effect))
  return lines
}

function generatedFlavor(move: MoveData): string {
  const type = typeById(move.type)?.name ?? move.type
  if (move.category === 'status') return `${type}属性的变化招式。`
  const kind = move.category === 'physical' ? '物理' : '特殊'
  return `${type}属性的${kind}攻击，威力 ${move.power}。`
}

function effectLine(effect: MoveEffect): string {
  switch (effect.kind) {
    case 'status':
      return chance(effect.chance, `让对手${statusLabel[effect.status]}`)
    case 'stat': {
      const who = effect.target === 'self' ? '自己' : '对手'
      const degree = degreeWord(effect.stages)
      return chance(effect.chance, `${degree}${who}的${statLabel[effect.stat]}`)
    }
    case 'heal':
      return `回复自己${fraction(effect.fraction)}体力。`
    case 'drain':
      return `吸取造成伤害的${fraction(effect.fraction).replace(/的$/, '')}。`
    case 'recoil':
      return `自己受到造成伤害的${fraction(effect.fraction).replace(/的$/, '')}。`
    case 'multiHit':
      return effect.min === effect.max
        ? `连续攻击 ${effect.min} 次。`
        : `连续攻击 ${effect.min} 到 ${effect.max} 次。`
    case 'fixedDamage':
      return effect.amount === 'level' ? '造成与自身等级相同的固定伤害。' : `造成 ${effect.amount} 点固定伤害。`
    case 'confuse':
      return chance(effect.chance, '让对手混乱')
    case 'flinch':
      return chance(effect.chance, '让对手畏缩')
    case 'clearStages':
      return effect.scope === 'both' ? '清除双方没被锁住的能力等级。' : '清除对手没被锁住的能力等级。'
    case 'cureStatus':
      return '治愈异常和混乱。'
    case 'burrow':
      return '第一回合钻入地下，第二回合攻击。地下时对手的招式打不中。'
    case 'protect':
      return '本回合挡住对手的攻击和干扰。连续使用成功率依次减半。'
    case 'wideGuard':
      return '本回合己方全体免疫群体攻击。'
    case 'helpingHand':
      return '本回合队友的攻击招式威力变为 1.5 倍。'
    case 'followMe':
      return '本回合吸引对手的单体招式。'
    case 'tailwind':
      return '4 回合内己方全体速度翻倍。'
    case 'trickRoom':
      return '5 回合内速度慢的先行动。再次使用则解除。'
    case 'reflect':
      return '5 回合内己方受到的物理伤害降低。'
    case 'lightScreen':
      return '5 回合内己方受到的特殊伤害降低。'
    case 'fakeOut':
      return '仅上场第一回合有效，否则失败。'
  }
}

function chance(percent: number, action: string): string {
  if (percent >= 100) return `${action}。`
  return `${percent}% 概率${action}。`
}

function degreeWord(stages: number): string {
  const up = stages > 0
  const mag = Math.abs(stages)
  if (mag >= 3) return up ? '巨幅提高' : '巨幅降低'
  if (mag >= 2) return up ? '大幅提高' : '大幅降低'
  return up ? '提高' : '降低'
}

function fraction(value: number): string {
  if (Math.abs(value - 1) < 0.001) return '全部'
  if (Math.abs(value - 0.5) < 0.001) return '一半'
  if (Math.abs(value - 1 / 3) < 0.001) return '1/3'
  if (Math.abs(value - 0.25) < 0.001) return '1/4'
  if (Math.abs(value - 1 / 8) < 0.001) return '1/8'
  return `${Math.round(value * 100)}%`
}
