/**
 * Uses the OpenCode v2 SDK to run agents in-process:
 * 1. read every episode script in src/content/shifts/s1 and s2 in parallel and extract that episode's events;
 * 2. once all analyses finish, start one summarizer per season to merge them into a full event table;
 * 3. write the result to src/content/events/<season>.md, a Content Collection entry with frontmatter.
 *
 * Run: bun run ai:events
 * Optional arguments: bun src/ai/analyze-events.ts [s1] [s2]
 * Optional environment: CONCURRENCY (how many episodes to analyse at once, default 6)
 */
import { readdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

import { OpenCode } from "@opencode/sdk"
import { Plugin } from "@opencode/plugin"
import { MODEL, runAgent } from "./opencode"

const ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../..")
const SHIFTS_DIR = path.join(ROOT, "src/content/shifts")
const EVENTS_DIR = path.join(ROOT, "src/content/events")
const SEASONS = ["s1", "s2"] as const

const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 6))
const EPISODE_FILE_RE = /^(\d+)\.md$/

type Season = (typeof SEASONS)[number]

interface Episode {
  season: Season
  /** 1-based episode number, taken from the file name */
  number: number
  /** File name, such as "01.md" */
  file: string
  /** Episode time title, such as "7:00 AM" */
  title: string
}

interface AnalysisResult {
  episode: Episode
  analysis: string
  elapsedMs: number
}

const ANALYZER_SYSTEM_PROMPT = `You are the script analyst for the medical drama The Pitt. Read one episode script closely and extract every event worth recording, so that the episodes can later be merged into a single event table.

Rules:
1. Work only from the supplied script. Do not invent or add anything the script does not say.
2. Cover events thoroughly, including but not limited to: the arrival, diagnosis, treatment, turning point and outcome of major medical cases; personal and workplace conflicts among staff; key decisions and sudden crises; information revealed in important conversations; end-of-episode cliffhangers and turns. Do not list ordinary small talk or repeated dialogue as events.
3. Merge the multiple scenes or fragments of one event in this episode into a single entry, stating the cause, course, result or current status.
4. Write in English and keep character names exactly as they are spelled in the script.
5. Output a Markdown bullet list, every entry in exactly this form:
- **Event title**: what happens (2-4 sentences naming the key people, key actions and the result)
  - Participants: Person A, Person B
6. Output only the event list: no preamble, summary, extra notes or code fence.`

const SUMMARIZER_SYSTEM_PROMPT = `You are the editor of the The Pitt event table. You receive the per-episode event analyses for one season. Merge, de-duplicate and condense them into one complete event table.

Rules:
1. Use only the supplied per-episode analyses; never add an event they do not contain.
2. Merge the same event, case or personal conflict that continues across episodes instead of repeating it; titles must be short and clear.
3. Output a Markdown table with exactly these columns: # | Event | What happens | Episodes.
4. "What happens" summarises the whole event in 1-3 English sentences and may combine several episodes; keep character names exactly as spelled in the script.
5. "Episodes" must list every episode the event appears in, formatted like "1, 3, 5", and may only cite episodes that appear in the per-episode analyses.
6. Order events by the first episode they appear in, and within one episode by story line or importance.
7. Output one complete Markdown document: a level-one heading, a short intro and the full table. Do not wrap it in a code fence and do not add commentary outside the table.`

const plugin = Plugin.define({
  id: "pitt-event-analysis",
  async setup(ctx) {
    await ctx.agent.transform((agents) => {
      agents.update("event-analyzer", (agent) => {
        agent.name = "Event Analyzer" as typeof agent.name
        agent.description = "Reads one episode script and extracts its event list; read-only"
        agent.mode = "primary"
        agent.system = ANALYZER_SYSTEM_PROMPT
        agent.permissions.push(
          { action: "*", resource: "*", effect: "deny" },
          { action: "read", resource: "*", effect: "allow" },
          { action: "glob", resource: "*", effect: "allow" },
          { action: "grep", resource: "*", effect: "allow" },
          { action: "external_directory", resource: "*", effect: "deny" },
        )
      })

      agents.update("event-summarizer", (agent) => {
        agent.name = "Event Summarizer" as typeof agent.name
        agent.description = "Merges a season's per-episode analyses into one event table"
        agent.mode = "primary"
        agent.system = SUMMARIZER_SYSTEM_PROMPT
        agent.permissions.push({ action: "*", resource: "*", effect: "deny" })
      })
    })
  },
})

function readFrontmatterField(contents: string, field: string): string | undefined {
  const match = contents.match(new RegExp(`^${field}:\\s*(.+)$`, "m"))
  if (!match) return undefined
  const raw = match[1].trim()
  try {
    return JSON.parse(raw) as string
  } catch {
    return raw.replace(/^["']|["']$/g, "")
  }
}

async function discoverEpisodes(season: Season): Promise<Episode[]> {
  const dir = path.join(SHIFTS_DIR, season)
  const entries = await readdir(dir, { withFileTypes: true })
  const episodes = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .map(async (file) => {
        const match = file.match(EPISODE_FILE_RE)
        if (!match) return undefined
        const contents = await readFile(path.join(dir, file), "utf8")
        const title =
          readFrontmatterField(contents, "time") ??
          readFrontmatterField(contents, "title") ??
          file.replace(/\.md$/, "")
        return {
          season,
          number: Number(match[1]),
          file,
          title,
        } satisfies Episode
      }),
  )
  return episodes
    .filter((episode): episode is Episode => episode !== undefined)
    .sort((a, b) => a.number - b.number)
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = nextIndex++
      if (index >= items.length) return
      results[index] = await worker(items[index], index)
    }
  })

  await Promise.all(runners)
  return results
}

function stripCodeFence(markdown: string): string {
  const trimmed = markdown.trim()
  const match = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i)
  return (match ? match[1] : trimmed).trim()
}

async function analyzeEpisode(
  opencode: Awaited<ReturnType<typeof OpenCode.create>>,
  episode: Episode,
  totalEpisodes: number,
): Promise<AnalysisResult> {
  const started = Date.now()
  const directory = path.join(SHIFTS_DIR, episode.season)
  const label = `${episode.season} episode ${episode.number} "${episode.title}"`
  console.log(`[${label}] analysing (${episode.file})`)

  const prompt = `Use the read tool on \`${episode.file}\` in this directory (${label}, episode ${episode.number} of ${totalEpisodes}). Read it in full, then extract this episode's events as specified.`

  const analysis = await runAgent(opencode, {
    agent: "event-analyzer",
    directory,
    title: `Event analysis ${label}`,
    prompt,
  })

  const elapsedMs = Date.now() - started
  console.log(`[${label}] done in ${(elapsedMs / 1000).toFixed(1)}s`)
  return { episode, analysis, elapsedMs }
}

async function summarizeSeason(
  opencode: Awaited<ReturnType<typeof OpenCode.create>>,
  season: Season,
  results: AnalysisResult[],
): Promise<void> {
  const directory = path.join(SHIFTS_DIR, season)
  const ordered = [...results].sort((a, b) => a.episode.number - b.episode.number)
  const seasonLabel = season === "s1" ? "Season 1" : "Season 2"

  console.log(`[${season}] starting the summarizer over ${ordered.length} episode analyses…`)

  const analysesText = ordered
    .map(({ episode, analysis }) => {
      const padded = String(episode.number).padStart(2, "0")
      return `## Episode ${episode.number} (${padded} - ${episode.title})\n\n${analysis.trim()}`
    })
    .join("\n\n---\n\n")

  const prompt = `These are the per-episode event analyses for ${seasonLabel} of The Pitt (${season}), ${ordered.length} episodes in total. Merge and de-duplicate them into a complete event table.

${analysesText}`

  const markdown = stripCodeFence(
    await runAgent(opencode, {
      agent: "event-summarizer",
      directory,
      title: `Event table ${seasonLabel}`,
      prompt,
    }),
  )

  const outputPath = path.join(EVENTS_DIR, `${season}.md`)
  const existing = await readFile(outputPath, "utf8").catch(() => "")
  const titleMatch = markdown.match(/^#\s+(.+)$/m)
  const title =
    titleMatch?.[1]?.trim() ??
    readFrontmatterField(existing, "title") ??
    `The Pitt · ${seasonLabel} event table`
  const body = titleMatch ? markdown.replace(/^#\s+.+\n?/, "") : markdown
  const output = [
    "---",
    `season: ${season === "s1" ? 1 : 2}`,
    `title: ${JSON.stringify(title)}`,
    "---",
    "",
    body.trim(),
    "",
  ].join("\n")
  await writeFile(outputPath, output, "utf8")
  console.log(`[${season}] wrote the event table to ${path.relative(ROOT, outputPath)}`)

  // Sanity check that the model returned a table.
  const written = await readFile(outputPath, "utf8")
  if (!written.includes("|")) {
    console.warn(`[${season}] warning: no Markdown table found in the event table; check it by hand`)
  }
}

async function main(): Promise<void> {
  const requested = process.argv.slice(2).filter((arg): arg is Season => {
    return (SEASONS as readonly string[]).includes(arg)
  })
  const seasons = requested.length > 0 ? requested : [...SEASONS]

  const episodesBySeason = new Map<Season, Episode[]>()
  for (const season of seasons) {
    episodesBySeason.set(season, await discoverEpisodes(season))
  }

  const allEpisodes = seasons.flatMap((season) => episodesBySeason.get(season) ?? [])
  if (allEpisodes.length === 0) {
    throw new Error("No episode scripts found")
  }

  console.log(
    `Found ${allEpisodes.length} episode scripts (${seasons
      .map((season) => `${season}: ${episodesBySeason.get(season)?.length ?? 0} episodes`)
      .join(", ")}); concurrency ${CONCURRENCY}, model ${MODEL.providerID}/${MODEL.id}`,
  )

  const opencode = await OpenCode.create({ plugins: [plugin] })
  try {
    const started = Date.now()
    const analyses = await mapLimit(allEpisodes, CONCURRENCY, (episode) =>
      analyzeEpisode(opencode, episode, episodesBySeason.get(episode.season)?.length ?? 0),
    )
    console.log(
      `All ${analyses.length} episode analyses finished in ${((Date.now() - started) / 1000).toFixed(1)}s; writing the season event tables…`,
    )

    await mapLimit(seasons, seasons.length, async (season) => {
      const seasonResults = analyses.filter((result) => result.episode.season === season)
      await summarizeSeason(opencode, season, seasonResults)
    })

    console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s`)
  } finally {
    await opencode.close()
  }
}

await main()
