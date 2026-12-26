import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCompiledCatalog } from '@lingui/cli/api'
import { formatter } from '@lingui/format-po'
import { DEFAULT_LOCALE, LOCALES } from '../src/lib/locales.js'

const i18nDirectory = fileURLToPath(new URL('../src/i18n', import.meta.url))
const outputPath = path.join(i18nDirectory, 'messages.generated.d.ts')
const PLURAL_FORMATS = new Set(['plural', 'selectordinal'])
const PLURAL_VALUE_PLACEHOLDER = '#'
const NUMBER_TYPE = 'number'
const TEXT_TYPE = 'string | number'

function getValueTypes(tokens) {
  if (!Array.isArray(tokens)) return []
  return tokens.filter((token) => Array.isArray(token)).flatMap(([name, format, options]) => [
    ...(name === PLURAL_VALUE_PLACEHOLDER ? [] : [[name, PLURAL_FORMATS.has(format) ? NUMBER_TYPE : TEXT_TYPE]]),
    ...Object.values(typeof options === 'object' ? options : {}).flatMap((option) => getValueTypes(option)),
  ])
}

function mergeValueTypes(valueTypes) {
  const types = new Map()
  // A plural in any locale requires a number in every locale.
  for (const [name, type] of valueTypes) if (types.get(name) !== NUMBER_TYPE) types.set(name, type)
  return types
}

async function readValueTypes(locale) {
  const catalogPath = path.join(i18nDirectory, 'locales', `${locale}.po`)
  const catalog = await formatter({ explicitIdAsDefault: true }).parse(await readFile(catalogPath, 'utf8'), { locale, sourceLocale: DEFAULT_LOCALE, filename: catalogPath })
  const texts = Object.fromEntries(Object.entries(catalog).filter(([, message]) => !message.obsolete).map(([id, message]) => [id, message.translation]))
  const { source, errors } = createCompiledCatalog(locale, texts, { namespace: 'json' })
  if (errors.length > 0) throw new Error(errors.map(({ id, error }) => `${locale}: ${id}: ${error.message}`).join('\n'))
  return new Map(Object.entries(JSON.parse(source).messages).map(([id, tokens]) => [id, getValueTypes(tokens)]))
}

const catalogs = new Map(await Promise.all(LOCALES.map(async (locale) => [locale, await readValueTypes(locale)])))
const messages = [...catalogs.get(DEFAULT_LOCALE).keys()].map((id) => ({
  id,
  valueTypes: mergeValueTypes([...catalogs.values()].flatMap((valueTypes) => valueTypes.get(id) ?? [])),
}))
const plainIds = messages.filter(({ valueTypes }) => valueTypes.size === 0).map(({ id }) => `      | '${id}'`)
const messageValues = messages.filter(({ valueTypes }) => valueTypes.size > 0)
  .map(({ id, valueTypes }) => `  '${id}': { ${[...valueTypes].map(([name, type]) => `${name}: ${type}`).join('; ')} }`)

await writeFile(outputPath, `// Generated from locales/*.po by \`npm run generate:message-types\`.
import '@lingui/core'

interface MessageValues {
${messageValues.join('\n')}
}

declare module '@lingui/core' {
  interface Register {
    // Messages with values require the overload below.
    messageIds:
${plainIds.join('\n')}
  }

  interface I18n {
    _<Id extends keyof MessageValues>(id: Id, values: MessageValues[Id]): string
  }
}
`)
