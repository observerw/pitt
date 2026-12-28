import type { OpenCode } from "@opencode/sdk"

export const MODEL = {
  providerID: "cliproxyapi",
  id: "deepseek-v4.1-flash",
} as const

const SESSION_TIMEOUT_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 3

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

export async function runAgent(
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
