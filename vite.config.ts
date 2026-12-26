import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

const repository = process.env.GITHUB_REPOSITORY?.split('/')[1]
const isUserSite = repository?.endsWith('.github.io')
const gameDataVersion = process.env.GITHUB_SHA ?? process.env.GAME_DATA_VERSION ?? 'local'

function generateData() {
  execFileSync(process.execPath, ['scripts/generate-data.mjs'], { stdio: 'inherit' })
}

function gameDataPlugin(): Plugin {
  return {
    name: 'game-data',
    buildStart: generateData,
    configureServer(server) {
      server.watcher.add('data/**/*.yaml')

      const refreshData = (file: string) => {
        if (!file.endsWith('.yaml')) return

        generateData()
        server.ws.send({ type: 'full-reload' })
      }

      server.watcher.on('add', refreshData)
      server.watcher.on('change', refreshData)
      server.watcher.on('unlink', refreshData)
    },
  }
}

export default defineConfig({
  base: repository && !isUserSite ? `/${repository}/` : '/',
  define: {
    __GAME_DATA_VERSION__: JSON.stringify(gameDataVersion),
  },
  plugins: [gameDataPlugin(), tanstackRouter({ autoCodeSplitting: true }), react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
