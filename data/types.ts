/**
 * 属性与克制表。
 *
 * 想加一种属性：在 `types` 数组末尾加一项，保存后刷新即可。
 * 战斗引擎不认识“官方属性”，只认这里的 id。
 *
 * 字段：
 * - id       英文短名，技能和灵兽用它来引用。不要有空格。
 * - name     界面上显示的名字，建议 1 个汉字。
 * - color    界面色条，任意 CSS 颜色。
 * - against  本属性「攻击」对方属性时的倍率。只写不是 1 的项。
 *            0 = 无效，0.5 = 效果不好，2 = 效果拔群。也可以写 4。
 *            没写到的组合一律按 1 倍。
 *
 * 对方有两个属性时，两个倍率相乘后再结算一次：
 *   2 × 2 = 4，2 × 0.5 = 1，任意一方是 0 则结果是 0。
 *
 * 倍率请用 0.25 的整数倍（0、0.25、0.5、1、2、4…），这样伤害舍入是精确的。
 *
 * 和主系列属性的对照（只在补毒、龙的克制时使用；已有的占位克制不改）：
 * 焰=火，潮=水，叶=草，雷=电，岩=岩石，霜=冰，风=飞行，影=幽灵，一般=一般。
 * 光按超能力：影打光是 2 倍、光打自己是 0.5，和幽灵打超能力一致。
 * 因此龙打光是 1 倍，不是妖精那种无效；毒打光也是 1 倍；光打毒是 2 倍。
 * 妖精=妖精。虫=虫，地面=地面。格斗仍不在这张表里。
 * 妖精攻击：龙 2，焰 0.5，毒 0.5，钢 0.5，恶 2。妖精防守：龙无效，毒 2 倍。
 * 恶=恶。恶攻击：光、影 2，恶、妖精 0.5。恶防守：妖精 2，影和恶 0.5，光无效。
 * 钢=钢。钢攻击：岩、霜、妖精 2，焰、潮、雷、钢 0.5。
 * 钢防守：一般、风、岩、光、叶、龙、霜、妖精、钢是 0.5，毒无效，焰 2 倍。
 */

export interface TypeData {
  /** 引用用的 id，例如 "flame"。 */
  id: string
  /** 显示名，例如 "焰"。 */
  name: string
  /** 按钮和芯片的颜色。 */
  color: string
  /**
   * 攻击方为本属性、防守方为键名属性时的倍率。
   * 键必须是另一项（或自己）的 id。
   */
  against: Record<string, number>
}

export const types: TypeData[] = [
  {
    id: 'flame',
    name: '焰',
    color: '#e25a32',
    against: {
      leaf: 2,
      frost: 2,
      tide: 0.5,
      stone: 0.5,
      flame: 0.5,
      // 火打龙：效果不好。火打钢是 2 倍。
      dragon: 0.5,
      steel: 2,
      bug: 2,
    },
  },
  {
    id: 'tide',
    name: '潮',
    color: '#3d8bfd',
    against: {
      flame: 2,
      stone: 2,
      leaf: 0.5,
      tide: 0.5,
      dragon: 0.5,
      ground: 2,
    },
  },
  {
    id: 'leaf',
    name: '叶',
    color: '#3aaa5a',
    against: {
      tide: 2,
      stone: 2,
      flame: 0.5,
      leaf: 0.5,
      gale: 0.5,
      // 草打毒、草打龙都是 0.5。
      poison: 0.5,
      dragon: 0.5,
      // 草打钢是 0.5。
      steel: 0.5,
      bug: 0.5,
      ground: 2,
    },
  },
  {
    id: 'spark',
    name: '雷',
    color: '#e2b227',
    against: {
      tide: 2,
      gale: 2,
      leaf: 0.5,
      stone: 0.5,
      spark: 0.5,
      dragon: 0.5,
      ground: 0,
    },
  },
  {
    id: 'stone',
    name: '岩',
    color: '#c48a52',
    against: {
      flame: 2,
      spark: 2,
      frost: 2,
      tide: 0.5,
      leaf: 0.5,
      gale: 0.5,
      steel: 0.5,
      bug: 2,
      ground: 0.5,
    },
  },
  {
    id: 'frost',
    name: '霜',
    color: '#6ec8de',
    against: {
      leaf: 2,
      gale: 2,
      flame: 0.5,
      tide: 0.5,
      frost: 0.5,
      // 冰打龙是 2 倍。冰打钢是 0.5。
      dragon: 2,
      steel: 0.5,
      ground: 2,
    },
  },
  {
    id: 'gale',
    name: '风',
    color: '#6fbf8d',
    against: {
      leaf: 2,
      stone: 2,
      spark: 0.5,
      // 风穿过光，完全无效。风打钢是 0.5。
      gleam: 0,
      steel: 0.5,
      bug: 2,
    },
  },
  {
    id: 'shade',
    name: '影',
    color: '#8b74b5',
    against: {
      gleam: 2,
      shade: 0.5,
      // 影打不中一般。影打恶是 0.5。
      plain: 0,
      dark: 0.5,
    },
  },
  {
    id: 'gleam',
    name: '光',
    color: '#f0d278',
    against: {
      shade: 2,
      gleam: 0.5,
      // 光按超能力对应：超能力打毒是 2 倍。超能力打钢是 0.5。
      poison: 2,
      steel: 0.5,
      // 光按超能力，打不中恶。
      dark: 0,
    },
  },
  {
    id: 'plain',
    name: '一般',
    color: '#c4b8a5',
    against: {
      stone: 0.5,
      // 一般打不中影，对应主系列一般系打幽灵。一般打钢是 0.5。
      shade: 0,
      steel: 0.5,
    },
  },
  {
    // 对应主系列毒。见文件顶部的属性对照。
    id: 'poison',
    name: '毒',
    color: '#a040a0',
    against: {
      leaf: 2,
      stone: 0.5,
      shade: 0.5,
      poison: 0.5,
      // 毒打妖精是 2 倍。毒打不中钢。
      fairy: 2,
      steel: 0,
      ground: 0.5,
    },
  },
  {
    // 对应主系列龙。光按超能力而不是妖精，所以龙打光仍是 1 倍。龙打妖精无效。
    id: 'dragon',
    name: '龙',
    color: '#6a4fd0',
    against: {
      dragon: 2,
      fairy: 0,
      steel: 0.5,
    },
  },
  {
    // 对应主系列妖精。妖精打恶是 2 倍。
    id: 'fairy',
    name: '妖精',
    color: '#f2a2c4',
    against: {
      dragon: 2,
      flame: 0.5,
      poison: 0.5,
      steel: 0.5,
      dark: 2,
    },
  },
  {
    // 对应主系列钢。格斗未加入，所以格斗的克制不在表里。
    id: 'steel',
    name: '钢',
    color: '#b8c4ce',
    against: {
      stone: 2,
      frost: 2,
      fairy: 2,
      flame: 0.5,
      tide: 0.5,
      spark: 0.5,
      steel: 0.5,
    },
  },
  {
    // 对应主系列恶。格斗未加入，所以格斗的克制不写。
    id: 'dark',
    name: '恶',
    color: '#5c4a6e',
    against: {
      gleam: 2,
      shade: 2,
      dark: 0.5,
      fairy: 0.5,
    },
  },
  {
    id: 'bug',
    name: '虫',
    color: '#9aa832',
    against: {
      leaf: 2,
      gleam: 2,
      dark: 2,
      flame: 0.5,
      gale: 0.5,
      poison: 0.5,
      shade: 0.5,
      steel: 0.5,
      fairy: 0.5,
    },
  },
  {
    id: 'ground',
    name: '地面',
    color: '#c9a35a',
    against: {
      flame: 2,
      spark: 2,
      poison: 2,
      stone: 2,
      steel: 2,
      leaf: 0.5,
      bug: 0.5,
      gale: 0,
    },
  },
]

export function typeById(id: string): TypeData | undefined {
  return types.find((type) => type.id === id)
}
