import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, ChevronDown, ChevronRight, X } from 'lucide-react'
import type { Story } from '@/ai/analyze-timeline'
import { characters, characterBySlug } from '@/components/character-graph/characters'
import { layoutTimeline, type Shift } from './layout'
import './timeline.css'

const pad = (value: number) => String(value).padStart(2, '0')
const colors = ['#fcda00', '#54d5bb', '#88aeff', '#fa967c', '#c9a0ff', '#a9ce70', '#73c9ef']

function Cast({ story, names = false }: { story: Story; names?: boolean }) {
  return story.cast.map((slug) => {
    const person = characterBySlug.get(slug)
    if (!person) return null
    return (
      <span key={slug} title={person.name}>
        <img src={person.avatar} alt={names ? '' : person.name} width="32" height="32" />
        {names && person.name}
      </span>
    )
  })
}

type Props = { stories: Story[]; shifts: Shift[] }

export function EventTimeline({ stories, shifts }: Props) {
  const [filter, setFilter] = useState('')
  const [activeEpisode, setActiveEpisode] = useState(1)
  const [selected, setSelected] = useState<Story | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const { rows, branches, widths, lanes } = useMemo(() => {
    const visible = filter ? stories.filter((story) => story.cast.includes(filter)) : stories
    return layoutTimeline(visible, shifts)
  }, [stories, shifts, filter])
  const rowStyle = (row: number) => ({ gridRow: row, '--width': widths[row] }) as CSSProperties

  useEffect(() => {
    const timeline = root.current!
    const dividers = timeline.querySelectorAll<HTMLElement>('.episode-line')
    const toolbar = timeline.querySelector('.timeline-nav')!
    const nodes = Array.from(timeline.querySelectorAll<HTMLElement>('.story-node')).sort(
      (a, b) => Number(a.style.gridRow) - Number(b.style.gridRow),
    )
    let current: HTMLElement | undefined
    function update() {
      const top = toolbar.getBoundingClientRect().bottom + 8
      let episode = 1
      for (const divider of dividers) {
        if (divider.getBoundingClientRect().top > top) break
        episode = Number(divider.dataset.episode)
      }
      setActiveEpisode(episode)

      // Compact screens have room for one sticky cast. Find the first node
      // below the toolbar without measuring the entire season on scroll.
      let lo = 0
      let hi = nodes.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (nodes[mid].getBoundingClientRect().bottom < top) lo = mid + 1
        else hi = mid
      }
      const next = nodes[lo]
      if (current !== next) {
        current?.removeAttribute('data-current')
        next?.setAttribute('data-current', '')
        current = next
      }
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      current?.removeAttribute('data-current')
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [branches])

  function open(story: Story) {
    setSelected(story)
    dialog.current?.showModal()
    dialog.current?.scrollTo(0, 0)
  }

  return (
    <div ref={root} className="timeline">
      <nav className="timeline-nav" aria-label="Event timeline">
        <span className="nav-episode">Episode</span>
        <div className="episode-links">
          {shifts.map(({ episode }) => (
            <a
              key={episode}
              href={`#episode-${episode}`}
              aria-label={`Episode ${episode}`}
              aria-current={episode === activeEpisode ? 'location' : undefined}
            >
              {pad(episode)}
            </a>
          ))}
        </div>
        <label className="cast-filter">
          {filter && (
            <img alt="" src={characterBySlug.get(filter)?.avatar} width="24" height="24" />
          )}
          <select
            value={filter}
            aria-label="Filter events by character"
            onChange={(event) => {
              setFilter(event.target.value)
              requestAnimationFrame(() =>
                document
                  .getElementById(`episode-${activeEpisode}`)
                  ?.scrollIntoView({ behavior: 'instant' }),
              )
            }}
          >
            <option value="">All characters</option>
            {characters
              .filter((person) => stories.some((story) => story.cast.includes(person.slug)))
              .map((person) => (
                <option key={person.slug} value={person.slug}>
                  {person.slug === 'michael-robinavitch'
                    ? 'Robby · Michael Robinavitch'
                    : person.name}
                </option>
              ))}
          </select>
          <ChevronDown size={15} aria-hidden />
        </label>
      </nav>
      <div className="branch-grid" style={{ '--lanes': lanes } as CSSProperties}>
        {rows.map(({ shift, row, count }) => (
          <h3
            className="episode-line"
            style={rowStyle(row)}
            key={shift.episode}
            id={`episode-${shift.episode}`}
            data-episode={shift.episode}
          >
            <span className="episode-rule" />
            <span className="episode-label">EP {pad(shift.episode)}</span>
            <span className="episode-time">{shift.time}</span>
            <span className="episode-count">
              {count} {count === 1 ? 'event' : 'events'}
            </span>
            <a href={shift.url} aria-label={`Episode ${shift.episode} transcript`}>
              <span>Transcript</span> <ArrowUpRight size={16} />
            </a>
          </h3>
        ))}
        {branches.map(({ story, lane, positions }) => (
          <div
            className="story"
            key={story.id}
            style={
              {
                '--lane': lane,
                '--color': colors[lane % colors.length],
                '--people': story.cast.length,
              } as CSSProperties
            }
          >
            <div
              className="rail"
              style={{ gridRow: `${positions[0]} / ${positions[positions.length - 1] + 1}` }}
            >
              <i className="fork" />
              <i className="merge" />
              {story.cast.length > 0 && (
                <button
                  className="portraits"
                  aria-label={`View participants · ${story.title}`}
                  onClick={() => open(story)}
                >
                  <Cast story={story} />
                </button>
              )}
            </div>
            {story.nodes.map(({ episode, text }, index) => (
              <button
                key={episode}
                type="button"
                className="story-node"
                id={`story-${story.id}-${episode}`}
                style={rowStyle(positions[index])}
                onClick={() => open(story)}
              >
                <span className="connector" aria-hidden="true">
                  <i className="commit" />
                  <span className="compact-cast">
                    <Cast story={story} />
                  </span>
                </span>
                <span className="node-content">
                  <span className="node-label">
                    <span>#{String(story.id).padStart(3, '0')}</span>
                    {story.nodes.length > 1 && (
                      <span>
                        {pad(index + 1)} / {pad(story.nodes.length)}
                      </span>
                    )}
                  </span>
                  <strong>{story.title}</strong>
                  {text && <span className="node-text">{text}</span>}
                </span>
                <ChevronRight size={17} aria-hidden />
              </button>
            ))}
          </div>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="story-dialog"
        aria-labelledby="story-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        {selected && (
          <article>
            <header>
              <span>Event #{String(selected.id).padStart(3, '0')}</span>
              <button autoFocus aria-label="Close" onClick={() => dialog.current?.close()}>
                <X size={20} />
              </button>
            </header>
            <h3 id="story-title">{selected.title}</h3>
            <div className="cast-names">
              <Cast story={selected} names />
            </div>

            <ol>
              {selected.nodes.map(({ episode, text }) => (
                <li key={episode}>
                  <a
                    href={`#story-${selected.id}-${episode}`}
                    onClick={() => dialog.current?.close()}
                  >
                    <span>EP {pad(episode)}</span>
                    <span>{text}</span>
                    <ChevronRight size={16} />
                  </a>
                </li>
              ))}
            </ol>
          </article>
        )}
      </dialog>
    </div>
  )
}
