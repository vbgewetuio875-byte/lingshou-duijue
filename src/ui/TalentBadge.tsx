import { talentById, tierOf } from '../engine/collection.ts'

export function TalentBadge({ talent }: { talent: string | undefined }) {
  const tier = talentById(talent)
  return <i className={`talent talent-${tier.id}`}>{tier.name}</i>
}

export function TierMark({ speciesId }: { speciesId: string }) {
  const tier = tierOf(speciesId)
  if (tier.id !== 'divine') return null
  return <i className="badge divine">{tier.name}</i>
}

export function divineClass(speciesId: string): string {
  return tierOf(speciesId).id === 'divine' ? 'tier-divine' : ''
}
