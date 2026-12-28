import seasons from 'virtual:pitt/seasons'

export { seasons }
export type SeasonKey = (typeof seasons)[number]['key']

export function seasonKeyFromNumber(number: number): SeasonKey {
  return `s${number}`
}

export function seasonPath(key: SeasonKey): string {
  return withBase(`/seasons/${key}/`)
}

export function shiftPath(key: SeasonKey, episode: number): string {
  return withBase(`/seasons/${key}/shifts/${String(episode).padStart(2, '0')}/`)
}

export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${base}${normalized}` || '/'
}
