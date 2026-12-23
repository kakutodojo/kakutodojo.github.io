import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const engineDirectory = path.join(repositoryRoot, 'src/engine')
const ENGINE_PUBLIC_API_FILENAME = 'index.ts'
const ENGINE_CORE_EXCLUDED_DIRECTORIES = new Set(['systems', 'observers', 'integrations', 'implementations', 'loading', 'games', 'test-utils'])
const TYPESCRIPT_FILE_PATTERN = /\.tsx?$/
const TEST_OR_BENCHMARK_PATTERN = /\.(?:test|bench)\./

async function sourceFiles(directory) {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return ENGINE_CORE_EXCLUDED_DIRECTORIES.has(entry.name) ? [] : sourceFiles(entryPath)
    return entry.isFile() && TYPESCRIPT_FILE_PATTERN.test(entry.name) && !TEST_OR_BENCHMARK_PATTERN.test(entry.name) ? [entryPath] : []
  }))
  return nested.flat()
}

async function sourceFilesIn(...directories) {
  return (await Promise.all(directories.map((directory) => sourceFiles(path.join(engineDirectory, directory))))).flat()
}

async function findViolations(files, forbiddenTerms, describe) {
  const violations = []
  for (const file of files) {
    const match = (await readFile(file, 'utf8')).match(forbiddenTerms)
    if (match) violations.push(`${path.relative(repositoryRoot, file)} ${describe(match)}`)
  }
  return violations
}

test('engine core does not expose quality-analyzer concepts', async () => {
  const files = (await sourceFiles(engineDirectory)).filter((file) => path.basename(file) !== ENGINE_PUBLIC_API_FILENAME)
  const forbiddenAnalyzerTerms = /\b(?:InputQualityReport|analyzeInputAttempt|ExerciseQualitySummary)\b|observers\/input-quality/
  assert.deepEqual(await findViolations(files, forbiddenAnalyzerTerms, () => 'contains an input-quality analyzer concept'), [])
})

test('engine core does not mention 2D or controller-specific concepts', async () => {
  const forbiddenTerms = /\b(?:STICK_CONTROL|DIRECTION_AXIS|DIRECTION_STEP|SignFacing|horizontal|vertical|toward|away)\b/i
  assert.deepEqual(await findViolations(await sourceFiles(engineDirectory), forbiddenTerms, (match) => `mentions ${match[0]}`), [])
})

test('character-free game modes do not reference fighters', async () => {
  const files = await sourceFilesIn('systems/game-modes', 'implementations/game-modes')
  assert.notEqual(files.length, 0)
  const forbiddenTerms = /\b(?:FighterState|FighterCatalog|moveId|fighterId)\b/
  assert.deepEqual(await findViolations(files, forbiddenTerms, (match) => `mentions ${match[0]}`), [])
})
