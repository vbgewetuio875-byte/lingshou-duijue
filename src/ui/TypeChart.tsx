import { types } from '../../data/types.ts'

export function TypeChart({ onClose }: { onClose: () => void }) {
  return (
    <div className="sheet-back" onClick={onClose} role="presentation">
      <div
        className="sheet chart-sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label="属性克制表"
      >
        <header className="sheet-head">
          <h2>属性克制</h2>
          <button type="button" className="text-btn" onClick={onClose}>
            关闭
          </button>
        </header>
        <p className="hint">行是攻击方，列是防守方。双属性把两个格子的倍率相乘。</p>
        <div className="chart-scroll">
          <table className="chart">
            <thead>
              <tr>
                <th>攻＼守</th>
                {types.map((type) => (
                  <th key={type.id} style={{ color: type.color }}>
                    {type.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {types.map((attack) => (
                <tr key={attack.id}>
                  <th style={{ color: attack.color }}>{attack.name}</th>
                  {types.map((defense) => {
                    const value = attack.against[defense.id] ?? 1
                    return (
                      <td key={defense.id} className={cellClass(value)}>
                        {cellText(value)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="legend">
          <span className="super">2 效果拔群</span>
          <span>1 普通</span>
          <span className="weak">½ 效果不好</span>
          <span className="immune">0 没有效果</span>
        </p>
      </div>
    </div>
  )
}

function cellClass(value: number): string {
  if (value === 0) return 'immune'
  if (value < 1) return 'weak'
  if (value > 1) return 'super'
  return 'flat'
}

function cellText(value: number): string {
  if (value === 0.5) return '½'
  if (value === 0.25) return '¼'
  if (value === 1) return '·'
  return String(value)
}
