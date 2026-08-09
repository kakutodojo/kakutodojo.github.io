import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import Ajv from 'ajv'

const schemaPath = fileURLToPath(new URL('../schemas/eddienput-config.schema.json', import.meta.url))
const schema = JSON.parse(await readFile(schemaPath, 'utf8'))
const validate = new Ajv({ allErrors: true }).compile(schema)

function formatErrors() {
  return (validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`).join('; ')
}

export function validateEddienputConfig(config, source) {
  if (!validate(config)) throw new Error(`Invalid Eddienput config in ${source}: ${formatErrors()}.`)
}
