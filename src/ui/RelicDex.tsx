import { relicRarityColor, relicRarityName, relics, type RelicRarity } from '../../data/relics.ts'

const order: RelicRarity[] = ['common', 'rare', 'epic', 'legendary']

export function RelicDex({ discovered, onBack }: { discovered: readonly string[]; onBack: () => void }) {
  const known = new Set(discovered)
  return (
    <section className="team">
      <header className="topbar">
        <button type="button" className="text-btn" onClick={onBack}>
          返回
        </button>
        <strong>遗物图鉴</strong>
        <span />
      </header>
      <div className="pad">
        <p className="hint">见过或拿到过的遗物会记下来。还没见过的只显示稀有度。</p>
        {order.map((rarity) => (
          <div key={rarity} className="route-list">
            <b style={{ color: relicRarityColor[rarity] }}>{relicRarityName[rarity]}</b>
            {relics
              .filter((relic) => relic.rarity === rarity)
              .map((relic) => {
                const seen = known.has(relic.id)
                return (
                  <article key={relic.id} className="route-node" style={{ boxShadow: `inset 0 0 0 2px ${relicRarityColor[rarity]}` }}>
                    <b>{seen ? relic.name : '???'}</b>
                    <small>
                      {relicRarityName[rarity]} · {seen ? relic.description : '还没见过。'}
                    </small>
                  </article>
                )
              })}
          </div>
        ))}
      </div>
    </section>
  )
}
