import { learnsets } from '../../data/learnsets.ts'
import { moveById, moves } from '../../data/moves.ts'

/** 这只灵兽的专属技能。没有就是 undefined。 */
export function exclusiveMoveId(speciesId: string): string | undefined {
  return moves.find((move) => move.exclusive === speciesId)?.id
}

/** 1 级开局带着的招：两记不同属性的 40 威力攻击，加一记变化。觉醒再加专属。 */
export function startingMoveIds(speciesId: string): string[] {
  const rows = learnsets[speciesId] ?? []
  return rows
    .filter((row) => row.level <= 1 && moveById(row.move))
    .slice(0, 3)
    .map((row) => row.move)
}

/** 正好在这一级学会的招，按表里的顺序。 */
export function movesLearnedAt(speciesId: string, level: number): string[] {
  const rows = learnsets[speciesId] ?? []
  return rows.filter((row) => row.level === level && moveById(row.move)).map((row) => row.move)
}

/**
 * 野生对手和被邀请的灵兽直接带「当前等级及以下」的招。
 * 超过 4 个时留下等级最高的 4 个。
 */
export function latestMoveIds(speciesId: string, level: number): string[] {
  const rows = (learnsets[speciesId] ?? []).filter((row) => row.level <= level && moveById(row.move))
  const picked = rows.slice(-4)
  return picked.map((row) => row.move)
}
