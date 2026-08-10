function fail(source, path, message) {
  throw new Error(`Invalid game data in ${source}: ${path} ${message}.`)
}

function getRecord(value, source, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(source, path, 'must be an object')
  return value
}

function requireString(record, key, source, path) {
  if (typeof record[key] !== 'string' || record[key].length === 0) fail(source, `${path}.${key}`, 'must be a non-empty string')
}

function validateStringArray(value, source, path) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) fail(source, path, 'must be an array of strings')
}

function validateDirectionNotation(value, source, path) {
  const notation = getRecord(value, source, path)
  requireString(notation, 'neutral', source, path)
  if (!Array.isArray(notation.directions) || notation.directions.length === 0) fail(source, `${path}.directions`, 'must be a non-empty array')

  const directionIds = new Set()
  for (const [index, directionValue] of notation.directions.entries()) {
    const directionPath = `${path}.directions[${index}]`
    const direction = getRecord(directionValue, source, directionPath)
    requireString(direction, 'id', source, directionPath)
    requireString(direction, 'label', source, directionPath)
    requireString(direction, 'symbol', source, directionPath)
    requireString(direction, 'mirror', source, directionPath)
    if (directionIds.has(direction.id)) fail(source, `${directionPath}.id`, 'must be unique')
    directionIds.add(direction.id)
  }

  if (!directionIds.has(notation.neutral)) fail(source, `${path}.neutral`, 'must reference a direction ID')
  for (const [index, direction] of notation.directions.entries()) {
    if (!directionIds.has(direction.mirror)) fail(source, `${path}.directions[${index}].mirror`, 'must reference a direction ID')
  }
}

function validateBindableActions(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, 'must be an array')
  for (const [index, action] of value.entries()) {
    if (typeof action === 'string') continue
    const actionPath = `${path}[${index}]`
    const actionRecord = getRecord(action, source, actionPath)
    requireString(actionRecord, 'id', source, actionPath)
    requireString(actionRecord, 'label', source, actionPath)
    if (actionRecord.bindingLabel !== undefined) requireString(actionRecord, 'bindingLabel', source, actionPath)
    if (actionRecord.fallbackMacros !== undefined) validateStringArray(actionRecord.fallbackMacros, source, `${actionPath}.fallbackMacros`)
  }
}

function validateDefaultBindings(value, source, path) {
  const defaults = getRecord(value, source, path)
  if (defaults.default === undefined) fail(source, `${path}.default`, 'must be an object')
  for (const [layout, bindings] of Object.entries(defaults)) {
    const bindingRecord = getRecord(bindings, source, `${path}.${layout}`)
    for (const [buttonId, action] of Object.entries(bindingRecord)) {
      if (typeof action !== 'string' || action.length === 0) fail(source, `${path}.${layout}.${buttonId}`, 'must be a non-empty string')
    }
  }
}

function validateInputScheme(value, source, path) {
  const scheme = getRecord(value, source, path)
  requireString(scheme, 'id', source, path)
  requireString(scheme, 'name', source, path)
  validateStringArray(scheme.actions, source, `${path}.actions`)
  validateBindableActions(scheme.bindableActions, source, `${path}.bindableActions`)
  validateDirectionNotation(scheme.directionNotation, source, `${path}.directionNotation`)
  if (scheme.defaultBindings === undefined) fail(source, `${path}.defaultBindings`, 'must be an object')
  validateDefaultBindings(scheme.defaultBindings, source, `${path}.defaultBindings`)
  if (scheme.specialActions !== undefined) validateStringArray(scheme.specialActions, source, `${path}.specialActions`)
  if (scheme.actionRows !== undefined) {
    if (!Array.isArray(scheme.actionRows)) fail(source, `${path}.actionRows`, 'must be an array')
    for (const [index, row] of scheme.actionRows.entries()) validateStringArray(row, source, `${path}.actionRows[${index}]`)
  }
}

export function validateGameData(value, source = 'game data') {
  const game = getRecord(value, source, 'game')
  for (const key of ['id', 'name', 'shortName', 'description']) requireString(game, key, source, 'game')
  validateStringArray(game.characters, source, 'game.characters')
  if (game.inputSchemes !== undefined) {
    if (!Array.isArray(game.inputSchemes)) fail(source, 'game.inputSchemes', 'must be an array')
    for (const [index, scheme] of game.inputSchemes.entries()) validateInputScheme(scheme, source, `game.inputSchemes[${index}]`)
  }
  return value
}

export function validateGameListData(value, source = 'game list data') {
  if (!Array.isArray(value)) fail(source, 'games', 'must be an array')
  for (const [index, game] of value.entries()) validateGameData(game, `${source}[${index}]`)
  return value
}

export function validateCharacterData(value, source = 'character data') {
  const character = getRecord(value, source, 'character')
  requireString(character, 'id', source, 'character')
  requireString(character, 'name', source, 'character')
  return value
}
