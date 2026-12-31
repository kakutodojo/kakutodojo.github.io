import { normalizeActionStyleSuffix } from './action-style-normalization.js'
import { CONFIGURABLE_MACRO_KIND, getBindableActionId, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-config-generation.js'
import { translateGame } from './game-translation.js'
import { LOCALES } from './locales.js'
import { CHARGE_PREFIX, countMoveInputStages, DOUBLE_TAP_PATTERN, findRepeatedButton, getMiddleDirections, getWrittenMotion, MOTION_PATTERN, MOTION_STEP_SEPARATOR, MOTION_STEPS_PATTERN } from './motion-notation.js'

const BINDABLE_ACTION_REFERENCE_ERROR = 'must reference a bindable action ID'
const RESET_SHORTCUT_KEYS = new Set(['functionModifier', 'defaultButton'])
const CONFIGURABLE_MACRO_KINDS = new Set(Object.values(CONFIGURABLE_MACRO_KIND))
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ROUTE_RESERVED_EXERCISE_IDS = new Set(['custom', 'settings'])
const NOTATION_BUTTON_PATTERN = /^[A-Za-z]+$/

const MOTION_FORMAT_ERROR = 'must be a motion such as 236 or [4]6'
const SCHEME_ACTION_IDS_ERROR = 'must list action IDs of this input scheme'
const NON_EMPTY_STRING_ERROR = 'must be a non-empty string'
const NON_EMPTY_ARRAY_ERROR = 'must be a non-empty array'
const ARRAY_REQUIRED_ERROR = 'must be an array'
const OBJECT_REQUIRED_ERROR = 'must be an object'
const DIRECTION_REFERENCE_ERROR = 'must reference a direction ID'
const UNSUPPORTED_FIELD_ERROR = 'is not a supported field'
const REQUIRED_FIELD_ERROR = 'is required'

const DIRECTION_PATTERN = /^[1-9]$/
const DIRECTION_REGIONS = ['back', 'down', 'forward', 'up']
const PASSING_SCORE = { MIN: 0, MAX: 100 }
const EARLY_INPUT_RULES = ['allow', 'fail']
const GRADE_MARKS = ['near-perfect', 'good', 'fair']
const GRADER_COUNTS = ['frames']
const NO_GRADER = 'none'
const BUILT_IN_GRADERS = ['default', NO_GRADER]
const NOTATION_PROFILES = ['numpad', 'arrows', 'motions', 'letters']
const DRILL_VIEWS = ['controller', 'history', 'inspector']
const INPUT_MOTIONS_PATH = 'game.inputMotions'
const INPUT_EXERCISES_PATH = 'game.inputExercises'
const GAME_TRANSLATIONS_PATH = 'game.translations'
const CHARACTER_TRANSLATIONS_PATH = 'character.translations'

function fail(source, path, message) {
  throw new Error(`Invalid game data in ${source}: ${path} ${message}.`)
}

function getRecord(value, source, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(source, path, OBJECT_REQUIRED_ERROR)
  return value
}

function requireString(record, key, source, path) {
  if (typeof record[key] !== 'string' || record[key].length === 0) fail(source, `${path}.${key}`, NON_EMPTY_STRING_ERROR)
}

function validateStringArray(value, source, path) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) fail(source, path, 'must be an array of strings')
}

function validateUnique(values, source, path) {
  const repeated = values.find((value, index) => values.indexOf(value) !== index)
  if (repeated !== undefined) fail(source, path, `must not repeat a value (${repeated})`)
}

function validateMoveInput(value, source, path) {
  validateString(value, source, path)
  if (countMoveInputStages(value) === undefined) fail(source, path, `must be a move input such as 236P or LP > 66 (${value})`)
  const repeated = findRepeatedButton(value)
  if (repeated !== undefined) fail(source, path, `must not repeat a button (${repeated})`)
}

function validateInteger(value, minimum, source, path) {
  if (!Number.isInteger(value) || value < minimum) fail(source, path, `must be an integer of at least ${minimum}`)
}

function validateKeys(record, validators, source, path) {
  for (const [key, value] of Object.entries(record)) {
    const validate = Object.hasOwn(validators, key) ? validators[key] : undefined
    if (!validate) fail(source, `${path}.${key}`, UNSUPPORTED_FIELD_ERROR)
    validate(value, source, `${path}.${key}`)
  }
}

function validateString(value, source, path) {
  if (typeof value !== 'string' || value.length === 0) fail(source, path, NON_EMPTY_STRING_ERROR)
}

function validateMotionSteps(value, source, path) {
  if (typeof value !== 'string' || !MOTION_STEPS_PATTERN.test(value)) fail(source, path, 'must list the directions of each step, such as “639 213 63”')
}

function validateBoolean(value, source, path) {
  if (typeof value !== 'boolean') fail(source, path, 'must be a boolean')
}

function validateCount(value, source, path) {
  validateInteger(value, 1, source, path)
}

function validateIndex(value, source, path) {
  validateInteger(value, 0, source, path)
}

function frameBounds(validate) {
  return (value, source, path) => {
    if (typeof value === 'number') {
      validate(value, source, path)
      return
    }
    const bounds = getRecord(value, source, path)
    validateKeys(bounds, { min: validate, max: validate }, source, path)
    if (bounds.min > bounds.max) fail(source, path, 'must have min and max in order')
  }
}

function oneOf(options) {
  return (value, source, path) => {
    if (!options.includes(value)) fail(source, path, `must be one of ${options.join(', ')}`)
  }
}

function validateDirectionSets(value, source, path) {
  if (!Array.isArray(value) || value.length === 0) fail(source, path, NON_EMPTY_ARRAY_ERROR)
  for (const [index, set] of value.entries()) validateMotionSteps(set, source, `${path}[${index}]`)
}

const ROTATION_FIELD_VALIDATORS = {
  minDirections: validateCount,
  rotations: validateCount,
  maxFrames: validateCount,
  lastTurnDirections: validateCount,
}

function validateRotationOptions(value, source, path) {
  validateKeys(getRecord(value, source, path), ROTATION_FIELD_VALIDATORS, source, path)
}

function validateMotionRotation(value, source, path) {
  validateKeys(getRecord(value, source, path), {
    ...ROTATION_FIELD_VALIDATORS,
    directionSets: validateDirectionSets,
  }, source, path)
}

function validateRotation(value, source, path) {
  if (typeof value === 'boolean') return
  validateRotationOptions(value, source, path)
}

function validateStageRange(value, source, path) {
  const range = getRecord(value, source, path)
  validateKeys(range, { from: validateIndex, to: validateIndex }, source, path)
  if (range.from === undefined || range.to === undefined || range.to < range.from) fail(source, path, 'must have from and to in order')
}

function validateRegions(value, source, path) {
  const validateRegion = oneOf(DIRECTION_REGIONS)
  for (const [direction, region] of Object.entries(getRecord(value, source, path))) {
    if (!DIRECTION_PATTERN.test(direction)) fail(source, `${path}.${direction}`, 'must use a numpad direction')
    validateRegion(region, source, `${path}.${direction}`)
  }
}

function perStage(validate) {
  return (value, source, path) => {
    if (!Array.isArray(value)) validate(value, source, path)
    else for (const [index, item] of value.entries()) validate(item, source, `${path}[${index}]`)
  }
}

const CANCELLED_MOVE_FIELD_VALIDATORS = { id: validateId, name: validateString, minFrames: validateCount, activeFrames: validateCount, maxFrames: validateCount }

function validateRequiredKeys(record, validators, source, path) {
  validateKeys(record, validators, source, path)
  const missing = Object.keys(validators).find((key) => record[key] === undefined)
  if (missing !== undefined) fail(source, `${path}.${missing}`, REQUIRED_FIELD_ERROR)
}

function validateCancelledMove(value, source, path) {
  const move = getRecord(value, source, path)
  validateRequiredKeys(move, CANCELLED_MOVE_FIELD_VALIDATORS, source, path)
  if (move.minFrames > move.activeFrames || move.activeFrames > move.maxFrames) fail(source, path, 'must have minFrames, activeFrames, and maxFrames in order')
}

function validateScore(value, source, path) {
  if (!Number.isInteger(value) || value < PASSING_SCORE.MIN || value > PASSING_SCORE.MAX) fail(source, path, `must be an integer from ${PASSING_SCORE.MIN} to ${PASSING_SCORE.MAX}`)
}

function validateConditions(value, source, path) {
  validateKeys(getRecord(value, source, path), { minScore: validateScore, earlyInputs: oneOf(EARLY_INPUT_RULES) }, source, path)
}

function validateDrilledMotions(value, source, path) {
  validateStringArray(value, source, path)
  for (const [index, motion] of value.entries()) {
    const motionPath = `${path}[${index}]`
    validateMotion(motion, source, motionPath)
    if (DOUBLE_TAP_PATTERN.test(motion)) fail(source, motionPath, `must not be a double tap (${motion})`)
  }
  validateUnique(value, source, path)
}

function validateViews(value, source, path) {
  validateStringArray(value, source, path)
  for (const [index, view] of value.entries()) oneOf(DRILL_VIEWS)(view, source, `${path}[${index}]`)
  validateUnique(value, source, path)
}

const GRADE_MARK_VALIDATORS = Object.fromEntries(GRADE_MARKS.map((grade) => [grade, validateCount]))
const GRADING_VALIDATORS = { perfect: validateCount, grader: validateString }

function validateGradeMarks(value, source, path) {
  const marks = getRecord(value, source, path)
  validateKeys(marks, GRADE_MARK_VALIDATORS, source, path)
  const frames = GRADE_MARKS.flatMap((grade) => marks[grade] ?? [])
  if (frames.length === 0 || frames.some((mark, index) => mark <= frames[index - 1])) fail(source, path, `must have at least one of ${GRADE_MARKS.join(', ')}, each larger than the one before`)
}

function validateGraders(value, source, path) {
  for (const [name, graderValue] of Object.entries(getRecord(value, source, path))) {
    const graderPath = `${path}.${name}`
    validateId(name, source, graderPath)
    if (BUILT_IN_GRADERS.includes(name)) fail(source, graderPath, 'must not use the name of a built-in grader')
    const { count, ...marks } = getRecord(graderValue, source, graderPath)
    oneOf(GRADER_COUNTS)(count, source, `${graderPath}.count`)
    const hasSides = marks.short !== undefined || marks.long !== undefined
    if (hasSides) validateKeys(marks, { short: validateGradeMarks, long: validateGradeMarks }, source, graderPath)
    else validateGradeMarks(marks, source, graderPath)
  }
}

function validateLengths(value, source, path) {
  for (const [direction, grading] of Object.entries(getRecord(value, source, path))) {
    const directionPath = `${path}.${direction}`
    if (!DIRECTION_PATTERN.test(direction)) fail(source, directionPath, 'must use a numpad direction')
    validateKeys(getRecord(grading, source, directionPath), GRADING_VALIDATORS, source, directionPath)
  }
}

function validateMotionLength(value, source, path) {
  validateKeys(getRecord(value, source, path), GRADING_VALIDATORS, source, path)
  if (value.perfect === undefined) fail(source, `${path}.perfect`, REQUIRED_FIELD_ERROR)
  if (value.grader === NO_GRADER) fail(source, `${path}.grader`, 'must grade the motion')
}

function validateGradedDirections({ length = {} }, choices, source, path) {
  const unknownDirection = Object.keys(length).find((direction) => !choices.some((choice) => getMiddleDirections(choice).includes(direction)))
  if (unknownDirection !== undefined) fail(source, `${path}.length.${unknownDirection}`, 'must be a direction between the first and the last one')
}

const GRADING_FIELD_VALIDATORS = { length: validateLengths, motion: validateMotionLength }

function validateGrading(value, source, path) {
  if (!Array.isArray(value) || value.length === 0) fail(source, path, NON_EMPTY_ARRAY_ERROR)
  for (const [index, rule] of value.entries()) {
    const rulePath = `${path}[${index}]`
    requireString(getRecord(rule, source, rulePath), 'choice', source, rulePath)
    validateKeys(rule, { choice: validateMotion, ...GRADING_FIELD_VALIDATORS }, source, rulePath)
    if (rule.choice.includes(CHARGE_PREFIX)) fail(source, `${rulePath}.choice`, 'must not use charge notation')
    validateGradedDirections(rule, [rule.choice], source, rulePath)
  }
  validateUnique(value.map(({ choice }) => choice), source, path)
}

const EXERCISE_FIELD_VALIDATORS = {
  id: validateString,
  name: validateString,
  description: validateString,
  input: validateMoveInput,
  conditions: validateConditions,
  reps: validateCount,
  stages: validateStageRange,
  stageGaps: perStage(frameBounds(validateIndex)),
  holdDurations: perStage(frameBounds(validateCount)),
  chargeDurations: perStage(frameBounds(validateCount)),
  regions: validateRegions,
  rotation: perStage(validateRotation),
  alternatives: validateDrilledMotions,
  choices: validateDrilledMotions,
  ...GRADING_FIELD_VALIDATORS,
  cancelledMove: validateCancelledMove,
  views: validateViews,
}

const INPUT_READER_FIELD_VALIDATORS = {
  simultaneousButtonWindow: validateIndex,
  lateButtonFrames: validateIndex,
  directionStepGapFrames: validateIndex,
}

function validateInputReader(value, source, path) {
  validateRequiredKeys(getRecord(value, source, path), INPUT_READER_FIELD_VALIDATORS, source, path)
}

function validateMotion(value, source, path) {
  if (typeof value !== 'string' || !MOTION_PATTERN.test(value)) fail(source, path, MOTION_FORMAT_ERROR)
}

const MOTION_FORM_FIELD_VALIDATORS = {
  steps: validateMotionSteps,
  buttons: validateStringArray,
  sameButtonsAs: validateMotion,
  stepGapFrames: perStage(validateCount),
  priority: validateIndex,
  direct: validateBoolean,
}

function validateMotionForms(value, source, path) {
  if (!Array.isArray(value) || value.length === 0) fail(source, path, NON_EMPTY_ARRAY_ERROR)
  for (const [index, form] of value.entries()) {
    const formPath = `${path}[${index}]`
    requireString(getRecord(form, source, formPath), 'steps', source, formPath)
    validateKeys(form, MOTION_FORM_FIELD_VALIDATORS, source, formPath)
    const gapCount = form.steps.split(MOTION_STEP_SEPARATOR).length - 1
    if (Array.isArray(form.stepGapFrames) && form.stepGapFrames.length !== gapCount) fail(source, `${formPath}.stepGapFrames`, `must have one value for each of its ${gapCount} gaps`)
  }
}

const MOTION_FIELD_VALIDATORS = {
  priority: validateIndex,
  choices: validateDrilledMotions,
  grading: validateGrading,
  forms: validateMotionForms,
  stepGapFrames: validateCount,
  lateButtonFrames: validateIndex,
  chargeToButtonFrames: validateCount,
  doubleTapFrames: validateCount,
  rotation: validateMotionRotation,
}

function validateInputMotions(value, source, path) {
  for (const [motion, rule] of Object.entries(getRecord(value, source, path))) {
    const motionPath = `${path}.${motion}`
    validateMotion(motion, source, motionPath)
    validateKeys(getRecord(rule, source, motionPath), MOTION_FIELD_VALIDATORS, source, motionPath)
    if (rule.grading && !rule.rotation?.directionSets) fail(source, `${motionPath}.grading`, 'needs rotation.directionSets')
    const unknownIndex = (rule.grading ?? []).findIndex(({ choice }) => !rule.choices?.includes(choice))
    if (unknownIndex >= 0) fail(source, `${motionPath}.grading[${unknownIndex}].choice`, 'must be one of the choices')
  }
}

const INPUT_MOVE_FIELD_VALIDATORS = {
  input: validateMoveInput,
  priority: validateIndex,
  isShared: validateBoolean,
  chargeDurations: EXERCISE_FIELD_VALIDATORS.chargeDurations,
  cancelledMove: validateCancelledMove,
}

function validateInputMoves(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
  for (const [index, moveValue] of value.entries()) {
    const movePath = `${path}[${index}]`
    const move = getRecord(moveValue, source, movePath)
    requireString(move, 'input', source, movePath)
    validateKeys(move, INPUT_MOVE_FIELD_VALIDATORS, source, movePath)
  }
}

const CHARACTER_MOVE_FIELD_VALIDATORS = {
  id: validateId,
  name: validateString,
  inputs: validateNotationInputs,
  chargeDurations: EXERCISE_FIELD_VALIDATORS.chargeDurations,
}

function validateNotationInputs(value, source, path) {
  const inputs = getRecord(value, source, path)
  requireString(inputs, 'numpad', source, path)
  validateKeys(inputs, { numpad: validateMoveInput }, source, path)
}

function validateCharacterMoves(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
  for (const [index, moveValue] of value.entries()) {
    const movePath = `${path}[${index}]`
    const move = getRecord(moveValue, source, movePath)
    for (const key of ['id', 'name']) requireString(move, key, source, movePath)
    getRecord(move.inputs, source, `${movePath}.inputs`)
    validateKeys(move, CHARACTER_MOVE_FIELD_VALIDATORS, source, movePath)
  }
  validateUnique(value.map(({ id }) => id), source, path)
}

function validateId(value, source, path) {
  validateString(value, source, path)
  if (!ID_PATTERN.test(value)) fail(source, path, 'must use lowercase letters, digits, and dashes')
}

function validateInputExercises(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
  for (const [index, exerciseValue] of value.entries()) {
    const exercisePath = `${path}[${index}]`
    const exercise = getRecord(exerciseValue, source, exercisePath)
    for (const key of ['id', 'name', 'input']) requireString(exercise, key, source, exercisePath)
    validateKeys(exercise, EXERCISE_FIELD_VALIDATORS, source, exercisePath)
    const stageCount = countMoveInputStages(exercise.input)
    if (exercise.stages?.to >= stageCount) fail(source, `${exercisePath}.stages`, `must stay within the ${stageCount} stages of ${exercise.input}`)
    validateId(exercise.id, source, `${exercisePath}.id`)
    if (ROUTE_RESERVED_EXERCISE_IDS.has(exercise.id)) fail(source, `${exercisePath}.id`, `must not be a reserved ID (${exercise.id})`)
  }
  validateUnique(value.map(({ id }) => id), source, path)
}

function validateNotationButton(value, source, path) {
  if (!NOTATION_BUTTON_PATTERN.test(value)) fail(source, path, 'must contain only letters, because digits are directions')
}

function validateButtonAliases(value, actions, source, path) {
  for (const [alias, buttons] of Object.entries(getRecord(value, source, path))) {
    const aliasPath = `${path}.${alias}`
    validateNotationButton(alias, source, aliasPath)
    if (actions.includes(alias)) fail(source, aliasPath, 'must not have the name of an action')
    validateStringArray(buttons, source, aliasPath)
    if (buttons.length === 0 || buttons.some((button) => !actions.includes(button))) fail(source, aliasPath, SCHEME_ACTION_IDS_ERROR)
    validateUnique(buttons, source, aliasPath)
  }
}

function validateButtonPriority(value, actions, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
  const listed = new Set()
  for (const [index, buttons] of value.entries()) {
    const groupPath = `${path}[${index}]`
    validateStringArray(buttons, source, groupPath)
    for (const button of buttons) {
      if (!actions.includes(button)) fail(source, groupPath, SCHEME_ACTION_IDS_ERROR)
      if (listed.has(button)) fail(source, groupPath, `must not repeat a button (${button})`)
      listed.add(button)
    }
  }
}

function validateNotationButtons(scheme, source, path) {
  for (const [index, action] of scheme.actions.entries()) validateNotationButton(action, source, `${path}.actions[${index}]`)
  if (scheme.buttonAliases !== undefined) validateButtonAliases(scheme.buttonAliases, scheme.actions, source, `${path}.buttonAliases`)
  if (scheme.buttonPriority !== undefined) validateButtonPriority(scheme.buttonPriority, scheme.actions, source, `${path}.buttonPriority`)
}

function validateDirectionNotation(value, source, path) {
  const notation = getRecord(value, source, path)
  requireString(notation, 'neutral', source, path)
  if (!Array.isArray(notation.directions) || notation.directions.length === 0) fail(source, `${path}.directions`, NON_EMPTY_ARRAY_ERROR)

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

  if (!directionIds.has(notation.neutral)) fail(source, `${path}.neutral`, DIRECTION_REFERENCE_ERROR)
  for (const [index, direction] of notation.directions.entries()) {
    if (!directionIds.has(direction.mirror)) fail(source, `${path}.directions[${index}].mirror`, DIRECTION_REFERENCE_ERROR)
  }
}

function validateBindableActions(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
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
  if (defaults.default === undefined) fail(source, `${path}.default`, OBJECT_REQUIRED_ERROR)
  for (const [layout, bindings] of Object.entries(defaults)) {
    const bindingRecord = getRecord(bindings, source, `${path}.${layout}`)
    for (const [buttonId, action] of Object.entries(bindingRecord)) {
      if (typeof action !== 'string' || action.length === 0) fail(source, `${path}.${layout}.${buttonId}`, NON_EMPTY_STRING_ERROR)
    }
  }
}

function validateConfigurableMacros(value, source, path) {
  if (!Array.isArray(value)) fail(source, path, ARRAY_REQUIRED_ERROR)
  const macroIds = new Set()
  for (const [macroIndex, macroValue] of value.entries()) {
    const macroPath = `${path}[${macroIndex}]`
    const macro = getRecord(macroValue, source, macroPath)
    requireString(macro, 'id', source, macroPath)
    if (macro.label !== undefined) requireString(macro, 'label', source, macroPath)
    if (macro.kind !== undefined && !CONFIGURABLE_MACRO_KINDS.has(macro.kind)) fail(source, `${macroPath}.kind`, 'must be macro or actionOverride')
    if (macroIds.has(macro.id)) fail(source, `${macroPath}.id`, 'must be unique')
    macroIds.add(macro.id)
    if (!Array.isArray(macro.options) || macro.options.length === 0) fail(source, `${macroPath}.options`, NON_EMPTY_ARRAY_ERROR)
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
  validateNotationButtons(scheme, source, path)
  validateBindableActions(scheme.bindableActions, source, `${path}.bindableActions`)
  validateDirectionNotation(scheme.directionNotation, source, `${path}.directionNotation`)
  if (scheme.defaultBindings === undefined) fail(source, `${path}.defaultBindings`, OBJECT_REQUIRED_ERROR)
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
  if (unknownKey !== undefined) fail(source, `${path}.${unknownKey}`, UNSUPPORTED_FIELD_ERROR)
  requireString(shortcut, 'functionModifier', source, path)
  if (!bindableActionIds.has(shortcut.functionModifier)) fail(source, `${path}.functionModifier`, BINDABLE_ACTION_REFERENCE_ERROR)
  if (shortcut.defaultButton !== undefined) {
    requireString(shortcut, 'defaultButton', source, path)
  }
}

function recordOf(references, validate) {
  return (value, source, path) => {
    for (const [key, item] of Object.entries(getRecord(value, source, path))) {
      if (!references.has(key)) fail(source, `${path}.${key}`, 'must reference an existing ID')
      validate(item, source, `${path}.${key}`, key)
    }
  }
}

function fieldsOf(validators) {
  return (value, source, path) => validateKeys(getRecord(value, source, path), validators, source, path)
}

function getTranslationValidators({ characters = [], inputSchemes = [], inputExercises = [], inputMoves = [] }) {
  const actions = inputSchemes.flatMap(({ bindableActions }) => bindableActions)
  const combinedActionIds = new Set(actions.flatMap((action) => action.labelActions === undefined ? [] : [action.id]))
  const macros = inputSchemes.flatMap(({ configurableMacros = [] }) => configurableMacros)
  const cancelledMoves = [...inputExercises, ...inputMoves].flatMap(({ cancelledMove }) => cancelledMove ? [cancelledMove.id] : [])
  const getIds = (items) => new Set(items.map(({ id }) => id))
  const validateMacro = (value, source, path, macroId) => {
    const options = macros.filter(({ id }) => id === macroId).flatMap((macro) => macro.options)
    fieldsOf({ label: validateString, options: recordOf(getIds(options), validateString) })(value, source, path)
  }
  const validateAction = (value, source, path, actionId) => {
    const validators = combinedActionIds.has(actionId) ? { compactLabel: validateString } : { label: validateString, bindingLabel: validateString }
    fieldsOf(validators)(value, source, path)
  }
  return {
    name: validateString,
    shortName: validateString,
    description: validateString,
    directions: recordOf(getIds(inputSchemes.flatMap(({ directionNotation }) => directionNotation.directions)), validateString),
    schemes: recordOf(getIds(inputSchemes), validateString),
    actions: recordOf(new Set(actions.map(getBindableActionId)), validateAction),
    macros: recordOf(getIds(macros), validateMacro),
    exercises: recordOf(getIds(inputExercises), fieldsOf({ name: validateString, description: validateString })),
    cancelledMoves: recordOf(new Set(cancelledMoves), validateString),
    characters: recordOf(new Set(characters), validateString),
  }
}

export function validateGameTranslation(translation, game, locale, source) {
  const path = `${GAME_TRANSLATIONS_PATH}.${locale}`
  oneOf(LOCALES)(locale, source, path)
  fieldsOf(getTranslationValidators(game))(translation, source, path)
  for (const { bindableActions } of translateGame(game, translation).inputSchemes ?? []) validateBindableActions(bindableActions, source, `${path}.actions`)
}

function validateTranslations(game, source) {
  for (const [locale, translation] of Object.entries(getRecord(game.translations, source, GAME_TRANSLATIONS_PATH))) {
    validateGameTranslation(translation, game, locale, source)
  }
}

function getGraderNames({ length = {}, motion }) {
  return [...Object.values(length), motion ?? {}].flatMap(({ grader }) => grader ?? [])
}

function validateGradingReferences({ graders = {}, inputMotions = {}, inputExercises = [] }, source) {
  const names = new Set([...BUILT_IN_GRADERS, ...Object.keys(graders)])
  const validateRule = (rule, choices, motionRules, path) => {
    const unknownGrader = getGraderNames(rule).find((name) => !names.has(name))
    if (unknownGrader !== undefined) fail(source, path, `must reference an existing grader (${unknownGrader})`)
    const isOpen = (choice) => {
      const { length, motion } = motionRules.find((candidate) => candidate.choice === choice) ?? {}
      if ((rule.motion ?? motion) === undefined) return true
      return Object.entries({ ...length, ...rule.length }).some(([direction, { grader }]) => getMiddleDirections(choice).includes(direction) && grader === NO_GRADER)
    }
    if (!choices.every((choice) => isOpen(choice))) fail(source, `${path}.motion`, `needs a direction with the grader ${NO_GRADER}`)
  }
  for (const [motion, { choices = [], rotation, grading = [] }] of Object.entries(inputMotions)) {
    if (rotation) {
      const chargedChoice = choices.find((choice) => choice.includes(CHARGE_PREFIX))
      if (chargedChoice !== undefined) fail(source, `${INPUT_MOTIONS_PATH}.${motion}.choices`, `must not use charge notation (${chargedChoice})`)
    }
    for (const [index, rule] of grading.entries()) validateRule(rule, [rule.choice], grading, `${INPUT_MOTIONS_PATH}.${motion}.grading[${index}]`)
  }
  for (const [index, exercise] of inputExercises.entries()) {
    const path = `${INPUT_EXERCISES_PATH}[${index}]`
    const written = getWrittenMotion(exercise.input)
    const { choices: accepted = [], rotation, grading = [] } = Object.hasOwn(inputMotions, written) ? inputMotions[written] : {}
    const { choices = accepted } = exercise
    const unknownChoice = choices.find((choice) => !accepted.includes(choice))
    if (unknownChoice !== undefined) fail(source, `${path}.choices`, `must be choices of the motion (${unknownChoice})`)
    if ((exercise.length ?? exercise.motion) !== undefined && !rotation?.directionSets) fail(source, path, 'needs a motion with rotation.directionSets to grade its directions')
    if (exercise.motion !== undefined && choices.length === 0) fail(source, `${path}.motion`, 'needs a motion with choices')
    if (exercise.choices !== undefined && exercise.choices.length === 0) fail(source, `${path}.choices`, NON_EMPTY_ARRAY_ERROR)
    validateGradedDirections(exercise, choices, source, path)
    validateRule(exercise, choices, grading, path)
  }
}

export function validateGameData(value, source = 'game data') {
  const game = getRecord(value, source, 'game')
  for (const key of ['id', 'name', 'shortName', 'description']) requireString(game, key, source, 'game')
  validateStringArray(game.characters, source, 'game.characters')
  if (game.inputSchemes !== undefined) {
    if (!Array.isArray(game.inputSchemes)) fail(source, 'game.inputSchemes', ARRAY_REQUIRED_ERROR)
    for (const [index, scheme] of game.inputSchemes.entries()) validateInputScheme(scheme, source, `game.inputSchemes[${index}]`)
  }
  if (game.notationProfile !== undefined) oneOf(NOTATION_PROFILES)(game.notationProfile, source, 'game.notationProfile')
  if (game.inputDelayFrames !== undefined) validateIndex(game.inputDelayFrames, source, 'game.inputDelayFrames')
  if (game.inputReader !== undefined) validateInputReader(game.inputReader, source, 'game.inputReader')
  if (game.inputMotions !== undefined) validateInputMotions(game.inputMotions, source, INPUT_MOTIONS_PATH)
  if (game.inputMoves !== undefined) validateInputMoves(game.inputMoves, source, 'game.inputMoves')
  if (game.inputExercises !== undefined) validateInputExercises(game.inputExercises, source, INPUT_EXERCISES_PATH)
  if (game.graders !== undefined) validateGraders(game.graders, source, 'game.graders')
  validateGradingReferences(game, source)
  if (game.translations !== undefined) validateTranslations(game, source)
  return value
}

export function validateGameListData(value, source = 'game list data') {
  if (!Array.isArray(value)) fail(source, 'games', ARRAY_REQUIRED_ERROR)
  for (const [index, game] of value.entries()) validateGameData(game, `${source}[${index}]`)
  return value
}

function validateCharacterTexts(translation, character, locale, source, validators) {
  const path = `${CHARACTER_TRANSLATIONS_PATH}.${locale}`
  oneOf(LOCALES)(locale, source, path)
  const moveIds = Object.values(character.moves ?? {}).flat().map(({ id }) => id)
  fieldsOf({ ...validators, moves: recordOf(new Set(moveIds), validateString) })(translation, source, path)
}

export function validateMoveTranslation(translation, character, locale, source) {
  validateCharacterTexts(translation, character, locale, source, {})
}

export function validateCharacterData(value, source = 'character data') {
  const character = getRecord(value, source, 'character')
  requireString(character, 'id', source, 'character')
  requireString(character, 'name', source, 'character')
  if (character.moves !== undefined) {
    const moves = getRecord(character.moves, source, 'character.moves')
    for (const [schemeId, schemeMoves] of Object.entries(moves)) validateCharacterMoves(schemeMoves, source, `character.moves.${schemeId}`)
  }
  if (character.translations !== undefined) {
    for (const [locale, translation] of Object.entries(getRecord(character.translations, source, CHARACTER_TRANSLATIONS_PATH))) {
      validateCharacterTexts(translation, character, locale, source, { name: validateString })
    }
  }
  return value
}
