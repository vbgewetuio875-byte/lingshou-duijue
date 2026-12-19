/** 可注入的随机源。测试里用 scriptedRng / constantRng 把骰子固定住。 */
export interface Rng {
  /** [0, 1) */
  next(): number
  /** 含两端的整数。 */
  int(min: number, max: number): number
  /** 以 n/d 的概率返回 true。例如麻痹是 chance(1, 4)。 */
  chance(n: number, d: number): boolean
  pick<T>(items: readonly T[]): T
}

function intFromNext(next: () => number, min: number, max: number): number {
  const span = max - min + 1
  return min + Math.floor(next() * span)
}

export function rngFromState(state: { seed: number }): Rng {
  const next = () => {
    let a = state.seed | 0
    a = (a + 0x6d2b79f5) | 0
    state.seed = a >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int(min, max) {
      return intFromNext(next, min, max)
    },
    chance(n, d) {
      return this.int(1, d) <= n
    },
    pick(items) {
      if (items.length === 0) throw new Error('不能从空列表里抽')
      return items[this.int(0, items.length - 1)] as (typeof items)[number]
    },
  }
}

export function createRng(seed: number): Rng {
  return rngFromState({ seed: seed >>> 0 })
}

/** 每次 next() 都返回同一个数。适合「我不关心具体骰子」的集成测试。 */
export function constantRng(value = 0.5): Rng {
  const next = () => value
  return {
    next,
    int(min, max) {
      return intFromNext(next, min, max)
    },
    chance(n, d) {
      return this.int(1, d) <= n
    },
    pick(items) {
      if (items.length === 0) throw new Error('不能从空列表里抽')
      return items[this.int(0, items.length - 1)] as (typeof items)[number]
    },
  }
}

/**
 * int() / chance() 按给定序列返回，用完就抛错，避免测试悄悄用错骰子。
 * next() 默认固定 0.5。传入 nextValues 时按顺序取，用完后再回到 0.5。
 * 回合排序的平手掷骰、天意的先后和改目标都走 next()。
 */
export function scriptedRng(values: readonly number[], nextValues?: readonly number[]): Rng {
  let index = 0
  let nextIndex = 0
  const take = (min: number, max: number) => {
    const value = values[index]
    if (value === undefined) {
      throw new Error(`脚本随机数用完了（第 ${index + 1} 次 int）`)
    }
    index += 1
    if (value < min || value > max) {
      throw new Error(`脚本随机数 ${value} 不在 ${min}–${max} 内`)
    }
    return value
  }
  return {
    next() {
      if (!nextValues || nextIndex >= nextValues.length) return 0.5
      const value = nextValues[nextIndex] ?? 0.5
      nextIndex += 1
      return value
    },
    int(min, max) {
      return take(min, max)
    },
    chance(n, d) {
      return this.int(1, d) <= n
    },
    pick(items) {
      if (items.length === 0) throw new Error('不能从空列表里抽')
      return items[this.int(0, items.length - 1)] as (typeof items)[number]
    },
  }
}
