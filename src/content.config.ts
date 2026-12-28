import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

const stripExtension = (entry: string) => entry.replace(/\.md$/, '')

const shifts = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/shifts',
    generateId: ({ entry }) => stripExtension(entry),
  }),
  schema: z.object({
    season: z.number().int().min(1).max(2),
    episode: z.number().int().min(1).max(15),
    time: z.string(),
    title: z.string(),
  }),
})

const events = defineCollection({
  loader: glob({
    pattern: '*.md',
    base: './src/content/events',
    generateId: ({ entry }) => stripExtension(entry),
  }),
  schema: z.object({
    season: z.number().int().min(1).max(2),
    title: z.string(),
  }),
})

const relationships = defineCollection({
  loader: glob({
    pattern: '*.md',
    base: './src/content/relationships',
    generateId: ({ entry }) => stripExtension(entry),
  }),
  schema: z.object({
    season: z.number().int().min(1).max(2),
    title: z.string(),
  }),
})

export const collections = { shifts, events, relationships }
