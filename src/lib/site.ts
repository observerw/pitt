export type SeasonKey = 's1' | 's2'

export type SeasonBrief = {
  key: SeasonKey
  number: number
  label: string
  hours: string
  intro: string
  events: {
    title: string
    detail: string
  }[]
}

export const seasonMeta: Record<SeasonKey, SeasonBrief> = {
  s1: {
    key: 's1',
    number: 1,
    label: 'Season 1',
    hours: '7:00 AM — 9:00 PM · 15 episodes',
    intro:
      'Robby starts the day on Dr. Adamson’s death anniversary and ends it inside the wreckage of Pittfest. Every major thread runs through him.',
    events: [
      {
        title: 'The anniversary',
        detail:
          'Dr. Adamson’s death sets the emotional clock, while Theresa and David’s “list” opens a season-long public-safety thread.',
      },
      {
        title: 'The breach',
        detail:
          'Santos spots tampered vials and missing Librium. Robby exposes Langdon’s theft and fires the resident he trusted most.',
      },
      {
        title: 'Pittfest',
        detail:
          '112 injured, 106 survive. Leah dies, Jake tells Robby he is not his father, and McKay is arrested at the hospital.',
      },
      {
        title: 'The aftermath',
        detail:
          'Dana is assaulted and contemplates leaving; Collins loses a pregnancy; Robby offers Langdon a second chance and loses him for good.',
      },
    ],
  },
  s2: {
    key: 's2',
    number: 2,
    label: 'Season 2',
    hours: '7:00 AM — 9:00 PM · 15 episodes',
    intro:
      'Robby’s last shift before a three-month sabbatical brings a new acting director, a sober Langdon and an ER under siege from outside.',
    events: [
      {
        title: 'The successor',
        detail:
          'Al-Hashimi takes over Trauma One, earns Robby’s respect, then hides her epilepsy. He gives her until Monday to disclose it.',
      },
      {
        title: 'The return',
        detail:
          'Langdon comes back 186 days sober. Robby accepts him at work but refuses the private reconciliation he asks for.',
      },
      {
        title: 'The siege',
        detail:
          'Westbridge closes, a cyberattack shuts down the EHR, ICE raids the ER and five nurses plus EVS staff leave. The team keeps working on paper.',
      },
      {
        title: 'The exit',
        detail:
          'Duke’s motorcycle is repaired. Robby rides off without a goodbye, his return date “fluid.”',
      },
    ],
  },
}

export const seasons = [seasonMeta.s1, seasonMeta.s2]

export function seasonKeyFromNumber(number: number): SeasonKey {
  return number === 2 ? 's2' : 's1'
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
