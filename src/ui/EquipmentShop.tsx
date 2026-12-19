import { equipment } from '../../data/equipment.ts'
import { buyEquipment } from '../engine/equipment.ts'
import type { MetaStats } from '../engine/save.ts'

export function EquipmentShop({
  meta,
  onBack,
  onSave,
}: {
  meta: MetaStats
  onBack: () => void
  onSave: (meta: MetaStats) => void
}) {
  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>装备商店 · {meta.points} 点</strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">买下后一直留着。一件同时只能给一只灵兽，只在闯关里作用于带着它的那一只。战后回复只给还没倒下的；香丸的 PP 倒下了也回复。</p>
        <div className="route-list">
          {equipment.map((item) => {
            const owned = meta.equipment.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className="route-node"
                disabled={owned || meta.points < item.price}
                onClick={() => {
                  const result = buyEquipment(meta, item.id)
                  if (result.ok) onSave(result.meta)
                }}
              >
                <b>
                  {item.name} · {owned ? '已拥有' : `${item.price} 点`}
                </b>
                <small>{item.description}</small>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
