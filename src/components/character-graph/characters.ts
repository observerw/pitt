import charactersJson from '@/assets/characters/characters.json'
import characterRolesJson from '@/assets/characters/character-roles.json'

type AvatarModule = string | { src: string }

const avatarFiles = import.meta.glob('../../assets/characters/*.jpg', {
  eager: true,
  import: 'default',
}) as Record<string, AvatarModule>

export type Character = {
  name: string
  slug: string
  group: 'main' | 'supporting'
  avatar: string
  role: string
}

const characterRoles = characterRolesJson as Record<string, string>

function findAvatar(file: string): string {
  const match = Object.entries(avatarFiles).find(([path]) => path.endsWith(`/${file}`))
  if (!match) {
    throw new Error(`Missing avatar image for character file: ${file}`)
  }
  const avatar = match[1]
  return typeof avatar === 'string' ? avatar : avatar.src
}

export const characters: Character[] = charactersJson.map((character) => ({
  name: character.name,
  slug: character.slug,
  group: character.group as Character['group'],
  avatar: findAvatar(character.file),
  role: characterRoles[character.slug] ?? 'Pittsburgh Trauma Center staff',
}))

export const characterBySlug = new Map(characters.map((character) => [character.slug, character]))
export const characterIndexBySlug = new Map(
  characters.map((character, index) => [character.slug, index]),
)
