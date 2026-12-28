import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { satteri } from '@astrojs/markdown-satteri'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import { atlas, transcriptAnchors } from './src/ai/astro.mjs'

// https://astro.build/config
export default defineConfig({
  base: '/pitt/',
  integrations: [atlas, react()],
  markdown: { processor: satteri({ hastPlugins: [transcriptAnchors] }) },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), './src'),
      },
    },
  },
})
