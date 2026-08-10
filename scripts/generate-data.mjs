import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { validateCharacterData, validateGameData } from '../src/lib/game-data-validation.js'
import { validateEddienputConfig } from './validate-eddienput-config.mjs'

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceDirectory = path.join(rootDirectory, 'data')
const outputDirectory = path.join(rootDirectory, 'public', 'data')
const dataVersion = process.env.GITHUB_SHA ?? process.env.GAME_DATA_VERSION ?? 'local'
const versionedOutputDirectory = path.join(outputDirectory, dataVersion)
const configDirectory = path.join(rootDirectory, 'public', 'configs')
const games = []

function getDefaultEddienputConfig(config, scheme) {
  const defaultSymbols = Object.fromEntries(Object.entries(scheme.defaultBindings.default).map(([buttonId, action]) => [action, buttonId]))
  return { ...config, Symbols: { ...defaultSymbols, ...config.Symbols } }
}

async function writeGameConfigs(game, sourcePath) {
  await Promise.all(Object.entries(game.configs ?? {}).map(async ([configName, config]) => {
    const scheme = game.inputSchemes?.find((inputScheme) => inputScheme.id === configName)
    if (!scheme) throw new Error(`Invalid game data in ${sourcePath}: configs.${configName} must reference an input scheme.`)
    const generatedConfig = getDefaultEddienputConfig(config, scheme)
    validateEddienputConfig(generatedConfig, `${sourcePath} (configs.${configName})`)
    const configPath = path.join(configDirectory, `dojo-${game.id}-${configName}.json`)
    await writeFile(configPath, `${JSON.stringify(generatedConfig, null, 2)}\n`)
  }))
}

async function convertDirectory(directory, relativeDirectory = '') {
  const entries = await readdir(directory, { withFileTypes: true })

  await Promise.all(entries.map(async (entry) => {
    const sourcePath = path.join(directory, entry.name)
    const relativePath = path.join(relativeDirectory, entry.name)

    if (entry.isDirectory()) {
      await convertDirectory(sourcePath, relativePath)
      return
    }

    if (!entry.isFile() || !entry.name.endsWith('.yaml')) return

    const outputPath = path.join(versionedOutputDirectory, relativePath.replace(/\.yaml$/, '.json'))
    await mkdir(path.dirname(outputPath), { recursive: true })
    const contents = await readFile(sourcePath, 'utf8')
    const data = parse(contents)

    if (entry.name === 'game.yaml') validateGameData(data, sourcePath)
    if (relativeDirectory.includes('characters')) validateCharacterData(data, sourcePath)

    await writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`)

    if (entry.name === 'game.yaml') {
      games.push(data)
      await writeGameConfigs(data, sourcePath)
    }
  }))
}

await rm(outputDirectory, { recursive: true, force: true })
await rm(configDirectory, { recursive: true, force: true })
await mkdir(versionedOutputDirectory, { recursive: true })
await mkdir(configDirectory, { recursive: true })
await convertDirectory(sourceDirectory)
await writeFile(
  path.join(versionedOutputDirectory, 'games', 'index.json'),
  `${JSON.stringify(games.sort((first, second) => (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER)), null, 2)}\n`,
)
