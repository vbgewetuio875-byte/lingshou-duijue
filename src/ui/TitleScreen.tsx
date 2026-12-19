import { useState } from 'react'
import { species } from '../../data/pets.ts'
import { PetSprite } from './PetSprite.tsx'
import { TypeChart } from './TypeChart.tsx'

export function TitleScreen({ onBattle, onRun }: { onBattle: () => void; onRun: () => void }) {
  const [chart, setChart] = useState(false)

  return (
    <section className="title">
      <p className="eyebrow">夜市木台 · 回合对决</p>
      <div className="seal" aria-hidden="true">
        对决
      </div>
      <h1>灵兽对决</h1>
      <p className="lede">
        对战模式自由组队。闯关模式从 1 级带一只灵兽上路，赢了拿经验和道具，也能把新的灵兽收入队伍。
      </p>
      <div className="roster">
        {species.map((pet) => (
          <figure key={pet.id}>
            <PetSprite id={pet.id} />
            <figcaption>{pet.name}</figcaption>
          </figure>
        ))}
      </div>
      <div className="title-actions">
        <button type="button" className="btn" onClick={onBattle}>
          对战模式
        </button>
        <button type="button" className="btn" onClick={onRun}>
          闯关模式
        </button>
        <button type="button" className="btn ghost" onClick={() => setChart(true)}>
          看属性克制
        </button>
      </div>
      {chart && <TypeChart onClose={() => setChart(false)} />}
    </section>
  )
}
