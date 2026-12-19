import { types, type TypeData } from '../../data/types.ts'

export interface TypeChart {
  [attackingId: string]: { [defendingId: string]: number }
}

export interface Effectiveness {
  /** 分子。0 表示属性无效。 */
  num: number
  den: number
  /** num / den，给界面和日志用。 */
  value: number
}

export function buildChart(list: readonly TypeData[] = types): TypeChart {
  const chart: TypeChart = {}
  for (const type of list) chart[type.id] = { ...type.against }
  return chart
}

export const typeChart: TypeChart = buildChart()

/**
 * 攻击属性打在一个或多个防守属性上的倍率。
 * 每个单项先换成 /4 的整数（所以 0.5 → 2/4，2 → 8/4），再把分子分母各自相乘。
 * 双属性只在最后做一次舍入，不会在两个属性中间各取一次整。
 */
export function effectivenessOf(
  moveType: string,
  defenderTypes: readonly string[],
  chart: TypeChart = typeChart,
): Effectiveness {
  let num = 1
  let den = 1
  for (const defending of defenderTypes) {
    const listed = chart[moveType]?.[defending]
    const value = listed === undefined ? 1 : listed
    num *= Math.round(value * 4)
    den *= 4
  }
  if (den === 0) return { num: 0, den: 1, value: 0 }
  return { num, den, value: num / den }
}
