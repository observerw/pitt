import { CharacterGraph } from '@/components/character-graph/CharacterGraph'
import { characters } from '@/components/character-graph/characters'
import { PittLogo } from '@/components/PittLogo'

const seasonBriefs = [
  {
    season: 'Season 1',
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
  {
    season: 'Season 2',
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
]

export default function App() {
  return (
    <div id="top" className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-40 border-b border-white/12 bg-black/95">
        <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between gap-6 px-5 lg:px-10">
          <a
            href="#overview"
            className="group flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pitt-yellow"
            aria-label="The Shift Atlas — back to overview"
          >
            <PittLogo className="h-9 w-auto text-pitt-yellow" />
            <span className="hidden h-7 w-px bg-white/20 sm:block" aria-hidden="true" />
            <span className="hidden text-[15px] font-semibold uppercase leading-none tracking-[0.14em] text-white sm:block">
              The Shift Atlas
            </span>
          </a>

        </div>
      </header>

      <main>
        <section id="overview" className="section-anchor bg-pitt-yellow text-black">
          <div className="mx-auto flex max-w-[1480px] flex-col items-center px-5 pb-14 pt-12 text-center lg:pb-16 lg:pt-14">
            <PittLogo className="w-full max-w-[560px] text-black" />
            <h1 className="mt-7 font-display text-[clamp(2.4rem,4.6vw,4.4rem)] uppercase leading-[0.92] tracking-[-0.005em]">
              The Shift Atlas
            </h1>
            <p className="mt-5 max-w-[560px] text-lg leading-relaxed text-black/80 md:text-xl">
              A guide to Seasons 1 and 2 of The Pitt: thirty hours inside one Pittsburgh emergency
              department.
            </p>
            <a
              href="#seasons"
              className="mt-7 inline-flex items-center gap-3 bg-black px-5 py-3 text-base font-semibold text-pitt-yellow transition-colors hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            >
              Read the season briefs
              <span aria-hidden="true" className="text-lg leading-none">
                ↓
              </span>
            </a>
          </div>
        </section>

        <section id="characters" className="section-anchor bg-black text-white">
          <div className="mx-auto max-w-[1480px] px-5 pt-12 lg:px-10 lg:pt-16">
            <h2 className="font-display text-[clamp(2.4rem,4.4vw,4rem)] uppercase leading-[0.92] tracking-[-0.005em]">
              The people on the board
            </h2>
            <p className="mt-4 max-w-[640px] text-base leading-relaxed text-white/65">
              All {characters.length} characters from the atlas, spread evenly across the canvas.
              Drag a face to move it, pan the canvas, and use the controls to zoom.
            </p>
          </div>
          <div className="mx-auto max-w-[1480px] px-0 pb-14 pt-8 sm:px-5 lg:px-10 lg:pb-20 lg:pt-10">
            <CharacterGraph />
          </div>
        </section>

        <section
          id="seasons"
          className="section-anchor border-t border-white/10 bg-pitt-surface text-white"
        >
          <div className="mx-auto max-w-[1480px] px-5 py-16 lg:px-10 lg:py-24">
            <h2 className="font-display text-[clamp(2.4rem,4.4vw,4rem)] uppercase leading-[0.92] tracking-[-0.005em]">
              What happens in each season
            </h2>
            <div className="mt-10 grid gap-12 md:grid-cols-2 lg:gap-16">
              {seasonBriefs.map((brief) => (
                <article key={brief.season}>
                  <h3 className="font-display text-4xl uppercase leading-none text-pitt-yellow">
                    {brief.season}
                  </h3>
                  <p className="mt-3 text-sm text-white/60">{brief.hours}</p>
                  <p className="mt-4 max-w-[560px] text-base leading-relaxed text-white/70">
                    {brief.intro}
                  </p>
                  <ul className="mt-6 space-y-4">
                    {brief.events.map((event) => (
                      <li key={event.title} className="text-[15px] leading-relaxed text-white/70">
                        <strong className="font-semibold text-white">{event.title}.</strong>{' '}
                        {event.detail}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-black text-white">
        <div className="mx-auto flex max-w-[1480px] flex-col gap-4 px-5 py-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
          <div className="flex items-center gap-3">
            <PittLogo className="h-8 w-auto text-pitt-yellow" />
            <span className="text-sm font-semibold uppercase tracking-[0.14em] text-white/65">
              The Shift Atlas
            </span>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-white/55">
            An unofficial editorial guide to Seasons 1 and 2 of The Pitt. The Pitt and its characters
            are the property of their respective rights holders.
          </p>
          <a
            href="#top"
            className="shrink-0 text-sm font-medium text-white/70 transition-colors hover:text-pitt-yellow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pitt-yellow"
          >
            Back to top ↑
          </a>
        </div>
      </footer>
    </div>
  )
}
