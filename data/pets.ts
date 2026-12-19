/**
 * 灵兽（宠物）图鉴。对战模式开局就会学会 moves 里的技能，最多 4 个。
 * 闯关模式不看 moves，改看 data/learnsets.ts，1 级只带其中一两招。
 *
 * 想加一只：复制下面任意一块，改 id，填种族值和技能 id。
 * id 不要和已有的重复。moves 里的每一项必须是 data/moves.ts 里的 id。
 * types 写 1 个或 2 个属性 id。
 *
 * ──── 字段 ────
 * id       引用名。
 * name     显示名。
 * types    属性，1–2 个。双属性的克制是两项相乘。
 * base     种族值。HP / 攻击 atk / 防御 def / 特攻 spa / 特防 spd / 速度 spe。
 * moves    技能 id，1–4 个。顺序就是战斗按钮从左到右、从上到下的顺序。
 * blurb    图鉴里的一句话，不参与战斗。
 * ivs      可选。个体值，每项 0–31，不写的项按 31（满个体）。
 * evs      可选。努力值，每项 0–252，不写的项按 0。
 * nature   可选。data/natures.ts 的 id。不写则中性。
 * ability  可选。data/abilities.ts 的特性 id。不写就没有特性。
 * userDesigned  可选。true 时抽卡固定为绝品，不看种族值。玩家设计的灵兽都写 true，以后新加的也一样。
 * image    可选。头像地址，一般放在 public/ 下，例如 "/pets/tianshen.jpg"。
 *          不写则用内置的矢量形象。圆形裁切，object-fit: cover。
 *
 * 示例（取消注释即可让焰尾狐变成胆小性格、速度努力值拉满）：
 *   nature: 'timid',
 *   evs: { spe: 252 },
 *
 * 能力值怎么从种族值换算，见 README 的「能力值公式」。
 * 预设对手是潮鳞鲤、岩甲兽、霜影猫。
 */

export interface StatBlock {
  hp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
}

export interface SpeciesData {
  id: string
  name: string
  types: string[]
  base: StatBlock
  moves: string[]
  blurb: string
  ivs?: Partial<StatBlock>
  evs?: Partial<StatBlock>
  nature?: string
  /** data/abilities.ts 的 id。 */
  ability?: string
  /**
   * 头像。public 目录下的路径用 "/pets/xxx.jpg" 这种根路径，
   * 开发服务器和构建结果都能直接访问。
   */
  image?: string
  /** 圆形裁切时，原图上要对准圆心的点，例如 "30% 36%"。 */
  imagePosition?: string
  /** 大于 1 时放大后再裁，用来把脸拉近、把旁边的字裁掉。默认 1。 */
  imageZoom?: number
  /** true 时抽卡档固定为绝品，除非另外写了 gachaTier。玩家设计的灵兽写上。 */
  userDesigned?: boolean
  /** 抽卡档 id。写了就盖过种族值和 userDesigned。神品用 "divine"。 */
  gachaTier?: string
  /**
   * true 时只能靠抽卡获得。建档时那一次、还没有图鉴的选宠表里不列出，
   * 野路和事件招募也不会送来。抽到之后，开局可以带上，也能强化、觉醒。
   */
  gachaOnly?: boolean
}

export const species: SpeciesData[] = [
  {
    id: 'fox',
    name: '焰尾狐',
    types: ['flame'],
    base: { hp: 72, atk: 58, def: 52, spa: 104, spd: 68, spe: 112 },
    moves: ['ember', 'tackle', 'leer', 'heatwave'],
    ability: 'emberheart',
    blurb: '尾尖总是燃着。它更相信火候，而不是蛮力。',
  },
  {
    id: 'koi',
    name: '潮鳞鲤',
    types: ['tide'],
    base: { hp: 104, atk: 52, def: 86, spa: 92, spd: 98, spe: 48 },
    moves: ['tidedrop', 'zap', 'sandattack', 'muddywater'],
    ability: 'tidecore',
    blurb: '把潮水存在鳞片里，急不来的那种对手。',
  },
  {
    id: 'deer',
    name: '苔角鹿',
    types: ['leaf'],
    base: { hp: 88, atk: 102, def: 88, spa: 58, spd: 78, spe: 62 },
    moves: ['leafcut', 'rockthrow', 'growth', 'protect'],
    ability: 'mosshorn',
    blurb: '鹿角上长着一层会随季节变色的苔。',
  },
  {
    id: 'bird',
    name: '雷羽雀',
    types: ['spark', 'gale'],
    base: { hp: 66, atk: 80, def: 50, spa: 98, spd: 54, spe: 120 },
    moves: ['gust', 'zap', 'leer', 'discharge'],
    ability: 'staticdown',
    blurb: '飞过的地方会先响起细碎的电。',
  },
  {
    id: 'boulder',
    name: '岩甲兽',
    types: ['stone'],
    base: { hp: 100, atk: 118, def: 128, spa: 42, spd: 74, spe: 30 },
    moves: ['rockthrow', 'tackle', 'leer', 'rockslide'],
    ability: 'rockhide',
    blurb: '甲壳是一整块还温热的岩石。慢慢地，但是很重。',
  },
  {
    id: 'cat',
    name: '霜影猫',
    types: ['frost', 'shade'],
    base: { hp: 74, atk: 110, def: 60, spa: 64, spd: 74, spe: 116 },
    moves: ['snowball', 'shadespark', 'leer', 'icywind'],
    ability: 'frosthide',
    blurb: '踩在霜上没有声音。一般属性的招式碰不到它。',
  },
  {
    id: 'tianshen',
    name: '天神',
    types: ['plain'],
    base: { hp: 100, atk: 100, def: 90, spa: 100, spd: 80, spe: 80 },
    moves: ['tackle', 'ember', 'leer', 'godstrike'],
    ability: 'rich',
    userDesigned: true,
    image: '/pets/tianshen.jpg',
    blurb: '技能是占位：猛撞和先制是一般系物理本系，雷击暂代特殊攻击，自我修复用来回到满血。',
  },
  {
    id: 'patient',
    name: '被天意侵蚀的精神病人',
    types: ['poison', 'dragon'],
    base: { hp: 92, atk: 92, def: 92, spa: 92, spd: 92, spe: 92 },
    moves: ['poisonfang', 'dragonpuff', 'leer', 'fatebite'],
    ability: 'tianyi',
    userDesigned: true,
    image: '/pets/tianyi.png',
    blurb: '四招都是占位：毒击、污泥炸弹是毒本系，龙爪、龙息是龙本系。',
  },
  {
    id: 'gugu',
    name: '古古坏',
    types: ['tide', 'poison'],
    base: { hp: 130, atk: 65, def: 100, spa: 65, spd: 130, spe: 60 },
    moves: ['tidedrop', 'acid', 'leer', 'badtide'],
    ability: 'yihuai',
    userDesigned: true,
    image: '/pets/guguhuai.jpg',
    imagePosition: '30% 38%',
    imageZoom: 2.2,
    blurb: '技能是占位：水炮是潮本系，污泥炸弹是毒本系，瞪眼降防御，毒针用来上剧毒。',
  },
  {
    id: 'moth',
    name: '萤灯蛾',
    types: ['gleam', 'shade'],
    base: { hp: 64, atk: 45, def: 50, spa: 108, spd: 75, spe: 126 },
    moves: ['flash', 'shadespark', 'confuseray', 'trickroom'],
    ability: 'glimwing',
    blurb: '翅膀上的灯只在夜里亮。光不够的时候，它会把灯拧到最亮。',
  },
  {
    id: 'bell',
    name: '风铃雀',
    types: ['gale'],
    base: { hp: 60, atk: 70, def: 50, spa: 85, spd: 55, spe: 134 },
    moves: ['gust', 'tackle', 'sandattack', 'tailwind'],
    ability: 'tailwind',
    blurb: '落下来的时候先带起一阵小风，自己也跟着快一点。',
  },
  {
    id: 'crab',
    name: '岩苔蟹',
    types: ['stone', 'tide'],
    base: { hp: 80, atk: 105, def: 120, spa: 40, spd: 85, spe: 50 },
    moves: ['rockthrow', 'tidedrop', 'leer', 'wideguard'],
    ability: 'hardcase',
    blurb: '壳上长着潮水泡过的青苔。毒粉沾上去也渗不进去。',
  },
  {
    id: 'hare',
    name: '霜芽兔',
    types: ['frost', 'leaf'],
    base: { hp: 70, atk: 55, def: 60, spa: 95, spd: 70, spe: 92 },
    moves: ['snowball', 'leafcut', 'growth', 'icywind'],
    ability: 'frostbud',
    blurb: '耳朵尖结着一层薄霜。快撑不住时，霜会一下子结实。',
  },
  {
    id: 'candle',
    name: '影烛',
    types: ['shade'],
    base: { hp: 68, atk: 50, def: 60, spa: 110, spd: 80, spe: 102 },
    moves: ['shadespark', 'ember', 'confuseray', 'heatwave'],
    ability: 'wisp',
    blurb: '火苗是冷的。挨到它的人会觉得皮肤被燎了一下。',
  },
  {
    id: 'ox',
    name: '雷角牛',
    types: ['spark', 'stone'],
    base: { hp: 90, atk: 110, def: 85, spa: 50, spd: 60, spe: 91 },
    moves: ['sparkjab', 'rockthrow', 'leer', 'discharge'],
    ability: 'charged',
    blurb: '角上总积着电。撞上去的时候，电会还到对方身上。',
  },
  {
    id: 'sprout',
    name: '龙芽',
    types: ['dragon', 'leaf'],
    base: { hp: 78, atk: 100, def: 75, spa: 90, spd: 70, spe: 97 },
    moves: ['dragonpuff', 'leafcut', 'leer', 'helpinghand'],
    ability: 'dragonpress',
    blurb: '芽还没张开，上场时先把气势顶出来。',
  },
  {
    id: 'frog',
    name: '毒雾蛙',
    types: ['poison', 'tide'],
    base: { hp: 85, atk: 70, def: 75, spa: 100, spd: 90, spe: 84 },
    moves: ['acid', 'tidedrop', 'poisonpowder', 'muddywater'],
    ability: 'venomskin',
    blurb: '皮肤自己就在分泌毒。别人的毒对它没有用。',
  },
  {
    id: 'lampkoi',
    name: '光鳞鲤',
    types: ['gleam', 'tide'],
    base: { hp: 88, atk: 60, def: 80, spa: 112, spd: 95, spe: 85 },
    moves: ['flash', 'tidedrop', 'sandattack', 'healpulse'],
    ability: 'scalelight',
    blurb: '鳞片能把夜里的灯收进来。灯快灭的时候反而更亮。',
  },
  {
    id: 'sunwyrm',
    name: '曜龙',
    types: ['dragon', 'flame'],
    base: { hp: 86, atk: 120, def: 80, spa: 110, spd: 74, spe: 70 },
    moves: ['dragonpuff', 'ember', 'leer', 'sunflare'],
    ability: 'searscale',
    blurb: '鳞缝里留着没熄的火。体力见底时，火会一起涌出来。',
  },
  {
    id: 'pansy',
    name: '三色堇',
    types: ['fairy', 'gleam'],
    base: { hp: 80, atk: 70, def: 85, spa: 70, spd: 85, spe: 110 },
    moves: ['fairywind', 'flash', 'leer', 'thoughtbloom'],
    ability: 'sourceless',
    userDesigned: true,
    image: '/pets/sansejin.jpg',
    imagePosition: '60% 20%',
    imageZoom: 4,
    blurb: '技能是占位：妖风和月华是妖精本系，灵光是光本系，迷惑光用来让对手混乱。',
  },
  {
    id: 'omiko',
    name: '大日女之御巫',
    types: ['steel'],
    base: { hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 },
    moves: ['ironbash', 'tackle', 'leer', 'omikoblade'],
    ability: 'reflect',
    userDesigned: true,
    image: '/pets/omiko.png',
    imagePosition: '50% 50%',
    blurb: '技能是占位：铁壁冲撞和钢刃是钢本系，猛撞带反作用，瞪眼降防御。',
  },
  {
    id: 'peini',
    name: '陪你奇怪',
    types: ['flame', 'dark'],
    base: { hp: 100, atk: 120, def: 100, spa: 80, spd: 100, spe: 60 },
    moves: ['blazeclaw', 'bite', 'leer', 'oddflame'],
    ability: 'flamewill',
    userDesigned: true,
    image: '/pets/peinqiguai.jpg',
    imagePosition: '50% 42%',
    imageZoom: 1.35,
    blurb: '焰与恶。开局是炎爪、恶咬和瞪眼，专属怪火仍是焰。',
  },
  {
    id: 'fuwang',
    name: '阜望东',
    types: ['steel', 'fairy'],
    base: { hp: 95, atk: 75, def: 80, spa: 110, spd: 70, spe: 70 },
    moves: ['fairywind', 'steelglint', 'leer', 'calmglow'],
    ability: 'chenzhi',
    userDesigned: true,
    image: '/pets/fuwangdong.jpg',
    imagePosition: '50% 32%',
    imageZoom: 2,
    blurb: '技能是占位：月华是妖精特殊，钢闪是钢特殊，钢刃是钢物理，瞪眼降防御。',
  },
  {
    id: 'cola',
    name: '奶瓶里装可乐',
    types: ['plain'],
    base: { hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 },
    moves: ['tackle', 'ember', 'leer', 'colaburst'],
    ability: 'nahow',
    userDesigned: true,
    image: '/pets/naiping.jpg',
    imagePosition: '50% 42%',
    imageZoom: 1.4,
    blurb: '技能是占位：猛撞、先制和念力投是一般本系，瞪眼降防御。',
  },
  {
    id: 'chest',
    name: '储物箱',
    types: ['shade'],
    base: { hp: 120, atk: 70, def: 100, spa: 100, spd: 60, spe: 100 },
    moves: ['shadespark', 'gust', 'confuseray', 'moonmoth'],
    ability: 'moonwing',
    userDesigned: true,
    image: '/pets/chuwuxiang.jpg',
    imagePosition: '82% 22%',
    imageZoom: 4.4,
    blurb: '技能是占位：影波和影火是影特殊，影袭是影物理，迷惑光让对手混乱。',
  },
  {
    id: 'sefa',
    name: '威·赛法利娅',
    types: ['dark', 'fairy'],
    base: { hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 },
    moves: ['bite', 'fairywind', 'leer', 'liekiss'],
    ability: 'fraud',
    userDesigned: true,
    image: '/pets/weisaifaliya.jpg',
    imagePosition: '54% 38%',
    imageZoom: 1.9,
    blurb: '恶与妖精。开局是恶咬、妖风和瞪眼，专属谎吻会把人绕晕。',
  },
  {
    id: 'pujie',
    name: '小扑街',
    types: ['tide', 'fairy'],
    base: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: ['tidedrop', 'fairywind', 'leer', 'godwrath'],
    ability: 'deity',
    userDesigned: true,
    gachaTier: 'divine',
    gachaOnly: true,
    image: '/pets/xiaopujie.png',
    imagePosition: '50% 50%',
    imageZoom: 1,
    blurb: '潮与妖精。只能抽卡遇见。开局是潮滴、妖风和瞪眼，专属神之怒仍是潮。',
  },
  {
    id: 'dakaikai',
    name: '大开开',
    types: ['tide', 'leaf'],
    base: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: ['tidedrop', 'leafcut', 'leer', 'wellspring'],
    ability: 'spring',
    userDesigned: true,
    gachaTier: 'divine',
    gachaOnly: true,
    image: '/pets/dakaikai.jpg',
    imagePosition: '48% 38%',
    imageZoom: 1.15,
    blurb: '潮与叶。只能抽卡遇见。开局是潮滴、叶切和瞪眼，专属不竭泉涌会把打出的伤害涌回自己。',
  },
  {
    id: 'w',
    name: 'w',
    types: ['dragon', 'tide'],
    base: { hp: 90, atk: 90, def: 90, spa: 90, spd: 90, spe: 90 },
    moves: ['dragonpuff', 'tidedrop', 'leer', 'canglong'],
    ability: 'huilan',
    userDesigned: true,
    image: '/pets/w.jpg',
    imagePosition: '52% 58%',
    imageZoom: 1.15,
    blurb: '龙与潮。开局是龙弹、潮滴和瞪眼，专属苍龙怒涛有时打乱对手的命中和速度。',
  },
  {
    id: 'xericczar',
    name: 'Xeric Czar',
    types: ['flame', 'steel'],
    base: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: ['ember', 'ironbash', 'leer', 'edict'],
    ability: 'godforce',
    userDesigned: true,
    gachaTier: 'divine',
    image: '/pets/xericczar.jpg',
    imagePosition: '50% 32%',
    imageZoom: 1.8,
    blurb: '焰与钢。开局是火花、铁壁冲撞和瞪眼。神之力在挨下对手第一击后提升五项能力。',
  },
  {
    id: 'jawbug',
    name: '铁颚锹',
    types: ['bug'],
    base: { hp: 65, atk: 105, def: 100, spa: 40, spd: 70, spe: 60 },
    moves: ['bugbite', 'tackle', 'leer', 'strugglebug'],
    ability: 'ironjaw',
    blurb: '一对铁颚。虫属性的物理招式更有力。',
  },
  {
    id: 'honeybee',
    name: '蜜刺蜂',
    types: ['bug', 'gale'],
    base: { hp: 60, atk: 80, def: 45, spa: 75, spd: 60, spe: 110 },
    moves: ['bugbite', 'gust', 'leer', 'strugglebug'],
    ability: 'swarm',
    blurb: '飞得很快。体力掉到一半以下时，虫属性招式更疼。',
  },
  {
    id: 'dunearm',
    name: '沙丘犰',
    types: ['ground'],
    base: { hp: 80, atk: 100, def: 110, spa: 40, spd: 80, spe: 50 },
    moves: ['mudshot', 'tackle', 'sandattack', 'earthquake'],
    ability: 'sandarmor',
    blurb: '甲壳上满是沙子，特殊招式打在上面会卸掉一截。',
  },
  {
    id: 'mudcroc',
    name: '泥沼鳄',
    types: ['ground', 'tide'],
    base: { hp: 95, atk: 110, def: 85, spa: 55, spd: 75, spe: 55 },
    moves: ['mudshot', 'tidedrop', 'leer', 'earthquake'],
    ability: 'mire',
    blurb: '打中的时候，常常把对手拖慢一拍。',
  },
]

/** 组队界面「预设对手」使用的队伍，按这个顺序出场。 */
export const presetFoeIds = ['koi', 'boulder', 'cat']

const byId = new Map(species.map((pet) => [pet.id, pet]))

export function speciesById(id: string): SpeciesData | undefined {
  return byId.get(id)
}
