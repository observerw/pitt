import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Build once for both Astro and its React islands. No database driver or generated data files
// are needed by Vite. Each module exports only the requested query result.
export const atlas = {
  name: 'pitt-atlas',
  hooks: {
    'astro:config:setup'({ config, command, updateConfig, addWatchFile }) {
      if (command !== 'build' && command !== 'dev') return
      const cwd = fileURLToPath(config.root)
      const data = JSON.parse(execFileSync('bun', ['src/ai/site-data.ts'], { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))
      if (command === 'dev') {
        for (const file of globSync(['src/content/**/*.md', 'src/ai/**/*.{sql,ts,json}'], { cwd })) {
          addWatchFile(new URL(file, config.root))
        }
      }
      const modules = new Map(Object.entries(data).map(([key, value]) => [
        'virtual:pitt/' + key, 'export default ' + JSON.stringify(value),
      ]))
      updateConfig({
        vite: {
          plugins: [{
            name: 'pitt-static-data',
            resolveId(id) { if (modules.has(id)) return '\0' + id },
            load(id) { if (id.startsWith('\0virtual:pitt/')) return modules.get(id.slice(1)) },
          }],
        },
      })
    },
  },
}

// Astro renders a trimmed Markdown body. Restore the offset so #L links use the
// same one-based source lines as the database and the Markdown report.
export function transcriptAnchors() {
  let offset
  return {
    name: 'transcript-anchors',
    options: { position: true },
    element: {
      filter: ['strong'],
      visit(node, ctx) {
        const start = node.position?.start
        if (!ctx.data.astro.frontmatter.episode || start?.column !== 1) return
        if (offset === undefined) {
          const source = readFileSync(ctx.fileURL, 'utf8')
          const header = source.match(/^---\r?\n[\s\S]*?\n---\s*/)?.[0]
          if (!header) throw new Error('Missing transcript frontmatter in ' + ctx.fileURL)
          offset = header.split('\n').length - 1
        }
        ctx.setProperty(node, 'id', 'L' + (offset + start.line))
      },
    },
  }
}
