import { strict as assert } from 'node:assert'
import { afterAll, test } from 'bun:test'
import { analyzeTimeline } from '../../ai/analyze-timeline'
import { buildDatabase } from '../../ai/db'
import { layoutTimeline } from './layout'

const db = buildDatabase()
afterAll(() => db.close())
const portraits = new Set(db.query<{ slug: string }, []>('SELECT slug FROM characters').all().map(c => c.slug))

for (const season of [1, 2]) {
  const shifts = Array.from({ length: 15 }, (_, i) => ({ episode: i + 1, time: '', url: '' }))
  const stories = analyzeTimeline(db, season)

  test(`s${season} covers every appearance with English text and known portraits`, () => {
    const expected = season === 1 ? [93, 226] : [156, 309]
    assert.deepEqual([stories.length, stories.flatMap(story => story.nodes).length], expected)
    assert.equal(new Set(stories.map(story => story.id)).size, stories.length)
    for (const story of stories) {
      assert.equal(new Set(story.cast).size, story.cast.length)
      for (const slug of story.cast) assert.ok(portraits.has(slug), slug)
      for (const { text } of story.nodes) {
        assert.ok(text.trim())
        assert.doesNotMatch(story.title + text, /\p{Script=Han}/u)
      }
    }
  })

  test(`s${season} keeps rails separate across gaps and character filters`, () => {
    for (const slug of ['', ...portraits]) {
      const visible = stories.filter(story => !slug || story.cast.includes(slug))
      const { rows, branches, widths } = layoutTimeline(visible, shifts)
      assert.equal(rows.length, shifts.length)
      const taken = new Set<string>()
      for (const { lane, story, positions } of branches) {
        assert.equal(positions.length, story.nodes.length)
        positions.forEach((position, i) => {
          const divider = rows[story.nodes[i].episode - 1]
          assert.ok(position > divider.row && position <= divider.row + divider.count)
        })
        for (let row = positions[0]; row <= positions[positions.length - 1]; row++) {
          assert.ok(lane >= 0 && lane < widths[row])
          const key = `${lane}/${row}`
          assert.ok(!taken.has(key), key)
          taken.add(key)
        }
      }
    }
  })
}
