/**
 * 闯关模式的升级技能。对战模式不看这张表，仍用 data/pets.ts 的 moves。
 *
 * 1 级开局正好三招：两记不同属性、威力 40 的攻击，加一记变化。之后每 5 级学会一招：5、10、15……60。
 * 绝品的专属技能写在 31 级，不占这每 5 级的一格。
 */

export interface LearnEntry {
  level: number
  move: string
}

const cadence = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]

function rows(starters: readonly string[], line: readonly string[], exclusive?: string): LearnEntry[] {
  const learned: LearnEntry[] = starters.map((move) => ({ level: 1, move }))
  cadence.forEach((level, index) => {
    const move = line[index]
    if (move) learned.push({ level, move })
  })
  if (exclusive) learned.push({ level: 31, move: exclusive })
  return learned.sort((a, b) => a.level - b.level)
}

export const learnsets: Record<string, LearnEntry[]> = {
  fox: rows(
    ['ember', 'tackle', 'leer'],
    ['wildfire', 'recover', 'quickattack', 'agility', 'takedown', 'sparkjab', 'rockthrow', 'iceclaw', 'thunder', 'shadebeam', 'fairywind', 'leafblade'],
  ),
  koi: rows(
    ['tidedrop', 'zap', 'sandattack'],
    ['recover', 'seismic', 'leer', 'tidecrush', 'tidestorm', 'thunder', 'icebeam', 'sludge', 'powergem', 'aurabeam', 'aquajet', 'acid'],
  ),
  deer: rows(
    ['leafcut', 'rockthrow', 'growth'],
    ['sleeppowder', 'poisonpowder', 'recover', 'leer', 'toxic', 'solar', 'leafblade', 'vine', 'ember', 'playrough', 'icebeam', 'sludge'],
  ),
  bird: rows(
    ['gust', 'zap', 'leer'],
    ['windblade', 'agility', 'leer', 'takedown', 'confuseray', 'aerial', 'hurricane', 'gust', 'rockthrow', 'ember', 'iceshard', 'sparkjab'],
  ),
  boulder: rows(
    ['rockthrow', 'tackle', 'leer'],
    ['furyswipes', 'takedown', 'quickattack', 'sandattack', 'seismic', 'rockthrow', 'stoneedge', 'powergem', 'ember', 'ironbash', 'tidecrush', 'tackle'],
  ),
  cat: rows(
    ['snowball', 'shadespark', 'leer'],
    ['toxic', 'confuseray', 'quickattack', 'leer', 'haze', 'icebeam', 'blizzard', 'iceshard', 'bite', 'nightslash', 'shadebite', 'crunch'],
  ),
  tianshen: rows(
    ['tackle', 'ember', 'leer'],
    ['thunder', 'recover', 'leer', 'agility', 'growth', 'hyper', 'tackle', 'swift', 'ember', 'sparkjab', 'rockthrow', 'playrough'],
    'godstrike',
  ),
  patient: rows(
    ['poisonfang', 'dragonpuff', 'leer'],
    ['sludgebomb', 'dragonbreath', 'toxic', 'leer', 'recover', 'outrage', 'dragonpulse', 'sludge', 'ember', 'acid', 'poisonfang', 'shadebite'],
    'fatebite',
  ),
  gugu: rows(
    ['tidedrop', 'acid', 'leer'],
    ['sludgebomb', 'poisonsting', 'recover', 'toxic', 'haze', 'tidecrush', 'tidestorm', 'aquajet', 'ember', 'sludge', 'acid', 'icebeam'],
    'badtide',
  ),
  moth: rows(
    ['flash', 'shadespark', 'confuseray'],
    ['aurabeam', 'shadowstrike', 'leer', 'toxic', 'agility', 'psywave', 'mindblow', 'shadebeam', 'ember', 'shadebite', 'nightslash', 'fairywind'],
  ),
  bell: rows(
    ['gust', 'tackle', 'sandattack'],
    ['agility', 'sandattack', 'leer', 'takedown', 'recover', 'aerial', 'hurricane', 'gust', 'ember', 'thunder', 'iceshard', 'tackle'],
  ),
  crab: rows(
    ['rockthrow', 'tidedrop', 'leer'],
    ['hydro', 'furyswipes', 'recover', 'sandattack', 'takedown', 'stoneedge', 'powergem', 'tidecrush', 'ember', 'rockthrow', 'aquajet', 'ironbash'],
  ),
  hare: rows(
    ['snowball', 'leafcut', 'growth'],
    ['growth', 'recover', 'leer', 'sleeppowder', 'quickattack', 'icebeam', 'blizzard', 'leafblade', 'thunder', 'vine', 'solar', 'iceshard'],
  ),
  candle: rows(
    ['shadespark', 'ember', 'confuseray'],
    ['flash', 'toxic', 'leer', 'haze', 'bite', 'shadebeam', 'shadebite', 'nightslash', 'crunch', 'psywave', 'shadespark', 'hypnosis'],
  ),
  ox: rows(
    ['sparkjab', 'rockthrow', 'leer'],
    ['thunder', 'takedown', 'leer', 'sandattack', 'agility', 'sparkjab', 'thunderpunch', 'stoneedge', 'ember', 'zap', 'powergem', 'rockthrow'],
  ),
  sprout: rows(
    ['dragonpuff', 'leafcut', 'leer'],
    ['dragonbreath', 'absorb', 'growth', 'recover', 'quickattack', 'outrage', 'dragonpulse', 'leafblade', 'thunder', 'vine', 'solar', 'ember'],
  ),
  frog: rows(
    ['acid', 'tidedrop', 'poisonpowder'],
    ['sludgebomb', 'hydro', 'toxic', 'recover', 'haze', 'sludge', 'acid', 'tidecrush', 'ember', 'poisonfang', 'aquajet', 'icebeam'],
  ),
  lampkoi: rows(
    ['flash', 'tidedrop', 'sandattack'],
    ['aurabeam', 'recover', 'leer', 'agility', 'haze', 'psywave', 'mindblow', 'tidestorm', 'ember', 'hypnosis', 'aquajet', 'powergem'],
  ),
  sunwyrm: rows(
    ['dragonpuff', 'ember', 'leer'],
    ['wildfire', 'takedown', 'leer', 'dragonbreath', 'recover', 'outrage', 'dragonpulse', 'blaze', 'thunder', 'flamewave', 'flarecharge', 'rockthrow'],
    'sunflare',
  ),
  pansy: rows(
    ['fairywind', 'flash', 'leer'],
    ['moonlight', 'flash', 'aurabeam', 'leer', 'recover', 'playrough', 'dazzle', 'psywave', 'ember', 'charm', 'mindblow', 'shadebeam'],
    'thoughtbloom',
  ),
  peini: rows(
    ['blazeclaw', 'bite', 'leer'],
    ['flarecharge', 'flamejab', 'takedown', 'kindle', 'quickattack', 'blaze', 'flamewave', 'ember', 'snarl', 'wildfire', 'crunch', 'darkpulse'],
    'oddflame',
  ),
  cola: rows(
    ['tackle', 'ember', 'leer'],
    ['takedown', 'seismic', 'growth', 'recover', 'tackle', 'hyper', 'swift', 'ember', 'playrough', 'thunder', 'rockthrow', 'sparkjab'],
    'colaburst',
  ),
  chest: rows(
    ['shadespark', 'gust', 'confuseray'],
    ['shadebeam', 'shadowstrike', 'toxic', 'nightslash', 'shadebite', 'bite', 'leer', 'crunch', 'psywave', 'hypnosis', 'flash', 'playrough'],
    'moonmoth',
  ),
  fuwang: rows(
    ['fairywind', 'steelglint', 'leer'],
    ['moonlight', 'steelflash', 'steelblade', 'ironbash', 'recover', 'playrough', 'dazzle', 'steelcannon', 'ember', 'bullet', 'charm', 'psywave'],
    'calmglow',
  ),
  omiko: rows(
    ['ironbash', 'tackle', 'leer'],
    ['steelblade', 'takedown', 'quickattack', 'steelflash', 'steelcannon', 'bullet', 'irondefense', 'ember', 'rockthrow', 'playrough', 'thunder', 'tackle'],
    'omikoblade',
  ),
  sefa: rows(
    ['bite', 'fairywind', 'leer'],
    ['snarl', 'darkpulse', 'crunch', 'playrough', 'dazzle', 'charm', 'ember', 'tackle', 'confuseray', 'nightslash', 'moonlight', 'hypnosis'],
    'liekiss',
  ),
  pujie: rows(
    ['tidedrop', 'fairywind', 'leer'],
    ['tidecrush', 'moonlight', 'dazzle', 'aquajet', 'ember', 'playrough', 'recover', 'icebeam', 'sludge', 'thunder', 'charm', 'hypnosis'],
    'godwrath',
  ),
  dakaikai: rows(
    ['tidedrop', 'leafcut', 'leer'],
    ['tidecrush', 'leafblade', 'aquajet', 'vine', 'recover', 'solar', 'tidestorm', 'sleeppowder', 'growth', 'icebeam', 'sludge', 'thunder'],
    'wellspring',
  ),
  w: rows(
    ['dragonpuff', 'tidedrop', 'leer'],
    ['dragonpulse', 'tidecrush', 'aquajet', 'outrage', 'tidestorm', 'recover', 'icebeam', 'ember', 'thunder', 'sludge', 'leafblade', 'playrough'],
    'canglong',
  ),
  xericczar: rows(
    ['ember', 'ironbash', 'leer'],
    ['wildfire', 'steelblade', 'steelflash', 'blaze', 'steelcannon', 'bullet', 'irondefense', 'recover', 'flamewave', 'steelglint', 'thunder', 'takedown'],
    'edict',
  ),
  jawbug: rows(
    ['bugbite', 'tackle', 'leer'],
    ['furycutter', 'bugbuzz', 'rockthrow', 'stringshot', 'tackle', 'bullet', 'ironbash', 'recover', 'ember', 'thunder', 'quickattack', 'takedown'],
  ),
  honeybee: rows(
    ['bugbite', 'gust', 'leer'],
    ['bugbuzz', 'furycutter', 'stringshot', 'aerial', 'quickattack', 'agility', 'recover', 'tackle', 'ember', 'thunder', 'takedown', 'playrough'],
  ),
  dunearm: rows(
    ['mudshot', 'tackle', 'sandattack'],
    ['heavystomp', 'earthquake', 'dig', 'rockthrow', 'irondefense', 'recover', 'tackle', 'ember', 'thunder', 'stoneedge', 'quickattack', 'takedown'],
  ),
  mudcroc: rows(
    ['mudshot', 'tidedrop', 'leer'],
    ['earthquake', 'tidecrush', 'heavystomp', 'dig', 'aquajet', 'recover', 'tackle', 'icebeam', 'thunder', 'sludge', 'rockthrow', 'takedown'],
  ),
}
