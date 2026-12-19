/**
 * 技能特效。不写在招式上时，按属性用这里的默认效果。
 * 招式的可选字段 fx 可以改成下面任意一个 id。
 *
 * 物理招式会扑向目标，特殊招式飞出对应属性的弹道，变化招式在目标身上发光。
 */

export const fxIds = [
  'burst',
  'splash',
  'leaf',
  'bolt',
  'rock',
  'ice',
  'wind',
  'shadow',
  'light',
  'impact',
  'bubble',
  'dragon',
  'breath',
] as const

export type FxId = (typeof fxIds)[number]

/** 属性 id → 默认特效。新属性没写在这里时，用 impact。 */
export const typeFx: Record<string, FxId> = {
  flame: 'burst',
  tide: 'splash',
  leaf: 'leaf',
  spark: 'bolt',
  stone: 'rock',
  frost: 'ice',
  gale: 'wind',
  shade: 'shadow',
  gleam: 'light',
  plain: 'impact',
  poison: 'bubble',
  dragon: 'dragon',
  fairy: 'light',
  steel: 'rock',
  dark: 'shadow',
}

export function fxFor(type: string, override?: string): FxId {
  if (override && (fxIds as readonly string[]).includes(override)) return override as FxId
  return typeFx[type] ?? 'impact'
}
