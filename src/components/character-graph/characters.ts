import portraits from 'virtual:pitt/portraits'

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

function findAvatar(file: string): string {
  const match = Object.entries(avatarFiles).find(([path]) => path.endsWith(`/${file}`))
  if (!match) {
    throw new Error(`Missing avatar image for character file: ${file}`)
  }
  const avatar = match[1]
  return typeof avatar === 'string' ? avatar : avatar.src
}

export const characters: Character[] = portraits.map((character) => ({
  name: character.name,
  slug: character.slug,
  group: character.group,
  avatar: findAvatar(character.file),
  role: character.role,
}))

export const characterBySlug = new Map(characters.map((character) => [character.slug, character]))
export const characterIndexBySlug = new Map(
  characters.map((character, index) => [character.slug, index]),
)
