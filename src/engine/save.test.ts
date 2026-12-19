import { describe, expect, it } from 'vitest'
import { startRun } from './campaign.ts'
import {
  SAVE_VERSION,
  decodeSlot,
  deleteSlot,
  emptySlot,
  encodeSlot,
  loadSlot,
  storeRun,
  writeSlot,
  type SaveStore,
  type SlotFile,
} from './save.ts'

function memory(): SaveStore {
  const map = new Map<string, string>()
  return {
    get: (key) => map.get(key) ?? null,
    set: (key, value) => {
      map.set(key, value)
    },
    remove: (key) => {
      map.delete(key)
    },
  }
}

describe('存档', () => {
  it('写进去再读出来是同一份旅程', () => {
    const store = memory()
    const run = startRun('夜路', 'gugu', 12)
    const file: SlotFile = { ...emptySlot(), name: '夜路', run }
    writeSlot(store, 1, file)
    const loaded = loadSlot(store, 1)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.file.version).toBe(SAVE_VERSION)
    expect(loaded.file.run).toEqual(run)
    deleteSlot(store, 1)
    const again = loadSlot(store, 1)
    expect(again.ok && again.file.run).toBeNull()
  })

  it('旧档补上版本，过新的档拒绝打开', () => {
    const legacy = decodeSlot(JSON.stringify({ name: '旧档', meta: { bestStage: 4 }, run: null }))
    expect(legacy.ok).toBe(true)
    if (!legacy.ok) return
    expect(legacy.file.version).toBe(SAVE_VERSION)
    expect(legacy.file.meta.bestStage).toBe(4)
    expect(legacy.file.meta.runs).toBe(0)

    const versionZero = decodeSlot(JSON.stringify({ version: 0, name: '更旧', meta: {}, run: null }))
    expect(versionZero.ok && versionZero.file.version).toBe(SAVE_VERSION)

    const newer = decodeSlot(JSON.stringify({ version: SAVE_VERSION + 1, name: '未来', run: null }))
    expect(newer.ok).toBe(false)

    const broken = decodeSlot('{')
    expect(broken.ok).toBe(false)

    const ended = startRun('终', 'cat', 3)
    ended.status = 'ended'
    ended.cleared = 6
    const stored = storeRun(emptySlot(), { ...ended, status: 'active' }, ended)
    expect(stored.meta.bestStage).toBe(6)
    expect(stored.meta.runs).toBe(1)
    expect(storeRun(stored, ended, ended).meta.runs).toBe(1)
    expect(encodeSlot(stored)).toContain(`"version":${SAVE_VERSION}`)
  })
})
