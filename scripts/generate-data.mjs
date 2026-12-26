import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { getDefaultEddienputConfig, stringifyEddienputConfig } from '../src/lib/eddieinput-config-generation.js'
import { validateCharacterData, validateGameData, validateGameTranslation, validateMoveTranslation } from '../src/lib/game-data-validation.js'
import { addCharacterTexts, addGameTexts } from '../src/lib/game-translation.js'
import { DEFAULT_LOCALE } from '../src/lib/locales.js'
import { validateEddienputConfig } from './validate-eddienput-config.mjs'

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceDirectory = path.join(rootDirectory, 'data')
const outputDirectory = path.join(rootDirectory, 'public', 'data')
const dataVersion = process.env.GITHUB_SHA ?? process.env.GAME_DATA_VERSION ?? 'local'
const versionedOutputDirectory = path.join(outputDirectory, dataVersion)
const configDirectory = path.join(rootDirectory, 'public', 'configs')
const GAMES_DIRECTORY = 'games'
const CHARACTERS_DIRECTORY = 'characters'
const TRANSLATIONS_DIRECTORY = 'translations'
const YAML_EXTENSION = '.yaml'
const JSON_EXTENSION = '.json'
const GAME_SOURCE_FILE = `game${YAML_EXTENSION}`
const GAME_OUTPUT_FILE = `game${JSON_EXTENSION}`
const GAME_INDEX_FILE = `index${JSON_EXTENSION}`
const JSON_INDENT_SPACES = 2

function createConfigFiles(game, sourcePath) {
  return Object.entries(game.configs ?? {}).map(([configName, config]) => {
    const scheme = game.inputSchemes?.find((inputScheme) => inputScheme.id === configName)
    if (!scheme) throw new Error(`Invalid game data in ${sourcePath}: configs.${configName} must reference an input scheme.`)
    const generatedConfig = getDefaultEddienputConfig(config, scheme)
    validateEddienputConfig(generatedConfig, `${sourcePath} (configs.${configName})`)
    return { filePath: path.join(configDirectory, `dojo-${game.id}-${configName}${JSON_EXTENSION}`), content: stringifyEddienputConfig(generatedConfig) }
  })
}

async function readYaml(filePath) {
  return parse(await readFile(filePath, 'utf8'))
}

async function readYamlDirectory(directory) {
  if (!existsSync(directory)) return {}
  const fileNames = (await readdir(directory)).filter((fileName) => fileName.endsWith(YAML_EXTENSION)).sort()
  return Object.fromEntries(await Promise.all(fileNames.map(async (fileName) => [
    path.basename(fileName, YAML_EXTENSION),
    await readYaml(path.join(directory, fileName)),
  ])))
}

async function readTexts(gameDirectory) {
  const directory = path.join(gameDirectory, TRANSLATIONS_DIRECTORY)
  const locales = existsSync(directory) ? await getSubdirectories(directory) : []
  return Promise.all(locales.map(async (locale) => {
    const gamePath = path.join(directory, locale, GAME_SOURCE_FILE)
    const charactersPath = path.join(directory, locale, CHARACTERS_DIRECTORY)
    return { locale, gamePath, charactersPath, game: existsSync(gamePath) ? await readYaml(gamePath) : {}, characters: await readYamlDirectory(charactersPath) }
  }))
}

async function getSubdirectories(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
}

function getSourceName(sourcePath) {
  return `${sourcePath} with ${TRANSLATIONS_DIRECTORY}/${DEFAULT_LOCALE}`
}

function createJsonFile(relativePath, data) {
  return { filePath: path.join(versionedOutputDirectory, GAMES_DIRECTORY, relativePath), content: `${JSON.stringify(data, null, JSON_INDENT_SPACES)}\n` }
}

async function writeOutputFile({ filePath, content }) {
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, content)
}

function convertCharacter(gameId, characterId, source, sourcePath, texts) {
  const moveTexts = texts.filter(({ characters }) => Object.hasOwn(characters, characterId))
  const character = addCharacterTexts(source, groupByLocale(texts, ({ game }) => game), groupByLocale(moveTexts, ({ characters }) => characters[characterId]))
  validateCharacterData({ ...character, translations: undefined }, getSourceName(sourcePath))
  for (const { locale, charactersPath, characters } of moveTexts) {
    validateMoveTranslation(characters[characterId], character, locale, path.join(charactersPath, `${characterId}${YAML_EXTENSION}`))
  }
  return createJsonFile(path.join(gameId, CHARACTERS_DIRECTORY, `${characterId}${JSON_EXTENSION}`), character)
}

function groupByLocale(texts, getText) {
  return Object.fromEntries(texts.map((text) => [text.locale, getText(text)]))
}

async function convertGame(gameId) {
  const directory = path.join(sourceDirectory, GAMES_DIRECTORY, gameId)
  const sourcePath = path.join(directory, GAME_SOURCE_FILE)
  const texts = await readTexts(directory)
  const game = addGameTexts(await readYaml(sourcePath), groupByLocale(texts, (text) => text.game))
  validateGameData({ ...game, translations: undefined }, getSourceName(sourcePath))
  for (const { locale, gamePath, game: translation } of texts) validateGameTranslation(translation, game, locale, gamePath)

  const characters = await readYamlDirectory(path.join(directory, CHARACTERS_DIRECTORY))
  for (const { charactersPath, characters: translated } of texts) {
    const unknownId = Object.keys(translated).find((characterId) => !Object.hasOwn(characters, characterId))
    if (unknownId !== undefined) throw new Error(`Invalid game data in ${charactersPath}: ${unknownId}${YAML_EXTENSION} must have the ID of a character.`)
  }
  const characterFiles = Object.entries(characters).map(([characterId, character]) => (
    convertCharacter(gameId, characterId, character, path.join(directory, CHARACTERS_DIRECTORY, `${characterId}${YAML_EXTENSION}`), texts)
  ))
  return { game, files: [...characterFiles, createJsonFile(path.join(gameId, GAME_OUTPUT_FILE), game), ...createConfigFiles(game, sourcePath)] }
}

const converted = await Promise.all((await getSubdirectories(path.join(sourceDirectory, GAMES_DIRECTORY))).map(convertGame))
const games = converted.map(({ game }) => game).sort((first, second) => (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER))
const outputFiles = [...converted.flatMap(({ files }) => files), createJsonFile(GAME_INDEX_FILE, games)]

// Keep the old output until validation succeeds.
await rm(outputDirectory, { recursive: true, force: true })
await rm(configDirectory, { recursive: true, force: true })
await Promise.all(outputFiles.map(writeOutputFile))
