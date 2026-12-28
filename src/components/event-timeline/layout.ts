import type { Story } from '@/ai/analyze-timeline'

export type Shift = { episode: number; time: string; url: string }

export function layoutTimeline(stories: Story[], shifts: Shift[]) {
  // One grid row per appearance. A branch keeps its lane through episodes
  // where it has no node, and releases it immediately after its final node.
  const branches = stories.map((story) => ({ story, lane: -1, positions: [] as number[] }))
  const occupied: boolean[] = []
  const widths: number[] = []
  let row = 1
  const rows = shifts.map((shift) => {
    const divider = row++
    widths[divider] = occupied.lastIndexOf(true) + 1
    for (const branch of branches) {
      const { nodes } = branch.story
      const index = branch.positions.length
      if (nodes[index]?.episode !== shift.episode) continue
      if (index === 0) {
        const available = occupied.indexOf(false)
        branch.lane = available === -1 ? occupied.length : available
        occupied[branch.lane] = true
      }
      widths[row] = occupied.lastIndexOf(true) + 1
      branch.positions.push(row++)
      if (index === nodes.length - 1) occupied[branch.lane] = false
    }
    return { shift, row: divider, count: row - divider - 1 }
  })
  return { rows, branches, widths, lanes: occupied.length }
}
