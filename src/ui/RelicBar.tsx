import { useState } from 'react'
import { itemById } from '../../data/items.ts'
import { relicById, relicRarityColor, relicRarityName } from '../../data/relics.ts'

export function RelicBar({ ids }: { ids: readonly string[] }) {
  const [open, setOpen] = useState<string | null>(null)
  if (ids.length === 0) return null
  const relic = open ? relicById(open) : undefined
  const old = open && !relic ? itemById(open) : undefined
  return (
    <>
      <div className="relic-bar" aria-label="遗物">
        {ids.map((id) => {
          const data = relicById(id)
          const color = data ? relicRarityColor[data.rarity] : '#9aa3ad'
          const name = data?.name ?? itemById(id)?.name ?? id
          return (
            <button key={id} type="button" className="relic-chip" style={{ borderColor: color, color }} onClick={() => setOpen(id)}>
              {name}
            </button>
          )
        })}
      </div>
      {open && (
        <div className="sheet-back" onClick={() => setOpen(null)} role="presentation">
          <div className="sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="遗物">
            <header className="sheet-head">
              <h2>{relic?.name ?? old?.name ?? open}</h2>
              <button type="button" className="text-btn" onClick={() => setOpen(null)}>
                关闭
              </button>
            </header>
            <p className="hint">{relic ? relicRarityName[relic.rarity] : '遗物'}</p>
            <p>{relic?.description ?? old?.description}</p>
          </div>
        </div>
      )}
    </>
  )
}
