import { describe, expect, it } from 'vitest'
import { validateCharacterData, validateGameData, validateGameListData, validateMoveTranslation } from './game-data-validation.js'
import { GAMES, TEST_INPUT_READER } from '@tests/games'

const VALID_GAME = {
  id: 'test-game',
  name: 'Test Game',
  shortName: 'Test',
  description: 'A valid test game.',
  characters: ['test-character'],
  inputSchemes: [{
    id: 'default',
    name: 'Default',
    actions: ['P'],
    bindableActions: ['P'],
    defaultBindings: { default: { BtnX: 'P' } },
    directionNotation: {
      neutral: 'n',
      directions: [
        { id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' },
        { id: 'f', label: 'Forward', symbol: '→', mirror: 'b' },
        { id: 'b', label: 'Back', symbol: '←', mirror: 'f' },
      ],
    },
  }],
}

describe('game data validation', () => {
  it('accepts structurally valid game and character data', () => {
    expect(validateGameData(VALID_GAME, 'test-game.yaml')).toBe(VALID_GAME)
    expect(validateCharacterData({ id: 'test-character', name: 'Test Character' }, 'character.yaml')).toEqual({ id: 'test-character', name: 'Test Character' })
  })

  it('rejects a neutral direction that is not declared', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.neutral = 'x'

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].directionNotation.neutral must reference a direction ID')
  })

  it('rejects mirrors that do not reference a declared direction', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.directions[1]!.mirror = 'x'

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].directionNotation.directions[1].mirror must reference a direction ID')
  })

  it('allows case-distinct direction IDs and rejects exact duplicates', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.directions.push({ id: 'F', label: 'Displayed Forward', symbol: '⇢', mirror: 'b' })
    expect(() => validateGameData(game, 'test-game.yaml')).not.toThrow()

    game.inputSchemes[0]!.directionNotation.directions.push({ id: 'f', label: 'Duplicate Forward', symbol: '→', mirror: 'b' })

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow(
      'directionNotation.directions[4].id must be unique within this input scheme (f)',
    )
  })

  it('rejects incomplete bindable action records', () => {
    expect(() => validateGameData({
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], bindableActions: [{ id: 'P' }] }],
    }, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[0].label must be a non-empty string')
  })

  it('requires unique effective binding labels while allowing disambiguated descriptive labels', () => {
    const disambiguated = {
      ...VALID_GAME,
      inputSchemes: [{
        ...VALID_GAME.inputSchemes[0],
        bindableActions: [
          { id: 'TAG', label: 'Team action', bindingLabel: 'Tag' },
          { id: 'THROW', label: 'Team action', bindingLabel: 'Throw' },
        ],
      }],
    }
    const duplicate = {
      ...VALID_GAME,
      inputSchemes: [{
        ...VALID_GAME.inputSchemes[0],
        bindableActions: ['T', { id: 'THROW', label: 'M+H (Throw)', bindingLabel: 'T' }],
      }],
    }

    expect(() => validateGameData(disambiguated, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData(duplicate, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[1] must have a unique effective binding label (T)')
  })

  it('rejects duplicate bindable action IDs', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['P', { id: 'P', label: 'Punch', bindingLabel: 'Punch' }],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[1] must have a unique action ID under action-style normalization within this input scheme (P collides with P)')
  })

  it('rejects case-only action ID collisions within an input scheme', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: [
        { id: 'QA', label: 'Quick Assemble' },
        { id: 'qa', label: 'Quick Assist' },
      ],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).toThrow(
      'game.inputSchemes[0].bindableActions[1] must have a unique action ID under action-style normalization within this input scheme (qa collides with QA)',
    )
  })

  it('does not normalize presentation labels when checking IDs', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      actions: ['P', 'K'],
      bindableActions: [
        { id: 'P', label: 'Attack', bindingLabel: 'Punch' },
        { id: 'K', label: 'attack', bindingLabel: 'Kick' },
      ],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).not.toThrow()
  })

  it('validates optional notation with exact, case-sensitive uniqueness', () => {
    const validScheme = {
      ...VALID_GAME.inputSchemes[0],
      actions: ['light'],
      bindableActions: [{ id: 'light', label: 'Light attack', bindingLabel: 'Lt', notation: 'L' }],
    }
    const caseDistinctScheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['L', { id: 'light', label: 'Light attack', notation: 'l' }],
    }
    const duplicateScheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['L', { id: 'light', label: 'Light attack', notation: 'L' }],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [validScheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [caseDistinctScheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [duplicateScheme] }, 'test-game.yaml')).toThrow('must have unique exact effective notation (L)')
  })

  it('requires default bindings for every input scheme', () => {
    const game = structuredClone(VALID_GAME)
    Reflect.deleteProperty(game.inputSchemes[0]!, 'defaultBindings')

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].defaultBindings must be an object')
  })

  it('allows fixed Eddienput symbols in default bindings', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], defaultBindings: { default: { BtnStart: 'START' } } }],
    }

    expect(() => validateGameData(game, 'test-game.yaml')).not.toThrow()
  })

  it('validates optional special actions and game lists', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], specialActions: ['FN'] }],
    }

    expect(validateGameListData([game], 'games.json')).toEqual([game])
    expect(() => validateGameData({ ...game, inputSchemes: [{ ...game.inputSchemes[0], specialActions: ['FN', 1] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].specialActions must be an array of strings')
    expect(() => validateGameListData({}, 'games.json')).toThrow('games must be an array')
  })

  it('accepts all existing game YAML', () => {
    for (const game of GAMES) expect(() => validateGameData(game, game.id), game.id).not.toThrow()
  })

  it('validates configurable macro metadata', () => {
    const scheme = { ...VALID_GAME.inputSchemes[0], configurableMacros: [{ id: 'QA', label: 'QA behavior', kind: 'actionOverride', options: [{ id: 'independent', label: 'Independent QA', actions: ['QA'] }] }] }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, configurableMacros: [{ ...scheme.configurableMacros[0], kind: 'invalid' }] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].configurableMacros[0].kind must be macro or actionOverride')
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, configurableMacros: [{ ...scheme.configurableMacros[0], options: [] }] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].configurableMacros[0].options must be a non-empty array')
  })

  it('validates layout-specific default bindings', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], defaultBindings: { default: { BtnX: 'P' }, gamepad: { BtnA: 'P' } } }],
    }

    expect(validateGameData(game, 'test-game.yaml')).toBe(game)
    const invalidGame = {
      ...game,
      inputSchemes: [{
        ...game.inputSchemes[0],
        defaultBindings: { default: { BtnX: 1 } },
      }],
    }
    expect(() => validateGameData(invalidGame, 'test-game.yaml')).toThrow('game.inputSchemes[0].defaultBindings.default.BtnX must be a non-empty string')
  })

  it('validates input exercises', () => {
    const validate = (exercise: object, ...others: object[]) => () => validateGameData({ ...VALID_GAME, inputExercises: [{ id: 'qcf-p', name: 'Fireball', input: '236P', ...exercise }, ...others] }, 'test-game.yaml')
    const path = 'game.inputExercises[0]'

    expect(validate({})).not.toThrow()
    expect(validate({
      description: 'Press down first.', reps: 5, stages: { from: 0, to: 0 }, stageGaps: [{}, { min: 6, max: 12 }], holdDurations: 8, chargeDurations: { min: 45 },
      regions: { 4: 'back' }, rotation: [false, { rotations: 2 }], alternatives: ['323'], conditions: { minScore: 70, earlyInputs: 'fail' }, views: ['history'],
    })).not.toThrow()
    expect(validate({ input: '' })).toThrow(`${path}.input must be a non-empty string`)
    for (const input of ['[4]', '[4]LP', '236P>', '> LP', '5', '0P', '236 P', '[5]6P', 'LP+', '[236]']) expect(validate({ input }), input).toThrow(`${path}.input must be a move input`)
    for (const input of ['[4]6P', 'LP > LP > 6LK > HP', '236]P[', '[214LP]', '[LP+MP] + LK', '5LP', '66']) expect(validate({ input }), input).not.toThrow()
    expect(validate({ alternatives: ['66'] })).toThrow(`${path}.alternatives[0] must not be a double tap (66)`)
    for (const alternative of ['', '[4]', '323P', '5']) expect(validate({ alternatives: [alternative] }), alternative).toThrow(`${path}.alternatives[0] must be a motion`)
    expect(validate({ views: ['timeline'] })).toThrow(`${path}.views[0] must be one of controller, history, inspector`)
    expect(validate({ views: ['history', 'history'] })).toThrow(`${path}.views must not repeat a value (history)`)
    expect(validate({ stages: { from: 5, to: 6 } })).toThrow(`${path}.stages must stay within the 1 stages of 236P`)
    expect(validate({ input: 'LP > 66', stages: { from: 1, to: 2 } }), 'a dash has two stages').not.toThrow()
    expect(validate({ id: 'Bad Id' })).toThrow(`${path}.id must use lowercase`)
    expect(validate({ id: 'settings' })).toThrow('must not be a reserved ID (settings)')
    expect(validate({}, { id: 'qcf-p', name: 'Again', input: '236P' })).toThrow('game.inputExercises must not repeat a value (qcf-p)')
    expect(validate({ window: 30 })).toThrow(`${path}.window is not a supported field`)
    expect(validate({ skippedDiagonals: true })).toThrow(`${path}.skippedDiagonals is not a supported field`)
    expect(validate({ conditions: { strict: true } })).toThrow(`${path}.conditions.strict is not a supported field`)
    for (const minScore of [-1, 101, 70.5, 'good']) expect(validate({ conditions: { minScore } }), String(minScore)).toThrow(`${path}.conditions.minScore must be an integer from 0 to 100`)
    expect(validate({ reps: 0 })).toThrow(`${path}.reps must be an integer of at least 1`)
    expect(validate({ stageGaps: [{ minimum: 6 }] })).toThrow(`${path}.stageGaps[0].minimum is not a supported field`)
    expect(validate({ holdDurations: { min: 1.5 } })).toThrow(`${path}.holdDurations.min must be an integer`)
    expect(validate({ stages: { from: 2, to: 1 } })).toThrow(`${path}.stages must have from and to in order`)
    const cancelledMove = { id: 'parry', name: 'Parry', minFrames: 3, activeFrames: 12, maxFrames: 30 }
    expect(validate({ cancelledMove })).not.toThrow()
    expect(validate({ cancelledMove: { ...cancelledMove, maxFrames: 6 } })).toThrow('must have minFrames, activeFrames, and maxFrames in order')
    expect(validate({ holdDurations: 0 })).toThrow('must be an integer of at least 1')
    expect(validate({ chargeDurations: { min: 45, max: 40 } })).toThrow('must have min and max in order')
    expect(validate({ cancelledMove: { ...cancelledMove, maxFrames: undefined } })).toThrow(`${path}.cancelledMove.maxFrames must be an integer of at least 1`)
    const numericMoveId = 236
    for (const id of [numericMoveId, null, undefined]) expect(validate({ cancelledMove: { ...cancelledMove, id } })).toThrow(`${path}.cancelledMove.id must be a non-empty string`)
    expect(() => validateGameData({ ...VALID_GAME, inputDelayFrames: -1 }, 'test-game.yaml')).toThrow('game.inputDelayFrames must be an integer of at least 0')
  })

  it('checks the moves of a character', () => {
    const validate = (...moves: object[]) => () => validateCharacterData({ id: 'guile', name: 'Guile', moves: { classic: moves } }, 'guile.yaml')
    const move = { id: 'lp-sonic-boom', name: 'LP Sonic Boom', inputs: { numpad: '[4]6LP' }, chargeDurations: 45 }
    expect(validate(move)).not.toThrow()
    expect(() => validateCharacterData({ id: 'guile', name: 'Guile', moves: [move] }, 'guile.yaml')).toThrow('character.moves')
    expect(validate(move, move)).toThrow('character.moves.classic must not repeat a value (lp-sonic-boom)')
    expect(validate({ ...move, id: undefined })).toThrow('character.moves.classic[0].id must be a non-empty string')
    expect(validate({ ...move, id: 'LP Sonic Boom' })).toThrow('character.moves.classic[0].id must use lowercase letters, digits, and dashes')
    expect(validate({ ...move, name: '' })).toThrow('character.moves.classic[0].name must be a non-empty string')
    expect(validate({ ...move, inputs: undefined })).toThrow('character.moves.classic[0].inputs must be an object')
    expect(validate({ ...move, inputs: {} })).toThrow('character.moves.classic[0].inputs.numpad must be a non-empty string')
    expect(validate({ ...move, inputs: { numpad: 'boom!' } })).toThrow('character.moves.classic[0].inputs.numpad must be a move input')
    expect(validate({ ...move, chargeDurations: 0 })).toThrow('character.moves.classic[0].chargeDurations must be an integer of at least 1')
    expect(validate({ ...move, damage: 600 })).toThrow('character.moves.classic[0].damage is not a supported field')
  })

  it('keeps digits out of buttons and checks their aliases', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const validate = (fields: object) => () => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, actions: ['LP', 'MP'], ...fields }] }, 'test-game.yaml')

    expect(validate({ buttonAliases: { P: ['LP', 'MP'] } })).not.toThrow()
    expect(validate({ actions: ['1'] })).toThrow('game.inputSchemes[0].actions[0] must contain only letters, because digits are directions')
    expect(validate({ buttonAliases: { P1: ['LP'] } })).toThrow('buttonAliases.P1 must contain only letters')
    expect(validate({ buttonAliases: { LP: ['MP'] } })).toThrow('buttonAliases.LP must not have the name of an action')
    expect(validate({ buttonAliases: { P: ['HP'] } })).toThrow('buttonAliases.P must list action IDs of this input scheme')
    expect(validate({ buttonAliases: { P: ['LP', 'LP'] } })).toThrow('buttonAliases.P must not repeat a value (LP)')
  })

  it('checks the input reader', () => {
    const path = 'game.inputReader'
    const reader = TEST_INPUT_READER
    const validate = (inputReader: unknown) => () => validateGameData({ ...VALID_GAME, inputReader }, 'test-game.yaml')
    expect(validate(reader)).not.toThrow()
    for (const field of Object.keys(reader)) {
      const incomplete = { ...reader }
      Reflect.deleteProperty(incomplete, field)
      expect(validate(incomplete), field).toThrow(`${path}.${field} is required`)
    }
    expect(validate({ ...reader, lateButtonFrames: -1 })).toThrow(`${path}.lateButtonFrames must be an integer of at least 0`)
    expect(validate({ ...reader, skippedDiagonals: false })).toThrow(`${path}.skippedDiagonals is not a supported field`)
  })

  it('checks the moves that win over others', () => {
    const validate = (move: object) => () => validateGameData({ ...VALID_GAME, inputMoves: [move] }, 'test-game.yaml')
    expect(validate({ input: '623P', priority: 1 })).not.toThrow()
    expect(validate({ input: '623P' }), 'its motion has a priority').not.toThrow()
    expect(validate({ input: '[4]6PP', chargeDurations: 45 })).not.toThrow()
    expect(validate({ input: '[4]6PP', chargeDurations: 0 })).toThrow('game.inputMoves[0].chargeDurations must be an integer of at least 1')
    for (const input of ['LP+LP', 'LP+]LP[', '2MK > 236P+P']) expect(validate({ input }), input).toThrow('game.inputMoves[0].input must not repeat a button')
    expect(validate({ input: 'LP > LP' })).not.toThrow()
    expect(validate({ input: '623P', priority: -1 })).toThrow('game.inputMoves[0].priority must be an integer of at least 0')
    expect(validate({ input: '623P', priority: 1, name: 'DP' })).toThrow('game.inputMoves[0].name is not a supported field')
  })

  it('checks how the game reads each motion', () => {
    const validate = (inputMotions: unknown) => () => validateGameData({ ...VALID_GAME, inputMotions }, 'test-game.yaml')
    const forms = [{ steps: '639 213 36', buttons: ['P'], stepGapFrames: [7, 8], priority: 1 }]
    expect(validate({ '[4]6': { stepGapFrames: 9, chargeToButtonFrames: 9 }, 623: { forms, lateButtonFrames: 8, choices: ['623', '[2]8'] }, 66: { doubleTapFrames: 8 }, 6248: { rotation: { maxFrames: 20, directionSets: ['2 4 6 789', '1 3 7 9'], lastTurnDirections: 3 } } })).not.toThrow()
    expect(validate({ 6248: { rotation: { directionSets: ['2, 4'] } } })).toThrow('game.inputMotions.6248.rotation.directionSets[0] must list the directions of each step')
    expect(validate({ '236P': {} })).toThrow('game.inputMotions.236P must be a motion such as 236 or [4]6')
    expect(validate({ 236: { steps: '2 3 6' } })).toThrow('game.inputMotions.236.steps is not a supported field')
    expect(validate({ 236: { forms: [{ steps: '4 2 3 6', sameButtonsAs: '623P' }] } })).toThrow('game.inputMotions.236.forms[0].sameButtonsAs must be a motion such as 236 or [4]6')
    expect(validate({ 236: { forms: [{ steps: '4 2 3 6', sameButtonsAs: 623 }] } }), 'an unquoted motion').toThrow('sameButtonsAs must be a motion such as 236 or [4]6')
    expect(validate({ 6248: { rotation: { directionSets: [2468] } } }), 'an unquoted step').toThrow('directionSets[0] must list the directions of each step')
    const turn = { choices: ['6248', '4268'], rotation: { directionSets: ['2 4 6 789'] } }
    const withGrading = (grading: unknown) => validate({ 6248: { ...turn, grading } })
    const openForward = { choice: '4268', length: { 6: { grader: 'none' } } }
    expect(withGrading([openForward])).not.toThrow()
    expect(withGrading([{ choice: '4268', length: { 2: { perfect: 3, grader: 'default' }, 6: { grader: 'none' } }, motion: { perfect: 20 } }])).not.toThrow()
    expect(withGrading({ 4268: openForward })).toThrow('game.inputMotions.6248.grading must be a non-empty array')
    expect(withGrading([{ length: openForward.length }])).toThrow('game.inputMotions.6248.grading[0].choice')
    expect(withGrading([{ choice: '4268', length: { 9: { grader: 'none' } } }])).toThrow('game.inputMotions.6248.grading[0].length.9 must be a direction between the first and the last one')
    expect(withGrading([{ choice: '4268', length: { 4: { grader: 'none' } } }]), 'the first direction').toThrow('length.4 must be a direction between the first and the last one')
    expect(withGrading([{ choice: '4268', length: { 8: { perfect: 6 } } }]), 'the last direction').toThrow('length.8 must be a direction between the first and the last one')
    expect(withGrading([{ choice: '4268', length: { 6: { max: 3 } } }])).toThrow('grading[0].length.6.max is not a supported field')
    expect(withGrading([{ choice: '4268', length: { 6: { grader: 'strict' } } }])).toThrow('game.inputMotions.6248.grading[0] must reference an existing grader (strict)')
    expect(withGrading([{ choice: '4268', motion: { perfect: 20 } }])).toThrow('grading[0].motion needs a direction with the grader none')
    expect(withGrading([{ ...openForward, motion: { grader: 'default' } }])).toThrow('grading[0].motion.perfect is required')
    expect(withGrading([{ ...openForward, choice: '2684' }])).toThrow('game.inputMotions.6248.grading[0].choice must be one of the choices')
    expect(withGrading([openForward, openForward])).toThrow('game.inputMotions.6248.grading')
    expect(validate({ 6248: { choices: ['4268'], grading: [openForward] } })).toThrow('game.inputMotions.6248.grading needs rotation.directionSets')
    for (const motion of ['5', '55']) expect(validate({ [motion]: {} }), motion).toThrow(`game.inputMotions.${motion} must be a motion`)
    for (const motion of ['22', '66']) expect(validate({ 623: { choices: [motion] } }), motion).toThrow(`game.inputMotions.623.choices[0] must not be a double tap (${motion})`)
    expect(validate({ 236: { forms: [] } })).toThrow('game.inputMotions.236.forms must be a non-empty array')
    expect(validate({ 236: { forms: [{ steps: '2, 3, 6' }] } })).toThrow('game.inputMotions.236.forms[0].steps must list the directions of each step')
    expect(validate({ 236: { forms: [{ steps: '2 3 6', stepGapFrames: [8] }] } })).toThrow('game.inputMotions.236.forms[0].stepGapFrames must have one value for each of its 2 gaps')
  })

  it('checks graders and drills that use them', () => {
    const inputMotions = { 6248: { choices: ['6248', '4268'], rotation: { directionSets: ['2 4 6 789'] }, grading: [{ choice: '4268', length: { 6: { grader: 'none' } } }] } }
    const drill = { id: 'long', name: 'Long', input: '6248P', choices: ['4268'], motion: { perfect: 20, grader: 'long-turn' } }
    const withGrader = (grader: unknown, name = 'long-turn') => () => validateGameData({ ...VALID_GAME, graders: { [name]: grader } }, 'test-game.yaml')
    const withDrill = (changes: object) => () => validateGameData({ ...VALID_GAME, inputMotions, graders: { 'long-turn': { count: 'frames', short: { good: 8 } } }, inputExercises: [{ ...drill, ...changes }] }, 'test-game.yaml')
    expect(withGrader({ count: 'frames', 'near-perfect': 1, good: 4, fair: 7 })).not.toThrow()
    expect(withGrader({ count: 'percent', good: 4 })).toThrow('game.graders.long-turn.count must be one of frames')
    expect(withGrader({ count: 'frames' })).toThrow('game.graders.long-turn must have at least one of near-perfect, good, fair')
    expect(withGrader({ count: 'frames', good: 4, fair: 4 })).toThrow('each larger than the one before')
    expect(withGrader({ count: 'frames', short: { good: 4 }, fair: 4 })).toThrow('game.graders.long-turn.fair is not a supported field')
    expect(withGrader({ count: 'frames', good: 4 }, 'none')).toThrow('game.graders.none must not use the name of a built-in grader')
    expect(withDrill({})).not.toThrow()
    expect(withDrill({ motion: { perfect: 20, grader: 'none' } })).toThrow('game.inputExercises[0].motion.grader must grade the motion')
    expect(withDrill({ motion: { perfect: 20, grader: 'short-turn' } })).toThrow('game.inputExercises[0] must reference an existing grader (short-turn)')
    expect(withDrill({ choices: ['2684'] })).toThrow('game.inputExercises[0].choices must be choices of the motion (2684)')
    expect(withDrill({ choices: ['6248', '4268'] }), '6248 has no direction to hold').toThrow('game.inputExercises[0].motion needs a direction with the grader none')
    expect(withDrill({ choices: [] })).toThrow('game.inputExercises[0].motion needs a motion with choices')
    expect(withDrill({ input: '236P', choices: [] })).toThrow('game.inputExercises[0] needs a motion with rotation.directionSets')
    for (const direction of [4, 8, 9]) expect(withDrill({ length: { [direction]: { perfect: 2 } } }), String(direction)).toThrow(`game.inputExercises[0].length.${direction} must be a direction between the first and the last one`)
    expect(withDrill({ choices: ['6248', '4268'], length: { 6: { grader: 'none' }, 4: { grader: 'none' } } }), 'each choice has one of them').not.toThrow()
    expect(withDrill({ choices: ['4268', '4268'] })).toThrow('game.inputExercises[0].choices')
    expect(() => validateGameData({ ...VALID_GAME, inputMotions, inputExercises: [{ id: 'long', name: 'Long', input: '6248P', choices: [] }] }, 'test-game.yaml')).toThrow('game.inputExercises[0].choices must be a non-empty array')
    expect(() => validateGameData({ ...VALID_GAME, inputMotions: { 6248: { choices: ['[4]268'], rotation: { directionSets: ['2 4 6 789'] } } } }, 'test-game.yaml')).toThrow('must not use charge notation')
    for (const input of ['LP > 6248P', '[6248P]', '6248[P]']) expect(withDrill({ input }), input).not.toThrow()
  })

  it('checks the grading that a drill inherits together with its own', () => {
    const grading = [{ choice: '4268', length: { 6: { grader: 'none' } }, motion: { perfect: 20 } }]
    const inputMotions = { 6248: { choices: ['4268'], rotation: { directionSets: ['2 4 6 789'] }, grading } }
    const withLength = (length: object) => () => validateGameData({ ...VALID_GAME, inputMotions, inputExercises: [{ id: 'turn', name: 'Turn', input: '6248P', length }] }, 'test-game.yaml')
    expect(withLength({ 2: { perfect: 2 } })).not.toThrow()
    expect(withLength({ 6: { perfect: 2 } })).toThrow('game.inputExercises[0].motion needs a direction with the grader none')
  })

  it('checks the order of buttons', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const validate = (buttonPriority: unknown) => () => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, actions: ['LP', 'MP'], buttonPriority }] }, 'test-game.yaml')
    expect(validate([['MP'], ['LP']])).not.toThrow()
    expect(validate(['MP', 'LP'])).toThrow('buttonPriority[0] must be an array of strings')
    expect(validate([['HP']])).toThrow('buttonPriority[0] must list action IDs of this input scheme')
    expect(validate([['MP'], ['LP', 'MP']])).toThrow('buttonPriority[1] must not repeat a button (MP)')
  })

  it('validates the scheme reset action', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const game = (resetAction: unknown) => ({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'RESET'], resetAction }] })
    expect(validateGameData(game('RESET'), 'test-game.yaml')).toMatchObject({ id: 'test-game' })
    expect(() => validateGameData(game(''), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetAction must be a non-empty string')
    expect(() => validateGameData(game('START'), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetAction must reference a bindable action ID')
  })

  it('validates reset shortcuts', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const game = (resetShortcut: unknown) => ({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'FN', 'RESET'], resetAction: 'RESET', resetShortcut }] })
    expect(validateGameData(game({ functionModifier: 'FN', defaultButton: 'BtnShoulderR' }), 'test-game.yaml')).toMatchObject({ id: 'test-game' })
    expect(() => validateGameData(game({ functionModifier: 'FN', extra: true }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.extra is not a supported field')
    expect(() => validateGameData(game({}), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.functionModifier must be a non-empty string')
    expect(() => validateGameData(game({ functionModifier: 'MISSING' }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.functionModifier must reference a bindable action ID')
    expect(() => validateGameData(game({ functionModifier: 'FN', defaultButton: '' }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.defaultButton must be a non-empty string')
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'FN'], resetShortcut: { functionModifier: 'FN' } }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut requires resetAction')
  })

  it('accepts translations of the texts that a game has', () => {
    const inputSchemes = [{ ...VALID_GAME.inputSchemes[0], bindableActions: ['P', { id: 'RESET', label: 'Reset position', bindingLabel: 'Reset' }, { id: 'PK', label: 'P+K', labelActions: ['P', 'K'] }] }]
    const validateRussian = (ru: unknown, locale = 'ru') => () => validateGameData({ ...VALID_GAME, inputSchemes, translations: { [locale]: ru } }, 'test-game.yaml')

    expect(validateRussian({ description: 'Игра', directions: { f: 'Вперёд' }, schemes: { default: 'Обычная' }, actions: { RESET: { label: 'Сброс позиции', bindingLabel: 'Сброс' } } })).not.toThrow()
    expect(validateRussian({}, 'xx')).toThrow('game.translations.xx must be one of en, ru')
    expect(validateRussian({ title: 'Игра' })).toThrow('game.translations.ru.title is not a supported field')
    expect(validateRussian({ description: '' })).toThrow('game.translations.ru.description must be a non-empty string')
    expect(validateRussian({ directions: { x: 'Вперёд' } })).toThrow('game.translations.ru.directions.x must reference an existing ID')
    expect(validateRussian({ exercises: { dash: { name: 'Рывок' } } })).toThrow('game.translations.ru.exercises.dash must reference an existing ID')
    expect(validateRussian({ actions: { PK: { label: 'Бросок' } } }), 'label parts belong to buttons').toThrow('game.translations.ru.actions.PK.label is not a supported field')
    expect(validateRussian({ actions: { RESET: { bindingLabel: 'P' } } })).toThrow('game.translations.ru.actions[1] must have a unique effective binding label (P)')
  })

  it('checks the translated names of a character and its moves', () => {
    const moves = { classic: [{ id: 'sonic-boom', name: 'Sonic Boom', inputs: { numpad: '[4]6P' } }] }
    const validateRussian = (ru: unknown) => () => validateCharacterData({ id: 'guile', name: 'Guile', moves, translations: { ru } }, 'guile.yaml')

    expect(validateRussian({ name: 'Гайл', moves: { 'sonic-boom': 'Соник Бум' } })).not.toThrow()
    expect(validateRussian({ moves: { 'flash-kick': 'Удар' } })).toThrow('character.translations.ru.moves.flash-kick must reference an existing ID')
    expect(validateRussian({ title: 'Гайл' })).toThrow('character.translations.ru.title is not a supported field')
  })

  it('accepts only move names in the translation file of a character', () => {
    const character = { moves: { classic: [{ id: 'sonic-boom' }] } }
    const validateFile = (ru: unknown) => () => validateMoveTranslation(ru, character, 'ru', 'guile.yaml')

    expect(validateFile({ moves: { 'sonic-boom': 'Соник Бум' } })).not.toThrow()
    expect(validateFile({ name: 'Гайл' })).toThrow('character.translations.ru.name is not a supported field')
  })

  it('accepts a translated option only under its own macro', () => {
    const configurableMacros = ['PP', 'KK'].map((id) => ({ id, options: [{ id: `${id}-option`, label: 'Both', actions: ['P'] }] }))
    const validateOptions = (options: unknown) => () => validateGameData({
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], configurableMacros }],
      translations: { ru: { macros: { PP: { options } } } },
    }, 'test-game.yaml')

    expect(validateOptions({ 'PP-option': 'Обе' })).not.toThrow()
    expect(validateOptions({ 'KK-option': 'Обе' })).toThrow('game.translations.ru.macros.PP.options.KK-option must reference an existing ID')
  })
})
