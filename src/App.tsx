import { useState } from 'react'
import { validateData } from './engine/validate.ts'
import { BattleScreen } from './ui/BattleScreen.tsx'
import { RunScreen } from './ui/RunScreen.tsx'
import { SaveScreen } from './ui/SaveScreen.tsx'
import { TeamScreen, type BattleSetup } from './ui/TeamScreen.tsx'
import { TitleScreen } from './ui/TitleScreen.tsx'

export default function App() {
  const issues = validateData()
  const [screen, setScreen] = useState<'title' | 'team' | 'battle' | 'saves' | 'run'>('title')
  const [setup, setSetup] = useState<BattleSetup | null>(null)
  const [slot, setSlot] = useState(0)

  if (issues.length > 0) {
    return (
      <main className="app">
        <section className="title">
          <p className="eyebrow">数据还不能开打</p>
          <h1>先改一下图鉴</h1>
          <ul className="issues">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </section>
      </main>
    )
  }

  return (
    <main className="app">
      {screen === 'title' && <TitleScreen onBattle={() => setScreen('team')} onRun={() => setScreen('saves')} />}
      {screen === 'saves' && (
        <SaveScreen
          onBack={() => setScreen('title')}
          onOpen={(next) => {
            setSlot(next)
            setScreen('run')
          }}
        />
      )}
      {screen === 'run' && <RunScreen slot={slot} onExit={() => setScreen('saves')} />}
      {screen === 'team' && (
        <TeamScreen
          onBack={() => setScreen('title')}
          onStart={(next) => {
            setSetup(next)
            setScreen('battle')
          }}
        />
      )}
      {screen === 'battle' && setup && (
        <BattleScreen
          key={setup.seed}
          setup={setup}
          onExit={() => setScreen('team')}
          onRematch={() =>
            setSetup((current) =>
              current
                ? { ...current, seed: Math.floor(Math.random() * 0x7fffffff) + 1 }
                : current,
            )
          }
        />
      )}
    </main>
  )
}
