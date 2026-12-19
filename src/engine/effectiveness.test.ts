import { describe, expect, it } from 'vitest'
import { effectivenessOf, type TypeChart } from './effectiveness.ts'
import { validateData } from './validate.ts'

const chart: TypeChart = {
  flame: { leaf: 2, tide: 0.5, stone: 0 },
  tide: { flame: 2 },
  plain: { shade: 0 },
  shade: { plain: 0 },
}

describe('属性相性', () => {
  it('单项 2 倍、0.5 倍、0 倍，没写的组合是 1 倍', () => {
    expect(effectivenessOf('flame', ['leaf'], chart).value).toBe(2)
    expect(effectivenessOf('flame', ['tide'], chart).value).toBe(0.5)
    expect(effectivenessOf('flame', ['stone'], chart).value).toBe(0)
    expect(effectivenessOf('flame', ['gleam'], chart).value).toBe(1)
  })

  it('双属性把两个倍率相乘，包括 4 倍、抵消成 1 倍、以及任何 0', () => {
    expect(effectivenessOf('tide', ['flame', 'flame'], chart).value).toBe(4)
    expect(effectivenessOf('flame', ['leaf', 'tide'], chart).value).toBe(1)
    expect(effectivenessOf('flame', ['leaf', 'stone'], chart).value).toBe(0)
    expect(effectivenessOf('plain', ['frost', 'shade'], chart).value).toBe(0)
    expect(effectivenessOf('shade', ['plain'], chart).value).toBe(0)
  })

  it('相性用整数比保存，双属性只准备一次舍入', () => {
    const doubled = effectivenessOf('tide', ['flame', 'flame'], chart)
    expect(doubled.num / doubled.den).toBe(4)
    const cancelled = effectivenessOf('flame', ['leaf', 'tide'], chart)
    expect(cancelled.num).toBe(cancelled.den)
  })

  it('自带的克制表符合占位设计，并且整份数据能通过检查', () => {
    expect(effectivenessOf('flame', ['frost']).value).toBe(2)
    expect(effectivenessOf('tide', ['flame']).value).toBe(2)
    expect(effectivenessOf('flame', ['tide']).value).toBe(0.5)
    expect(effectivenessOf('shade', ['plain']).value).toBe(0)
    expect(effectivenessOf('plain', ['shade']).value).toBe(0)
    expect(effectivenessOf('gale', ['gleam']).value).toBe(0)
    expect(effectivenessOf('flame', ['frost', 'shade']).value).toBe(2)
    expect(effectivenessOf('plain', ['frost', 'shade']).value).toBe(0)
    expect(validateData()).toEqual([])
  })
})
