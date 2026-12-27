import relationshipsJson from '@/assets/characters/relationships.json'
import { characters } from './characters'

type RawRelationship = {
  source: string
  target: string
  label: string
}

type RawRelationshipGroup = {
  id: string
  label: string
  description: string
  relationships: RawRelationship[]
}

type RawRelationshipData = {
  groups: RawRelationshipGroup[]
}

export type Relationship = {
  id: string
  source: string
  target: string
  label: string
}

export type RelationshipGroup = {
  id: string
  label: string
  description: string
  relationships: Relationship[]
}

const rawData = relationshipsJson as RawRelationshipData
const knownSlugs = new Set(characters.map((character) => character.slug))
const knownGroupIds = new Set<string>()

function normalizeGroup(rawGroup: RawRelationshipGroup): RelationshipGroup {
  if (knownGroupIds.has(rawGroup.id)) {
    throw new Error(`Duplicate relationship group: ${rawGroup.id}`)
  }
  knownGroupIds.add(rawGroup.id)

  const seen = new Set<string>()
  const relationships: Relationship[] = rawGroup.relationships.map((raw) => {
    if (!knownSlugs.has(raw.source) || !knownSlugs.has(raw.target)) {
      throw new Error(
        `Unknown character in relationship (${rawGroup.id}): ${raw.source} → ${raw.target}`,
      )
    }

    const id = `${raw.source}__${raw.target}`
    if (seen.has(id)) {
      throw new Error(`Duplicate relationship (${rawGroup.id}): ${id}`)
    }
    seen.add(id)

    return {
      id,
      source: raw.source,
      target: raw.target,
      label: raw.label,
    }
  })

  return {
    id: rawGroup.id,
    label: rawGroup.label,
    description: rawGroup.description,
    relationships,
  }
}

export const relationshipGroups: RelationshipGroup[] = rawData.groups.map(normalizeGroup)
