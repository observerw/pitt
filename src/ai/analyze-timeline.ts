import type { SeasonKey } from '../lib/site'
import seasonOne from './timeline/s1.json'
import seasonTwo from './timeline/s2.json'

type Notes = {
  title: string
  participants?: string[]
  scenes?: Record<string, number[]>
  steps: Record<string, string>
}

const notes: Record<SeasonKey, Record<string, Notes>> = { s1: seasonOne, s2: seasonTwo }

// Match the names used in the scripts, avoiding ambiguous first names like Michael and John.
const aliases: Record<string, string> = {
  'Al-Hashimi': 'baran-al-hashimi',
  McKay: 'cassie-mckay',
  Dana: 'dana-evans',
  Whitaker: 'dennis-whitaker',
  Langdon: 'frank-langdon',
  Collins: 'heather-collins',
  Abbot: 'jack-abbot',
  Mel: 'melissa-king',
  Robby: 'michael-robinavitch',
  Ellis: 'parker-ellis',
  Samira: 'samira-mohan',
  Santos: 'trinity-santos',
  Javadi: 'victoria-javadi',
  Kiara: 'kiara-alfaro',
  Gloria: 'gloria-underwood',
  Shen: 'john-shen',
  Garcia: 'yolanda-garcia',
  Shamsi: 'eileen-shamsi',
  Adamson: 'montgomery-adamson',
  Ogilvie: 'james-ogilvie',
  Joy: 'joy-kwon',
}

export type Story = {
  id: number
  title: string
  cast: string[]
  nodes: { episode: number; text: string }[]
}

export function analyzeTimeline(
  season: SeasonKey,
  markdown: string,
  shifts: { episode: number; body: string }[],
): Story[] {
  // The first section after a scene break is the setting (index 0).
  const scripts = new Map(
    shifts.map(({ episode, body }) => [episode, body.split(/^---\s*$/m).slice(1)]),
  )
  const rows = markdown.split('\n').filter((line) => /^\|\s*\d+\s*\|/.test(line))
  if (!rows.length) throw new Error(`No event rows for ${season}`)
  const names = new RegExp(`\\b(${Object.keys(aliases).join('|')})\\b`, 'g')

  return rows.map((row) => {
    const [, number, title, summary, appearances] = row.split('|').map((cell) => cell.trim())
    const episodes = (appearances.match(/\d+/g) ?? []).map(Number)
    const entry = notes[season][title]
    if (!entry || Object.keys(entry.steps).join() !== episodes.join()) {
      throw new Error(`Update src/ai/timeline/${season}.json for event ${number} (${title})`)
    }
    const { scenes, steps, participants } = entry
    const cast = new Set<string>()
    const collect = (text: string) => {
      for (const [name] of text.matchAll(names)) cast.add(aliases[name])
    }
    collect(title + ' ' + summary)

    const nodes = episodes.map((episode) => {
      const script = scripts.get(episode)
      if (!script) throw new Error(`Missing transcript for ${title} E${episode}`)
      // Reviewed scene references supplement people omitted by the merged summaries.
      for (const index of scenes?.[episode] ?? []) {
        const scene = script[index]
        if (!scene) throw new Error(`Missing scene ${index} for ${title} E${episode}`)
        for (const [, speaker] of scene.matchAll(/^\*\*([^:*\n]+):\*\*/gm)) collect(speaker)
      }
      const text = steps[episode]
      collect(text)
      return { episode, text }
    })
    // In mixed scenes, use the reviewed list to exclude unrelated conversations.
    return {
      id: Number(number),
      title: entry.title,
      cast: participants ? participants.flatMap((name) => aliases[name] ?? []) : [...cast],
      nodes,
    }
  })
}
