import { pointsForClear } from './collection.ts'
import type { OwnedPet } from './collection.ts'
import { zeroBonus } from './collection.ts'
import type { RunState } from './runmodel.ts'
import type { StatBlock } from '../../data/pets.ts'

/** 存档版本。读到更高的版本就拒绝，避免把新档写成旧档。 */
export const SAVE_VERSION = 2
export const SLOT_COUNT = 3

export interface PointAwardRecord {
  cleared: number
  points: number
  lines: string[]
}

export interface MetaStats {
  bestStage: number
  runs: number
  points: number
  pity: number
  /** 抽卡用的随机种子，每次抽取后前进。 */
  gachaCursor: number
  owned: OwnedPet[]
  lastAward: PointAwardRecord | null
  /** 开局最多带几只。旧档没有这个字段时当作 1。 */
  startSlots: number
  /** 见过或拿到过的遗物。旧档没有时，只算当前带着的。 */
  discoveredRelics: string[]
  /** 买下的装备。 */
  equipment: string[]
  /** 每只灵兽当前带着的装备。一件同时只能给一只。 */
  equipmentLoadout: Record<string, string>
}

export interface SlotFile {
  version: number
  name: string
  meta: MetaStats
  run: RunState | null
}

export interface SaveStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export type DecodeResult = { ok: true; file: SlotFile } | { ok: false; error: string }

export function slotKey(slot: number): string {
  return `lingshou.run.v${SAVE_VERSION}.slot.${slot}`
}

const legacySlotKey = (slot: number) => `lingshou.run.v1.slot.${slot}`

export function emptySlot(): SlotFile {
  return {
    version: SAVE_VERSION,
    name: '',
    meta: {
      bestStage: 0,
      runs: 0,
      points: 0,
      pity: 0,
      gachaCursor: 1,
      owned: [],
      lastAward: null,
      startSlots: 1,
      discoveredRelics: [],
      equipment: [],
      equipmentLoadout: {},
    },
    run: null,
  }
}

export function encodeSlot(file: SlotFile): string {
  return JSON.stringify({ ...file, version: SAVE_VERSION })
}

/**
 * 没有 version 的旧对象当成第 1 版。
 * version 为 0 时补上缺的字段。
 * 比当前版本新的存档不加载。
 */
export function decodeSlot(raw: string | null): DecodeResult {
  if (raw === null || raw.trim() === '') return { ok: true, file: emptySlot() }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: '存档读不出来。' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: '存档是空的。' }
  const record = parsed as Record<string, unknown>
  const version = record.version
  if (typeof version === 'number' && version > SAVE_VERSION) {
    return { ok: false, error: '这个存档是更新的版本，当前游戏打不开。' }
  }
  const name = typeof record.name === 'string' ? record.name : ''
  const run = record.run == null ? null : readRun(record.run)
  if (record.run != null && !run) return { ok: false, error: '存档里的旅程不完整。' }
  const meta = readMeta(record.meta, run)
  return { ok: true, file: { version: SAVE_VERSION, name: run?.name || name, meta, run } }
}

function readMeta(value: unknown, run: RunState | null): MetaStats {
  const meta = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const owned = Array.isArray(meta.owned) ? readOwned(meta.owned) : inferOwned(run)
  return {
    bestStage: numberOr(meta.bestStage, 0),
    runs: numberOr(meta.runs, 0),
    points: numberOr(meta.points, 0),
    pity: numberOr(meta.pity, 0),
    gachaCursor: numberOr(meta.gachaCursor, 1) || 1,
    owned,
    lastAward: readAward(meta.lastAward),
    startSlots: clampSlots(meta.startSlots),
    discoveredRelics: Array.isArray(meta.discoveredRelics)
      ? meta.discoveredRelics.filter((id): id is string => typeof id === 'string')
      : [...(run?.relics ?? [])],
    equipment: Array.isArray(meta.equipment) ? meta.equipment.filter((id): id is string => typeof id === 'string') : [],
    equipmentLoadout: readLoadout(meta.equipmentLoadout),
  }
}

function readLoadout(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  const loadout: Record<string, string> = {}
  for (const [speciesId, equipmentId] of Object.entries(value as Record<string, unknown>)) {
    if (typeof equipmentId === 'string' && equipmentId) loadout[speciesId] = equipmentId
  }
  return loadout
}

function readOwned(value: unknown[]): OwnedPet[] {
  const owned: OwnedPet[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const pet = entry as { speciesId?: unknown; bonus?: unknown; talent?: unknown; awakened?: unknown; abilityStage?: unknown }
    if (typeof pet.speciesId !== 'string' || !pet.speciesId) continue
    owned.push({
      speciesId: pet.speciesId,
      bonus: readBonus(pet.bonus),
      talent: readTalent(pet.talent),
      ...(pet.awakened === true ? { awakened: true } : {}),
      ...(pet.abilityStage === 2 || pet.abilityStage === 3 ? { abilityStage: pet.abilityStage } : {}),
    })
  }
  return owned
}

function readBonus(value: unknown): StatBlock {
  const bonus = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const zero = zeroBonus()
  return {
    hp: numberOr(bonus.hp, zero.hp),
    atk: numberOr(bonus.atk, zero.atk),
    def: numberOr(bonus.def, zero.def),
    spa: numberOr(bonus.spa, zero.spa),
    spd: numberOr(bonus.spd, zero.spd),
    spe: numberOr(bonus.spe, zero.spe),
  }
}

/** 旧档没有图鉴时，把当初那只（uid 以 -1 结尾）当作唯一拥有的宠物。 */
function inferOwned(run: RunState | null): OwnedPet[] {
  if (!run) return []
  const starter = run.party.find((mon) => mon.uid.endsWith('-1')) ?? run.party[0]
  if (!starter) return []
  return [{ speciesId: starter.speciesId, bonus: zeroBonus(), talent: 'plain' }]
}

function readTalent(value: unknown): string {
  if (typeof value === 'string' && ['weak', 'plain', 'elite', 'superb'].includes(value)) return value
  return 'plain'
}

function readBonusMap(value: unknown): Record<string, StatBlock> {
  if (!value || typeof value !== 'object') return {}
  const map: Record<string, StatBlock> = {}
  for (const [id, bonus] of Object.entries(value as Record<string, unknown>)) {
    map[id] = readBonus(bonus)
  }
  return map
}

function readAward(value: unknown): MetaStats['lastAward'] {
  if (!value || typeof value !== 'object') return null
  const award = value as { cleared?: unknown; points?: unknown; lines?: unknown }
  return {
    cleared: numberOr(award.cleared, 0),
    points: numberOr(award.points, 0),
    lines: Array.isArray(award.lines) ? award.lines.filter((line) => typeof line === 'string') : [],
  }
}

function readNode(value: unknown): RunState['choices'][number] {
  const node = value && typeof value === 'object' ? (value as RunState['choices'][number]) : null
  if (!node) {
    return { id: 'broken', kind: 'battle', title: '野路', detail: '', foeIds: [], foeLevel: 1, format: 'singles' }
  }
  return {
    ...node,
    format: node.format === 'doubles' ? 'doubles' : 'singles',
  }
}

function readRun(value: unknown): RunState | null {
  if (!value || typeof value !== 'object') return null
  const run = value as Partial<RunState>
  if (!Array.isArray(run.party) || run.party.length === 0) return null
  const phases = ['route', 'battle', 'reward', 'learn', 'shop', 'rest', 'event', 'relic', 'ended'] as const
  const phase = phases.find((item) => item === run.phase) ?? 'route'
  return {
    name: typeof run.name === 'string' ? run.name : '未命名旅程',
    seed: numberOr(run.seed, 1),
    cursor: numberOr(run.cursor, numberOr(run.seed, 1)),
    serial: numberOr(run.serial, run.party.length),
    status: run.status === 'ended' ? 'ended' : 'active',
    stage: Math.max(1, numberOr(run.stage, 1)),
    cleared: Math.max(0, numberOr(run.cleared, 0)),
    money: Math.max(0, numberOr(run.money, 0)),
    bag: Array.isArray(run.bag) ? run.bag : [],
    relics: Array.isArray(run.relics) ? run.relics.filter((id) => typeof id === 'string') : [],
    relicOffer: Array.isArray(run.relicOffer) ? run.relicOffer.filter((id) => typeof id === 'string') : [],
    pendingRelic: typeof run.pendingRelic === 'string' ? run.pendingRelic : null,
    relicThen: run.relicThen === 'advance' ? 'advance' : 'reward',
    party: run.party,
    speciesBonus: readBonusMap(run.speciesBonus),
    phase: run.status === 'ended' ? 'ended' : phase,
    resume:
      run.resume === 'reward' || run.resume === 'shop' || run.resume === 'rest' || run.resume === 'event' || run.resume === 'relic'
        ? run.resume
        : 'route',
    choices: Array.isArray(run.choices) ? run.choices.map(readNode) : [],
    node: run.node ? readNode(run.node) : null,
    offers: Array.isArray(run.offers) ? run.offers : [],
    learns: Array.isArray(run.learns) ? run.learns : [],
    shop: Array.isArray(run.shop) ? run.shop : [],
    eventId: typeof run.eventId === 'string' ? run.eventId : null,
    notices: Array.isArray(run.notices) ? run.notices.filter((line) => typeof line === 'string') : [],
    summary: typeof run.summary === 'string' ? run.summary : '',
    seenRelics: Array.isArray(run.seenRelics) ? run.seenRelics.filter((id) => typeof id === 'string') : [],
    divineTrail: run.divineTrail === 'skip' || run.divineTrail === 'done' ? run.divineTrail : 'none',
  }
}

function clampSlots(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1
  return Math.max(1, Math.min(6, Math.floor(value)))
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback
}

export function loadSlot(store: SaveStore, slot: number): DecodeResult {
  const current = store.get(slotKey(slot))
  if (current) return decodeSlot(current)
  return decodeSlot(store.get(legacySlotKey(slot)))
}

export function writeSlot(store: SaveStore, slot: number, file: SlotFile): void {
  store.set(slotKey(slot), encodeSlot(file))
}

export function deleteSlot(store: SaveStore, slot: number): void {
  store.remove(slotKey(slot))
  store.remove(legacySlotKey(slot))
}

export function browserStore(): SaveStore {
  return {
    get(key) {
      return localStorage.getItem(key)
    },
    set(key, value) {
      localStorage.setItem(key, value)
    },
    remove(key) {
      localStorage.removeItem(key)
    },
  }
}

/** 把旅程写进档位。刚结束时结算点数，并记下最好成绩。重复保存不会再发一次。 */
export function storeRun(file: SlotFile, prev: RunState | null, run: RunState): SlotFile {
  const justEnded = prev?.status !== 'ended' && run.status === 'ended'
  const award = justEnded ? pointsForClear(run.cleared) : null
  return {
    version: SAVE_VERSION,
    name: run.name || file.name,
    run,
    meta: {
      ...file.meta,
      bestStage: Math.max(file.meta.bestStage, run.cleared),
      runs: file.meta.runs + (justEnded ? 1 : 0),
      points: file.meta.points + (award?.total ?? 0),
      lastAward: award ? { cleared: award.cleared, points: award.total, lines: award.lines } : file.meta.lastAward,
      discoveredRelics: [
        ...new Set([...(file.meta.discoveredRelics ?? []), ...(run.seenRelics ?? []), ...run.relics]),
      ],
    },
  }
}
