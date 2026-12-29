import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { lingui } from '@lingui/vite-plugin'
import react from '@vitejs/plugin-react'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { LIGHT_MEDIA_QUERY, RESOLVED_THEME, THEME_ATTRIBUTE, THEME_META_COLORS, THEME_META_SELECTOR, THEME_STORAGE_KEY } from './src/theme/theme.ts'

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

        try {
          generateData()
        } catch {
          // Partial translation edits can fail validation.
          server.config.logger.error('The game data was not updated. Fix the error above and save again.', { timestamp: true })
          return
        }
        server.ws.send({ type: 'full-reload' })
      }

      server.watcher.on('add', refreshData)
      server.watcher.on('change', refreshData)
      server.watcher.on('unlink', refreshData)
    },
  }
}

function themeScriptPlugin(): Plugin {
  const theme = JSON.stringify({
    storageKey: THEME_STORAGE_KEY,
    lightQuery: LIGHT_MEDIA_QUERY,
    colors: THEME_META_COLORS,
    attribute: THEME_ATTRIBUTE,
    metaSelector: THEME_META_SELECTOR,
    resolvedThemes: RESOLVED_THEME,
  })
  return {
    name: 'theme-script',
    transformIndexHtml: (html) => html
      .replace('__THEME__', () => theme)
      .replace('__DEFAULT_THEME_COLOR__', THEME_META_COLORS[RESOLVED_THEME.DARK]),
  }
}

export default defineConfig({
  base: repository && !isUserSite ? `/${repository}/` : '/',
  define: {
    __GAME_DATA_VERSION__: JSON.stringify(gameDataVersion),
  },
  plugins: [gameDataPlugin(), themeScriptPlugin(), tanstackRouter({ autoCodeSplitting: true }), react(), lingui({ macroTransform: true, failOnCompileError: true })],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@tests': fileURLToPath(new URL('./tests', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      include: ['src/**/*.{ts,tsx,js}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts', 'src/routeTree.gen.ts'],
    },
  },
})
