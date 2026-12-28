/**
 * 使用 OpenCode v2 SDK 在进程内部署 agent：
 * 1. 并行读取 src/content/shifts/s1、src/content/shifts/s2 中每一集的台本，提取单集事件分析；
 * 2. 全部分析完成后，为每一季启动一个总结 agent，合并去重为完整事件表；
 * 3. 将结果写入 src/content/events/<season>.md（带 frontmatter 的 Content Collection 条目）。
 *
 * 运行：bun run ai:events
 * 可选参数：bun src/ai/analyze-events.ts [s1] [s2]
 * 可选环境变量：CONCURRENCY（同时分析了多少集，默认 6）
 */
import { readdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import path from "node:path"

import { OpenCode } from "@opencode/sdk"
import { Plugin } from "@opencode/plugin"

const ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../..")
const SHIFTS_DIR = path.join(ROOT, "src/content/shifts")
const EVENTS_DIR = path.join(ROOT, "src/content/events")
const SEASONS = ["s1", "s2"] as const

const MODEL = {
  providerID: "cliproxyapi",
  id: "deepseek-v4.1-flash",
} as const

const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 6))
const SESSION_TIMEOUT_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 3

const EPISODE_FILE_RE = /^(\d+)\.md$/

type Season = (typeof SEASONS)[number]

interface Episode {
  season: Season
  /** 1-based 集数，来自文件名前缀 */
  number: number
  /** 文件名，如 "01.md" */
  file: string
  /** 集时间标题，如 "7:00 AM" */
  title: string
}

interface AnalysisResult {
  episode: Episode
  analysis: string
  elapsedMs: number
}

const ANALYZER_SYSTEM_PROMPT = `你是医疗剧《The Pitt》的台本事件分析助手。你的任务是逐集精读台本，提取本集发生的所有值得记录的事件，供后续跨集合并成事件表。

要求：
1. 只依据给定台本内容，不臆造或补充台本没有的信息。
2. 事件粒度要完整，包括但不限于：主要医疗病例的收治、诊断、治疗、转折与结局；医护人员的个人与职场冲突；关键决定与突发危机；重要对话揭示的信息；集末悬念与转折等。普通寒暄、重复对话不要单独列为事件。
3. 同一事件在本集内的多个场景或片段必须合并为一条，写清起因、经过、结果或当前状态。
4. 用中文输出，角色人名保留台本中的英文原名。
5. 输出 Markdown 无序列表，每条严格使用如下格式：
- **事件标题**：事件内容简介（2-4 句，写清关键人物、关键动作与结果）
  - 涉及人物：人物 A、人物 B
6. 只输出事件列表，不要开场白、总结、额外说明或代码块。`

const SUMMARIZER_SYSTEM_PROMPT = `你是《The Pitt》事件表总编 agent。你会收到同一季所有单集的事件分析结果。请将它们合并、去重、归纳为一份完整的事件表。

要求：
1. 仅基于提供的单集分析，不新增分析中没有的事件。
2. 合并跨集延续的同一事件、同一病例、同一人物冲突线，避免重复条目；事件标题要简洁明确。
3. 输出 Markdown 表格，表格列固定为：序号 | 事件 | 事件内容简介 | 出现集数。
4. “事件内容简介”用中文 1-3 句概括事件全过程，可综合多集信息；角色人名保留英文原名。
5. “出现集数”必须列出该事件出现的所有集数，格式如“第1、3、5集”，且只能引用单集分析中出现过的集数。
6. 事件按首次出现集数排序，同一集内按事件线或重要程度排序。
7. 输出一份完整 Markdown 文档：一级标题、简短说明、完整表格。不要用代码块包裹，不要输出表格之外的额外解释。`

const plugin = Plugin.define({
  id: "pitt-event-analysis",
  async setup(ctx) {
    await ctx.agent.transform((agents) => {
      agents.update("event-analyzer", (agent) => {
        agent.name = "Event Analyzer" as typeof agent.name
        agent.description = "逐集读取台本并提取事件列表的只读分析 agent"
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
        agent.description = "将一季的单集事件分析合并为完整事件表的总结 agent"
        agent.mode = "primary"
        agent.system = SUMMARIZER_SYSTEM_PROMPT
        agent.permissions.push({ action: "*", resource: "*", effect: "deny" })
      })
    })
  },
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

function extractFinalText(messages: ReadonlyArray<{ type: string; content?: unknown }>): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message.type !== "assistant" || !Array.isArray(message.content)) continue
    const text = message.content
      .filter((part): part is { type: "text"; text: string } => {
        return (
          typeof part === "object" &&
          part !== null &&
          (part as { type?: unknown }).type === "text" &&
          typeof (part as { text?: unknown }).text === "string"
        )
      })
      .map((part) => part.text)
      .join("\n")
      .trim()
    if (text) return text
  }
  return ""
}

function stripCodeFence(markdown: string): string {
  const trimmed = markdown.trim()
  const match = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i)
  return (match ? match[1] : trimmed).trim()
}

async function runAgent(
  opencode: Awaited<ReturnType<typeof OpenCode.create>>,
  options: {
    agent: string
    directory: string
    title: string
    prompt: string
  },
): Promise<string> {
  let lastError: unknown

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const session = await opencode.sessions.create({
      title: options.title,
      agent: options.agent,
      model: MODEL,
      location: { directory: options.directory },
    })

    try {
      await opencode.sessions.prompt({ sessionID: session.id, text: options.prompt })

      let timedOut = false
      try {
        await opencode.experimental.session.wait(
          { sessionID: session.id },
          { signal: AbortSignal.timeout(SESSION_TIMEOUT_MS) },
        )
      } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") timedOut = true
        else throw error
      }

      if (timedOut) {
        throw new Error(`会话等待超时（${SESSION_TIMEOUT_MS}ms）`)
      }

      const response = await opencode.message.list({ sessionID: session.id, order: "asc" })
      const idle = [...response.data].reverse().find((message) => message.type === "idle")
      if (idle && idle.type === "idle" && idle.outcome !== "succeeded") {
        throw new Error(`agent 执行未成功：${idle.outcome}${idle.error ? `（${JSON.stringify(idle.error)}）` : ""}`)
      }

      const text = extractFinalText(response.data)
      if (!text) throw new Error("agent 未返回任何文本内容")
      return text
    } catch (error) {
      lastError = error
      try {
        await opencode.sessions.interrupt({ sessionID: session.id })
      } catch {
        // 会话可能已结束，忽略中断错误
      }
      if (attempt < MAX_ATTEMPTS) {
        const delay = 2000 * attempt
        console.warn(
          `[${options.title}] 第 ${attempt} 次尝试失败：${error instanceof Error ? error.message : String(error)}，${delay}ms 后重试`,
        )
        await sleep(delay)
      }
    } finally {
      try {
        await opencode.sessions.remove({ sessionID: session.id })
      } catch {
        // 清理会话失败不影响主流程
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

async function analyzeEpisode(
  opencode: Awaited<ReturnType<typeof OpenCode.create>>,
  episode: Episode,
  totalEpisodes: number,
): Promise<AnalysisResult> {
  const started = Date.now()
  const directory = path.join(SHIFTS_DIR, episode.season)
  const label = `${episode.season} 第${episode.number}集《${episode.title}》`
  console.log(`[${label}] 开始分析 (${episode.file})`)

  const prompt = `请使用 read 工具读取当前目录下的台本文件 \`${episode.file}\`（${label}，共 ${totalEpisodes} 集），完整阅读后按系统要求提取本集事件列表。`

  const analysis = await runAgent(opencode, {
    agent: "event-analyzer",
    directory,
    title: `事件分析 ${label}`,
    prompt,
  })

  const elapsedMs = Date.now() - started
  console.log(`[${label}] 分析完成，用时 ${(elapsedMs / 1000).toFixed(1)}s`)
  return { episode, analysis, elapsedMs }
}

async function summarizeSeason(
  opencode: Awaited<ReturnType<typeof OpenCode.create>>,
  season: Season,
  results: AnalysisResult[],
): Promise<void> {
  const directory = path.join(SHIFTS_DIR, season)
  const ordered = [...results].sort((a, b) => a.episode.number - b.episode.number)
  const seasonLabel = season === "s1" ? "第一季" : "第二季"

  console.log(`[${season}] 启动总结 agent，合并 ${ordered.length} 集事件分析…`)

  const analysesText = ordered
    .map(({ episode, analysis }) => {
      const padded = String(episode.number).padStart(2, "0")
      return `## 第${episode.number}集（${padded} - ${episode.title}）\n\n${analysis.trim()}`
    })
    .join("\n\n---\n\n")

  const prompt = `以下是《The Pitt》${seasonLabel}（${season}）共 ${ordered.length} 集的分集事件分析，请合并去重并输出完整事件表。

${analysesText}`

  const markdown = stripCodeFence(
    await runAgent(opencode, {
      agent: "event-summarizer",
      directory,
      title: `事件总结合并 ${seasonLabel}`,
      prompt,
    }),
  )

  const outputPath = path.join(EVENTS_DIR, `${season}.md`)
  const existing = await readFile(outputPath, "utf8").catch(() => "")
  const titleMatch = markdown.match(/^#\s+(.+)$/m)
  const title =
    titleMatch?.[1]?.trim() ??
    readFrontmatterField(existing, "title") ??
    `The Pitt ${seasonLabel}事件表`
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
  console.log(`[${season}] 事件表已写入 ${path.relative(ROOT, outputPath)}`)

  // 保留原始台本读取校验：确保输出包含 Markdown 表格
  const written = await readFile(outputPath, "utf8")
  if (!written.includes("|")) {
    console.warn(`[${season}] 警告：事件表内容中未检测到 Markdown 表格，请人工检查内容`)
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
    throw new Error("未找到任何台本文件")
  }

  console.log(
    `发现 ${allEpisodes.length} 集台本（${seasons
      .map((season) => `${season}: ${episodesBySeason.get(season)?.length ?? 0} 集`)
      .join("，")}），并发数 ${CONCURRENCY}，模型 ${MODEL.providerID}/${MODEL.id}`,
  )

  const opencode = await OpenCode.create({ plugins: [plugin] })
  try {
    const started = Date.now()
    const analyses = await mapLimit(allEpisodes, CONCURRENCY, (episode) =>
      analyzeEpisode(opencode, episode, episodesBySeason.get(episode.season)?.length ?? 0),
    )
    console.log(
      `全部 ${analyses.length} 集分析完成，总用时 ${((Date.now() - started) / 1000).toFixed(1)}s；开始生成各季事件表…`,
    )

    await mapLimit(seasons, seasons.length, async (season) => {
      const seasonResults = analyses.filter((result) => result.episode.season === season)
      await summarizeSeason(opencode, season, seasonResults)
    })

    console.log(`全部完成，总用时 ${((Date.now() - started) / 1000).toFixed(1)}s`)
  } finally {
    await opencode.close()
  }
}

await main()
