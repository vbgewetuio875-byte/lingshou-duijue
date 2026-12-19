import { moves, type MoveData } from '../../data/moves.ts'

const byName = new Map(moves.map((move) => [move.name, move]))

export function moveFromLine(message: string): MoveData | undefined {
  const matched = message.match(/使出了(.+)！/)
  if (!matched?.[1]) return undefined
  return byName.get(matched[1])
}

export function richActive(message: string, actorFull: boolean): boolean {
  return actorFull && message.includes('使出了')
}
