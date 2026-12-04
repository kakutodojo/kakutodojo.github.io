import { normalizeActionStyleSuffix } from './action-style-normalization.js'
import { getBindableActionId, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-config-generation.js'

const BINDABLE_ACTION_REFERENCE_ERROR = 'must reference a bindable action ID'
const RESET_SHORTCUT_KEYS = new Set(['functionModifier', 'defaultButton'])
const CONFIGURABLE_MACRO_KINDS = new Set(['macro', 'actionOverride'])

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
    if (directionIds.has(direction.id)) fail(source, `${directionPath}.id`, `must be unique within this input scheme (${direction.id})`)
    directionIds.add(direction.id)
  }

  if (!directionIds.has(notation.neutral)) fail(source, `${path}.neutral`, 'must reference a direction ID')
  for (const [index, direction] of notation.directions.entries()) {
    if (!directionIds.has(direction.mirror)) fail(source, `${path}.directions[${index}].mirror`, 'must reference a direction ID')
  }
}

function validateBindableActions(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, 'must be an array')
  const actionIdsByStyleKey = new Map()
  const bindingLabels = new Set()
  const notations = new Set()
  for (const [index, action] of value.entries()) {
    const actionPath = `${path}[${index}]`
    let actionId
    let bindingLabel
    let notation
    if (typeof action === 'string') {
      actionId = action
      bindingLabel = action
      notation = action
    } else {
      const actionRecord = getRecord(action, source, actionPath)
      requireString(actionRecord, 'id', source, actionPath)
      requireString(actionRecord, 'label', source, actionPath)
      if (actionRecord.bindingLabel !== undefined) requireString(actionRecord, 'bindingLabel', source, actionPath)
      if (actionRecord.compactLabel !== undefined) requireString(actionRecord, 'compactLabel', source, actionPath)
      bindingLabel = actionRecord.bindingLabel ?? actionRecord.label
      if (actionRecord.labelActions !== undefined) {
        const labelActionsPath = `${actionPath}.labelActions`
        validateStringArray(actionRecord.labelActions, source, labelActionsPath)
        if (actionRecord.labelActions.length !== bindingLabel.split(SIMULTANEOUS_INPUT_SEPARATOR).length) fail(source, labelActionsPath, 'must provide one action per binding label part')
        if (actionRecord.compactLabel !== undefined && actionRecord.labelActions.length !== actionRecord.compactLabel.length) fail(source, labelActionsPath, 'must provide one action per compact label character')
      }
      if (actionRecord.notation !== undefined) requireString(actionRecord, 'notation', source, actionPath)
      if (actionRecord.fallbackMacros !== undefined) validateStringArray(actionRecord.fallbackMacros, source, `${actionPath}.fallbackMacros`)
      actionId = actionRecord.id
      notation = actionRecord.notation ?? actionRecord.id
    }
    const actionStyleKey = normalizeActionStyleSuffix(actionId)
    const existingActionId = actionIdsByStyleKey.get(actionStyleKey)
    if (existingActionId !== undefined) fail(source, actionPath, `must have a unique action ID under action-style normalization within this input scheme (${actionId} collides with ${existingActionId})`)
    actionIdsByStyleKey.set(actionStyleKey, actionId)
    if (bindingLabels.has(bindingLabel)) fail(source, actionPath, `must have a unique effective binding label (${bindingLabel})`)
    bindingLabels.add(bindingLabel)
    if (notations.has(notation)) fail(source, actionPath, `must have unique exact effective notation (${notation})`)
    notations.add(notation)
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

function validateConfigurableMacros(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, 'must be an array')
  const macroIds = new Set()
  for (const [macroIndex, macroValue] of value.entries()) {
    const macroPath = `${path}[${macroIndex}]`
    const macro = getRecord(macroValue, source, macroPath)
    requireString(macro, 'id', source, macroPath)
    if (macro.label !== undefined) requireString(macro, 'label', source, macroPath)
    if (macro.kind !== undefined && !CONFIGURABLE_MACRO_KINDS.has(macro.kind)) fail(source, `${macroPath}.kind`, 'must be macro or actionOverride')
    if (macroIds.has(macro.id)) fail(source, `${macroPath}.id`, 'must be unique')
    macroIds.add(macro.id)
    if (!Array.isArray(macro.options) || macro.options.length === 0) fail(source, `${macroPath}.options`, 'must be a non-empty array')
    const optionIds = new Set()
    for (const [optionIndex, optionValue] of macro.options.entries()) {
      const optionPath = `${macroPath}.options[${optionIndex}]`
      const option = getRecord(optionValue, source, optionPath)
      requireString(option, 'id', source, optionPath)
      if (option.label !== undefined) requireString(option, 'label', source, optionPath)
      validateStringArray(option.actions, source, `${optionPath}.actions`)
      if (option.actions.length === 0) fail(source, `${optionPath}.actions`, 'must be non-empty')
      if (optionIds.has(option.id)) fail(source, `${optionPath}.id`, 'must be unique')
      optionIds.add(option.id)
    }
  }
}

function validateInputScheme(value, source, path) {
  const scheme = getRecord(value, source, path)
  requireString(scheme, 'id', source, path)
  requireString(scheme, 'name', source, path)
  validateStringArray(scheme.actions, source, `${path}.actions`)
  const actionIdsByStyleKey = new Map()
  for (const [index, actionId] of scheme.actions.entries()) {
    const actionStyleKey = normalizeActionStyleSuffix(actionId)
    const existingActionId = actionIdsByStyleKey.get(actionStyleKey)
    if (existingActionId !== undefined) fail(source, `${path}.actions[${index}]`, `must be unique under action-style normalization within this input scheme (${actionId} collides with ${existingActionId})`)
    actionIdsByStyleKey.set(actionStyleKey, actionId)
  }
  validateBindableActions(scheme.bindableActions, source, `${path}.bindableActions`)
  validateDirectionNotation(scheme.directionNotation, source, `${path}.directionNotation`)
  if (scheme.defaultBindings === undefined) fail(source, `${path}.defaultBindings`, 'must be an object')
  validateDefaultBindings(scheme.defaultBindings, source, `${path}.defaultBindings`)
  if (scheme.specialActions !== undefined) validateStringArray(scheme.specialActions, source, `${path}.specialActions`)
  if (scheme.configurableMacros !== undefined) validateConfigurableMacros(scheme.configurableMacros, source, `${path}.configurableMacros`)
  const bindableActionIds = new Set(scheme.bindableActions.map(getBindableActionId))
  if (scheme.resetAction !== undefined) {
    requireString(scheme, 'resetAction', source, path)
    if (!bindableActionIds.has(scheme.resetAction)) fail(source, `${path}.resetAction`, BINDABLE_ACTION_REFERENCE_ERROR)
  }
  if (scheme.resetShortcut !== undefined) {
    if (scheme.resetAction === undefined) fail(source, `${path}.resetShortcut`, 'requires resetAction')
    validateResetShortcut(scheme.resetShortcut, bindableActionIds, source, `${path}.resetShortcut`)
  }
}

function validateResetShortcut(value, bindableActionIds, source, path) {
  const shortcut = getRecord(value, source, path)
  const unknownKey = Object.keys(shortcut).find((key) => !RESET_SHORTCUT_KEYS.has(key))
  if (unknownKey !== undefined) fail(source, `${path}.${unknownKey}`, 'is not a supported field')
  requireString(shortcut, 'functionModifier', source, path)
  if (!bindableActionIds.has(shortcut.functionModifier)) fail(source, `${path}.functionModifier`, BINDABLE_ACTION_REFERENCE_ERROR)
  if (shortcut.defaultButton !== undefined) {
    requireString(shortcut, 'defaultButton', source, path)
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
