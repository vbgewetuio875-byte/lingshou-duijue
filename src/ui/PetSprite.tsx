import type { CSSProperties, ReactNode } from 'react'

import { abilityById } from '../../data/abilities.ts'
import { abilityBattleName, abilityStageDescription } from '../../data/abilityAwaken.ts'
import { speciesById } from '../../data/pets.ts'

interface Props {
  id: string
  fainted?: boolean
}

export function PetSprite({ id, fainted = false }: Props) {
  const pet = speciesById(id)
  if (pet?.image) {
    return (
      <div className={fainted ? 'pet is-fainted has-photo' : 'pet has-photo'}>
        <img src={pet.image} alt="" style={portraitStyle(pet.imagePosition, pet.imageZoom)} />
      </div>
    )
  }
  return (
    <div className={fainted ? 'pet is-fainted' : 'pet'} aria-hidden="true">
      {arts[id] ?? <DefaultMark />}
    </div>
  )
}

export function AbilityNote({ abilityId, stage }: { abilityId: string | null | undefined; stage?: number }) {
  const ability = abilityById(abilityId)
  if (!ability) return null
  return (
    <p className="ability">
      <b>{abilityBattleName(ability.name, stage)}</b>
      <span>{abilityStageDescription(ability.id, stage, ability.description)}</span>
    </p>
  )
}

function portraitStyle(position: string | undefined, zoom: number | undefined): CSSProperties {
  const scale = zoom ?? 1
  const [xRaw, yRaw] = (position ?? '50% 24%').split(/\s+/)
  const x = Number.parseFloat(xRaw ?? '50') / 100
  const y = Number.parseFloat(yRaw ?? '24') / 100
  if (scale <= 1) {
    return { width: '100%', height: '100%', objectPosition: position ?? '50% 24%' }
  }
  return {
    width: `${scale * 100}%`,
    height: `${scale * 100}%`,
    left: `${(0.5 - x * scale) * 100}%`,
    top: `${(0.5 - y * scale) * 100}%`,
  }
}

function DefaultMark() {
  return (
    <svg viewBox="0 0 128 128">
      <circle cx="64" cy="70" r="28" fill="#c4b8a5" />
      <circle cx="54" cy="66" r="3" fill="#24180f" />
      <circle cx="74" cy="66" r="3" fill="#24180f" />
    </svg>
  )
}

function Eyes({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r="3.3" fill="#24180f" />
      <circle cx={x + 22} cy={y} r="3.3" fill="#24180f" />
      <circle cx={x + 1.2} cy={y - 1.2} r="1.1" fill="#fffaf3" />
      <circle cx={x + 23.2} cy={y - 1.2} r="1.1" fill="#fffaf3" />
    </>
  )
}

const arts: Record<string, ReactNode> = {
  fox: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="30" ry="6" fill="rgba(0,0,0,0.18)" />
      <path d="M38 74 18 30l32 30Z" fill="#e25a32" />
      <path d="M26 40 36 58 22 54Z" fill="#f6d2bf" />
      <path d="M90 74 110 30 78 60Z" fill="#e25a32" />
      <path d="M102 40 92 58 106 54Z" fill="#f6d2bf" />
      <ellipse cx="64" cy="80" rx="32" ry="26" fill="#e25a32" />
      <ellipse cx="64" cy="88" rx="16" ry="13" fill="#f6d2bf" />
      <Eyes x={52} y={76} />
      <path d="M64 84 68 88 60 88Z" fill="#24180f" />
      <path d="M84 98c18 6 28-16 18-26-8 12-14 16-18 26Z" fill="#ef6a3a" />
      <path d="M104 70c8-14 2-16-4 2 4 4 6 8 4 12Z" fill="#f2c14b" />
      <path d="M108 60c6-10-2-8-6 6" fill="none" stroke="#e25a32" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  koi: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="34" ry="6" fill="rgba(0,0,0,0.18)" />
      <path d="M18 74c8-18 20-22 28-14-10 6-16 16-14 26-10-2-14-6-14-12Z" fill="#7eb6f5" />
      <path d="M96 78c16 2 22 14 10 22-8-8-14-10-22-8 6-8 8-12 12-14Z" fill="#3d8bfd" />
      <ellipse cx="62" cy="78" rx="34" ry="20" fill="#3d8bfd" />
      <ellipse cx="70" cy="82" rx="16" ry="10" fill="#d7ecff" />
      <circle cx="46" cy="74" r="3.2" fill="#24180f" />
      <circle cx="47.2" cy="73" r="1" fill="#fff" />
      <path d="M40 70c-10-2-14 4-10 6" fill="none" stroke="#d7ecff" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M40 80c-10 2-12 8-6 8" fill="none" stroke="#d7ecff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="78" cy="74" r="3" fill="#f6d27a" />
      <circle cx="90" cy="80" r="2.2" fill="#f6d27a" />
    </svg>
  ),
  deer: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="30" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M46 40c-8-16-2-28 6-24 2 8 2 14 0 20" fill="none" stroke="#2f8a45" strokeWidth="4" strokeLinecap="round" />
      <path d="M82 40c8-16 2-28-6-24-2 8-2 14 0 20" fill="none" stroke="#2f8a45" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 28c6 2 8 8 6 12" fill="none" stroke="#6fbf73" strokeWidth="3" strokeLinecap="round" />
      <path d="M80 28c-6 2-8 8-6 12" fill="none" stroke="#6fbf73" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="64" cy="86" rx="28" ry="20" fill="#3aaa5a" />
      <rect x="44" y="96" width="7" height="16" rx="3" fill="#2d7d45" />
      <rect x="58" y="98" width="7" height="14" rx="3" fill="#2d7d45" />
      <rect x="70" y="98" width="7" height="14" rx="3" fill="#2d7d45" />
      <rect x="82" y="96" width="7" height="16" rx="3" fill="#2d7d45" />
      <circle cx="64" cy="62" r="20" fill="#3aaa5a" />
      <ellipse cx="64" cy="70" rx="10" ry="8" fill="#f3e2c4" />
      <Eyes x={52} y={60} />
      <path d="M64 68 67 72 61 72Z" fill="#24180f" />
    </svg>
  ),
  bird: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="26" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M64 34 70 18 76 36" fill="#f0c43a" />
      <path d="M70 20 78 8 74 28" fill="#fff3c4" />
      <ellipse cx="66" cy="78" rx="26" ry="22" fill="#f0c43a" />
      <path d="M40 80c-16 4-22 16-12 18 6-8 14-12 22-12Z" fill="#e2b227" />
      <path d="M86 70c18-6 26 8 16 16-8-4-14-8-16-16Z" fill="#fff6d2" />
      <circle cx="58" cy="58" r="16" fill="#f0c43a" />
      <path d="M70 60 86 64 70 68Z" fill="#e25a32" />
      <circle cx="54" cy="56" r="3.2" fill="#24180f" />
      <circle cx="55.2" cy="55" r="1" fill="#fff" />
      <path d="M78 92c8 10 20 8 24-2" fill="none" stroke="#e2b227" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
  boulder: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="32" ry="6" fill="rgba(0,0,0,0.18)" />
      <path d="M30 96c2 8 10 12 18 10M80 106c8 2 16-2 18-10" stroke="#8a623c" strokeWidth="6" strokeLinecap="round" />
      <path d="M28 78 40 46h48l12 32-16 22H44Z" fill="#c48a52" />
      <path d="M44 50h40l8 24H36Z" fill="#d7a56a" />
      <rect x="46" y="70" width="36" height="22" rx="10" fill="#f0d2b0" />
      <Eyes x={50} y={78} />
      <path d="M64 84h6" stroke="#24180f" strokeWidth="2" strokeLinecap="round" />
      <path d="M48 58h10M70 54h12" stroke="#8a623c" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  cat: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="28" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M86 96c16 8 28 2 30-10-10 2-18 0-24-8 2 8 0 14-6 18Z" fill="#3c3558" />
      <ellipse cx="60" cy="86" rx="26" ry="20" fill="#b7c7ea" />
      <path d="M40 62 28 34l22 16Z" fill="#b7c7ea" />
      <path d="M34 42 42 54 32 52Z" fill="#eef3ff" />
      <path d="M78 62 90 34 68 50Z" fill="#b7c7ea" />
      <path d="M84 42 76 54 88 50Z" fill="#eef3ff" />
      <circle cx="58" cy="64" r="20" fill="#c9d6f5" />
      <ellipse cx="58" cy="72" rx="9" ry="7" fill="#eef3ff" />
      <Eyes x={48} y={62} />
      <path d="M58 70 61 74 55 74Z" fill="#7f8cb8" />
      <path d="M28 74c8 2 10 6 8 8M90 76c-6 2-8 6-4 8" stroke="#d7f6ff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  moth: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="28" ry="5" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="34" cy="78" rx="22" ry="28" fill="#6a587f" />
      <ellipse cx="94" cy="78" rx="22" ry="28" fill="#6a587f" />
      <ellipse cx="34" cy="74" rx="10" ry="14" fill="#ffe08a" />
      <ellipse cx="94" cy="74" rx="10" ry="14" fill="#ffe08a" />
      <ellipse cx="64" cy="80" rx="14" ry="22" fill="#3c3558" />
      <circle cx="64" cy="52" r="12" fill="#3c3558" />
      <circle cx="59" cy="50" r="2.4" fill="#ffe08a" />
      <circle cx="69" cy="50" r="2.4" fill="#ffe08a" />
      <path d="M56 40c-6-14 2-18 6-8M72 40c6-14-2-18-6-8" stroke="#ffe08a" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  ),
  bell: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="24" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M28 70c18-28 54-28 72 0-20 8-52 8-72 0Z" fill="#b7f0c8" />
      <path d="M40 66c12-16 36-16 48 0" fill="none" stroke="#e7fff0" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="64" cy="78" rx="16" ry="18" fill="#7dcaa0" />
      <circle cx="64" cy="52" r="12" fill="#7dcaa0" />
      <path d="M74 54 88 58 74 62Z" fill="#e25a32" />
      <circle cx="60" cy="50" r="2.6" fill="#24180f" />
      <path d="M58 92c6 12 16 8 18-2" fill="none" stroke="#7dcaa0" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  crab: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="34" ry="6" fill="rgba(0,0,0,0.18)" />
      <path d="M22 78c-8-16 4-28 16-20" fill="none" stroke="#c48a52" strokeWidth="8" strokeLinecap="round" />
      <path d="M106 78c8-16-4-28-16-20" fill="none" stroke="#c48a52" strokeWidth="8" strokeLinecap="round" />
      <ellipse cx="64" cy="84" rx="36" ry="22" fill="#c48a52" />
      <ellipse cx="64" cy="80" rx="22" ry="12" fill="#6fbf73" />
      <circle cx="50" cy="76" r="3" fill="#24180f" />
      <circle cx="78" cy="76" r="3" fill="#24180f" />
      <path d="M40 96h6M58 100h6M76 100h6M92 96h6" stroke="#8a623c" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
  hare: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="26" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M46 58c-4-28 8-40 12-18" fill="#d7f6ff" />
      <path d="M82 58c4-28-8-40-12-18" fill="#d7f6ff" />
      <path d="M50 50c-2-16 6-22 8-8" fill="#6fbf73" />
      <ellipse cx="64" cy="86" rx="24" ry="18" fill="#e7fbff" />
      <circle cx="64" cy="64" r="16" fill="#e7fbff" />
      <Eyes x={54} y={62} />
      <path d="M64 70 66 73 62 73Z" fill="#7f8cb8" />
      <circle cx="78" cy="90" r="6" fill="#d7f6ff" />
    </svg>
  ),
  candle: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="22" ry="5" fill="rgba(0,0,0,0.18)" />
      <rect x="52" y="62" width="24" height="40" rx="8" fill="#3c3558" />
      <path d="M64 62c8-16 2-28-2-34 10 8 16 22 2 34Z" fill="#b9a6d6" />
      <path d="M64 58c4-8 0-14-1-18 6 4 8 12 1 18Z" fill="#e7c4f0" />
      <circle cx="58" cy="78" r="2.4" fill="#e7c4f0" />
      <circle cx="70" cy="86" r="2.4" fill="#e7c4f0" />
      <path d="M58 96h12" stroke="#6a587f" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  ox: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="32" ry="6" fill="rgba(0,0,0,0.18)" />
      <path d="M40 58 24 36M88 58 104 36" stroke="#c48a52" strokeWidth="6" strokeLinecap="round" />
      <path d="M36 48 28 40M92 48 100 40" stroke="#f0c43a" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="64" cy="86" rx="30" ry="20" fill="#8a623c" />
      <circle cx="64" cy="60" r="20" fill="#a87848" />
      <ellipse cx="64" cy="68" rx="10" ry="8" fill="#f0d2b0" />
      <Eyes x={52} y={58} />
      <rect x="46" y="98" width="8" height="14" rx="3" fill="#6a4a30" />
      <rect x="74" y="98" width="8" height="14" rx="3" fill="#6a4a30" />
    </svg>
  ),
  sprout: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="26" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M64 70c-16-28-8-46 0-52 8 6 16 24 0 52Z" fill="#3aaa5a" />
      <path d="M64 48c14-8 22-2 18 8-10-2-16 0-18 8Z" fill="#6fbf73" />
      <ellipse cx="64" cy="88" rx="22" ry="16" fill="#7a62e0" />
      <circle cx="64" cy="72" r="12" fill="#7a62e0" />
      <Eyes x={54} y={70} />
      <path d="M52 96h8M68 96h8" stroke="#5a48b0" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
  frog: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="30" ry="5" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="40" cy="58" rx="14" ry="12" fill="#6fbf73" />
      <ellipse cx="88" cy="58" rx="14" ry="12" fill="#6fbf73" />
      <circle cx="40" cy="58" r="5" fill="#24180f" />
      <circle cx="88" cy="58" r="5" fill="#24180f" />
      <ellipse cx="64" cy="84" rx="32" ry="20" fill="#3aaa5a" />
      <ellipse cx="64" cy="88" rx="14" ry="8" fill="#c9f0c4" />
      <path d="M50 80c6 6 22 6 28 0" fill="none" stroke="#24180f" strokeWidth="2" strokeLinecap="round" />
      <circle cx="52" cy="96" r="4" fill="#a040a0" />
      <circle cx="76" cy="100" r="3" fill="#a040a0" />
    </svg>
  ),
  lampkoi: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="32" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M24 76c10-16 18-16 24-6-8 4-14 12-12 20-8-2-12-8-12-14Z" fill="#ffe08a" />
      <path d="M100 80c14 4 16 16 4 20-8-8-12-10-18-6 6-8 8-12 14-14Z" fill="#7eb6f5" />
      <ellipse cx="64" cy="80" rx="32" ry="18" fill="#f4e6cf" />
      <ellipse cx="70" cy="82" rx="14" ry="8" fill="#fff6d8" />
      <circle cx="48" cy="76" r="3" fill="#24180f" />
      <circle cx="49" cy="75" r="1" fill="#fff" />
      <circle cx="78" cy="74" r="3" fill="#ffe08a" />
      <circle cx="90" cy="82" r="2" fill="#ffe08a" />
    </svg>
  ),
  sunwyrm: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="114" rx="30" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M30 88c8-20 18-36 34-48 4 16 2 28-6 40-12 4-22 6-28 8Z" fill="#e25a32" />
      <path d="M98 86c-6-18-16-34-32-46-2 16 2 28 10 38 10 6 18 8 22 8Z" fill="#7a62e0" />
      <ellipse cx="64" cy="78" rx="22" ry="26" fill="#c48a52" />
      <path d="M64 40 70 22 76 42" fill="#f2c14b" />
      <circle cx="64" cy="62" r="14" fill="#e7c4a0" />
      <Eyes x={54} y={60} />
      <path d="M64 70 67 74 61 74Z" fill="#24180f" />
    </svg>
  ),
  jawbug: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="28" ry="5" fill="rgba(0,0,0,0.18)" />
      <path d="M28 70 18 42l24 18Z" fill="#9aa832" />
      <path d="M100 70 110 42 86 60Z" fill="#9aa832" />
      <ellipse cx="64" cy="78" rx="30" ry="22" fill="#6d7424" />
      <ellipse cx="64" cy="82" rx="16" ry="12" fill="#c9d56a" />
      <Eyes x={52} y={74} />
    </svg>
  ),
  honeybee: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="26" ry="5" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="34" cy="62" rx="16" ry="8" fill="#f2e7b0" transform="rotate(-20 34 62)" />
      <ellipse cx="94" cy="62" rx="16" ry="8" fill="#f2e7b0" transform="rotate(20 94 62)" />
      <ellipse cx="64" cy="78" rx="22" ry="18" fill="#f2c14b" />
      <path d="M46 78h36M46 86h36" stroke="#24180f" strokeWidth="4" />
      <Eyes x={54} y={70} />
    </svg>
  ),
  dunearm: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="30" ry="5" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="64" cy="82" rx="34" ry="20" fill="#c9a35a" />
      <path d="M40 70h10v16H40Zm16-4h10v20H56Zm16 4h10v16H72Z" fill="#a8843e" />
      <Eyes x={50} y={78} />
    </svg>
  ),
  mudcroc: (
    <svg viewBox="0 0 128 128">
      <ellipse cx="64" cy="112" rx="30" ry="5" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="64" cy="84" rx="36" ry="16" fill="#6a8f4e" />
      <ellipse cx="86" cy="80" rx="16" ry="8" fill="#4f6d38" />
      <Eyes x={48} y={76} />
      <path d="M78 84h16" stroke="#24180f" strokeWidth="3" />
    </svg>
  ),
}
