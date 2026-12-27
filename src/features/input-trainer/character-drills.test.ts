import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { parse } from 'yaml'
import { getReadableMoves } from './character-moves'
import { DRILL_SIDES, resolveDrillOptions, type DrillSearch } from './drill-options'
import { getAttemptFeedback, getAttemptReview, getLiveFeedback } from './drill-feedback'
import { createDrill } from './drill-session'
import { findExercise, getCharacterChoices, getDrillMessage, getExerciseDescription, getPracticeSchemes, getTrainerExercises, isExerciseAvailable } from './exercises'
import { resolveTrainerSettings } from './trainer-settings'
import { createFrameInputSource, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'
import { DEFAULT_COUNTDOWN_FRAMES, DEFAULT_TIMEOUT_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import { toSchemeId, type Character, type CharacterMove, type InputScheme } from '@/features/training/types'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { getCharacters, getGame, getPracticeGame, SF6_GAME_ID } from '@tests/games'

const SF6 = getPracticeGame(SF6_GAME_ID)
const ALL_CHARACTER_FILES = import.meta.glob<string>('../../../data/games/*/characters/*.yaml', { eager: true, query: '?raw', import: 'default' })
const CHARACTER_PATH_PATTERN = /\/([^/]+)\/characters\/[^/]+$/
const CHARACTERS = getCharacters(SF6)
const [CLASSIC] = SF6.inputSchemes as [InputScheme]
const OTHER: InputScheme = { ...CLASSIC, id: toSchemeId('other'), name: 'Other', actions: ['A', 'B'], buttonAliases: { P: ['A', 'B'] } }
const EXERCISES = getTrainerExercises(SF6, CHARACTERS, CLASSIC)
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, CLASSIC)
const COUNTDOWN = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_COUNTDOWN_FRAMES} `

function toMoves(...inputs: string[]): CharacterMove[] {
  return inputs.map((numpad) => ({ id: numpad, name: numpad, inputs: { numpad } }))
}

function startDrill(exerciseId: string, search: DrillSearch = {}, exercises = EXERCISES) {
  const exercise = exercises.find(({ id }) => id === exerciseId)!
  const options = resolveDrillOptions({ reps: 3, ...search }, resolveTrainerSettings({ inputDelayFrames: 0 }, SF6), exercise)
  const drill = createDrill({ exercise, scheme: CLASSIC, game: SF6, options })
  const session = drill.createSession()
  const toInput = createFrameInputSource()
  const context = { i18n: DEFAULT_I18N, drill, notation: NOTATION }
  return {
    drill,
    run(frames: string) {
      for (const frame of parseFrames(frames)) session.step(toInput(frame, DRILL_SIDES[options.side].facing))
      return session.getSnapshot()
    },
    getFeedback: () => getAttemptFeedback(session.getSnapshot().attempts.at(-1)!.result, context),
    getReview: () => getAttemptReview(session.getSnapshot().attempts.at(-1)!.result, context),
    getLiveHint: () => getLiveFeedback(session.getSnapshot().report, context),
  }
}

describe('character moves', () => {
  it('are listed for schemes of their game, with buttons that the scheme has', () => {
    for (const [path, source] of Object.entries(ALL_CHARACTER_FILES)) {
      const game = getGame(CHARACTER_PATH_PATTERN.exec(path)![1]!)
      for (const [schemeId, moves] of Object.entries((parse(source) as Character).moves ?? {})) {
        const scheme = game.inputSchemes?.find(({ id }) => id === schemeId)
        expect(scheme, `${path} ${schemeId}`).toBeDefined()
        for (const { inputs } of moves) expect(isExerciseAvailable({ input: inputs.numpad }, scheme!), `${path} ${inputs.numpad}`).toBe(true)
      }
    }
  })
})

describe('character drills', () => {
  it('are the general drills whose inputs the character has', () => {
    const getDrills = (characterId: string) => EXERCISES.filter(({ character }) => character?.id === characterId).map(({ id, name }) => [id, name])
    expect(getDrills('ryu')).toEqual([
      ['ryu-qcf-p', 'Hadoken'],
      ['ryu-qcb-p', 'Hashogeki'],
      ['ryu-qcf-k', 'High Blade Kick'],
      ['ryu-qcb-k', 'Tatsumaki Senpukyaku'],
      ['ryu-dp-p', 'Shoryuken'],
      ['ryu-qcf-pp', 'OD Hadoken'],
      ['ryu-double-qcf-p', 'Shinku Hadoken'],
      ['ryu-double-qcb-p', 'Shin Hashogeki'],
      ['ryu-down-down-p', 'Denjin Charge'],
      ['ryu-dash', 'Forward dash'],
      ['ryu-back-dash', 'Back dash'],
      ['ryu-drive-rush', 'Drive Rush'],
    ])
    expect(getDrills('guile').map(([, name]) => name)).toEqual(['Sonic Blade', 'Sonic Boom', 'Somersault Kick', 'Solid Puncher', 'Forward dash', 'Back dash', 'Drive Rush'])
    expect(getDrills('ken'), 'has no moves yet').toEqual([])
    expect(new Set(EXERCISES.map(({ id }) => id)).size).toBe(EXERCISES.length)
  })

  it('follow the moves that the character has in the scheme', () => {
    const moves = {
      classic: toMoves('236LP', '236MP', '236HP', '214LK', '214MK', '214HK'),
      other: toMoves('236A', '236B', '214P'),
    }
    const getInputs = (scheme: InputScheme) => getTrainerExercises(SF6, [{ id: 'test', name: 'Test', moves }], scheme)
      .filter((exercise) => exercise.character && isExerciseAvailable(exercise, scheme))
      .map(({ id, input }) => [id, input])
    const shared = [['test-dash', '66'], ['test-back-dash', '44']]
    expect(getInputs(CLASSIC)).toEqual([['test-qcf-p', '236P'], ['test-qcb-k', '214K'], ...shared, ['test-drive-rush', '66MP+MK']])
    expect(getInputs(OTHER)).toEqual([['test-qcf-p', '236P'], ['test-qcb-p', '214P'], ...shared])
  })

  it('do not exist in a scheme without moves', () => {
    const exercises = getTrainerExercises(SF6, CHARACTERS, OTHER)
    expect(exercises.filter(({ character }) => character)).toEqual([])
    expect(findExercise(exercises, SF6, OTHER, 'qcf-p', DEFAULT_I18N).exercise?.input, 'the general drill stays').toBe('236P')
    expect(findExercise(exercises, SF6, OTHER, 'ryu-qcf-p', DEFAULT_I18N).error).toBe('SF6 has no such exercise for Other.')
  })

  it('are practiced only with Classic for now', () => {
    expect(getPracticeSchemes(SF6).map(({ id }) => id)).toEqual(['classic'])
  })

  it('offers the characters that have a drill', () => {
    const getLabels = (exerciseId: string, exercises = EXERCISES) => getCharacterChoices(exercises, exercises.find(({ id }) => id === exerciseId)!, 'Any').map(({ label }) => label)
    const charge = [{ id: 'charge-back-p', label: 'Any' }, { id: 'guile-charge-back-p', label: 'Guile' }]
    for (const { id } of charge) expect(getCharacterChoices(EXERCISES, EXERCISES.find((exercise) => exercise.id === id)!, 'Any')).toEqual(charge)
    expect(getLabels('dash')).toEqual(['Any', 'Guile', 'Ryu'])
    expect(getLabels('ryu-down-down-p')).toEqual(['Any', 'Ryu'])
    expect(getLabels('rotation-p')).toEqual(['Any'])

    const strict = { id: 'strict-dash', name: 'Strict dash', input: '66' }
    expect(getLabels('strict-dash', getTrainerExercises({ ...SF6, inputExercises: [...SF6.inputExercises!, strict] }, CHARACTERS, CLASSIC)), 'the same input in another drill').toEqual(['Any', 'Guile', 'Ryu'])
  })

  it('keep the charge time of the game when the move names none', () => {
    const moves = [{ id: 'boom', name: 'Boom', inputs: { numpad: '[4]6P' } }]
    expect(getReadableMoves(moves, SF6, CLASSIC).find(({ input }) => input === '[4]6P')?.chargeDurations).toBe(45)
  })

  it('take the charge time from the move', () => {
    const character = { id: 'test', name: 'Test', moves: { classic: [{ id: 'boom', name: 'Boom', inputs: { numpad: '[4]6P' }, chargeDurations: 50 }] } }
    const drill = getTrainerExercises(SF6, [character], CLASSIC).find(({ id }) => id === 'test-charge-back-p')!
    expect(drill.chargeDurations).toBe(50)
    expect(getExerciseDescription(drill, DEFAULT_I18N)).toBe('Hold any back direction, then press forward and punch. The charge takes 50 frames.')
    expect(getExerciseDescription(EXERCISES.find(({ id }) => id === 'charge-back-p')!, DEFAULT_I18N)).toContain('The charge takes 45 frames here, and differs by character.')
  })

  it('succeed with the plain input among all moves of the character', () => {
    const inputs: Record<string, string> = {
      'ryu-qcf-p': '2 3 6+LP', 'ryu-qcb-p': '2 1 4+LP', 'ryu-qcf-k': '2 3 6+LK', 'ryu-qcb-k': '2 1 4+LK', 'ryu-dp-p': '6 2 3+LP', 'ryu-qcf-pp': '2 3 6+LP+MP',
      'ryu-double-qcf-p': '2 3 6 2 3 6+LP', 'ryu-double-qcb-p': '2 1 4 2 1 4+LP', 'ryu-down-down-p': '2 5 2+LP', 'ryu-dash': '6 5 6', 'ryu-drive-rush': '5+MP+MK 6 5 6',
      'guile-qcb-p': '2 1 4+LP', 'guile-charge-back-p': '4*45 6+LP', 'guile-charge-down-k': '2*45 8+LK', 'guile-double-qcb-p': '2 1 4 2 1 4+LP', 'guile-back-dash': '4 5 4',
    }
    for (const [id, frames] of Object.entries(inputs)) expect(startDrill(id).run(`${COUNTDOWN}${frames} 5*8`).successes, id).toBe(1)
  })

  it('read the strengths of a move as one, with the priorities of the game', () => {
    const getMoves = (characterId: string) => getReadableMoves(CHARACTERS.find(({ id }) => id === characterId)!.moves!.classic, SF6, CLASSIC).filter(({ isShared }) => !isShared)
    expect(getMoves('ryu').map(({ input }) => input)).toEqual(['22P', '236P', '236PP', '623P', '623PP', '214K', '214KK', '236K', '236KK', '214P', '214PP', '236236P', '214214P', '236236K'])
    expect(getMoves('guile').map(({ input }) => input)).toEqual(['[4]6P', '[4]6PP', '[2]8K', '[2]8KK', '214P', '214PP', '[4]646P', '214214P', '[4]646K'])
    expect(getMoves('ryu').find(({ input }) => input === '214PP')?.priority).toBe(9)
    expect(getMoves('guile').find(({ input }) => input === '[2]8K')?.chargeDurations).toBe(45)
  })

  it('keep a strength apart when the move does not have all of them', () => {
    expect(getReadableMoves(toMoves('236LP', '236HP', 'LP+LK'), {}, CLASSIC).map(({ input }) => input)).toEqual(['236LP', '236HP', 'LP+LK'])
  })

  it('name the other move of the character that came out', () => {
    const getTitle = (exerciseId: string, frames: string) => {
      const drill = startDrill(exerciseId)
      drill.run(`${COUNTDOWN}${frames} 5*8`)
      return drill.getFeedback().title
    }
    expect(getTitle('ryu-qcf-p', '2 1 4+LP')).toBe('You got 214P')
    expect(getTitle('ryu-qcf-p', '2 1 4+LP+MP')).toBe('You got 214PP')
    expect(getTitle('ryu-qcf-p', '2 1 4+LK')).toBe('You got 214K')
    expect(getTitle('guile-charge-back-p', '4*45 6+LP+MP')).toBe('You got [4]6PP')
    expect(getTitle('guile-charge-back-p', '4*45 6 4 6+LP')).toBe('You got [4]646P')
    expect(getTitle('guile-charge-back-p', '2*45 8+LK')).toBe('You got [2]8K')
    expect(getTitle('guile-charge-down-k', '4*44 6+LP'), 'one frame short').not.toBe('You got [4]6P')
  })

  it('can be created in every scheme that has their buttons', () => {
    for (const exercise of EXERCISES) {
      for (const scheme of SF6.inputSchemes!.filter((candidate) => isExerciseAvailable(exercise, candidate))) {
        const options = resolveDrillOptions({}, resolveTrainerSettings(undefined, SF6), exercise)
        expect(() => createDrill({ exercise, scheme, game: SF6, options }), `${exercise.id} ${scheme.id}`).not.toThrow()
      }
    }
  })

  it('reads only the moves that the character has', () => {
    const throughFireball = '1*45 2 3 6+LP 5-LP*8'
    expect(startDrill('guile-charge-back-p').run(COUNTDOWN + throughFireball).successes).toBe(1)
    expect(startDrill('charge-back-p').run(COUNTDOWN + throughFireball).successes).toBe(0)
  })
})

describe('two buttons in a drill that asks for one', () => {
  const getTitle = (exerciseId: string, frames: string) => {
    const drill = startDrill(exerciseId)
    drill.run(`${COUNTDOWN}${frames} 5*8`)
    return drill.getFeedback().title
  }

  it('give the OD move, whichever pair is pressed', () => {
    const drills = [
      ['qcf-p', '2 3 6', '236PP'], ['qcb-p', '2 1 4', '214PP'], ['qcf-k', '2 3 6', '236KK'], ['qcb-k', '2 1 4', '214KK'], ['dp-p', '6 2 3', '623PP'],
      ['hcb-p', '6 3 2 1 4', '63214PP'], ['down-down-p', '2 5 2', '22PP'], ['rotation-p', '6 2 4 8', '6248PP'],
      ['charge-back-p', '4*45 6', '[4]6PP'], ['charge-down-k', '2*45 8', '[2]8KK'], ['ryu-qcb-p', '2 1 4', '214PP'], ['guile-charge-back-p', '4*45 6', '[4]6PP'],
    ] as const
    for (const [id, directions, odMove] of drills) {
      const pairs = odMove.endsWith('P') ? ['LP+MP', 'LP+HP', 'MP+HP'] : ['LK+MK', 'LK+HK', 'MK+HK']
      for (const pair of pairs) expect(getTitle(id, `${directions}+${pair}`), `${id} ${pair}`).toBe(`You got ${odMove}`)
    }
  })

  it('give the normal move to a character without the OD move', () => {
    const inputs = { '22P': '2 5 2', '214P': '2 1 4', '623P': '6 2 3', '[4]6P': '4*45 6' }
    const exercises = getTrainerExercises(SF6, [{ id: 'no-od', name: 'No OD', moves: { classic: toMoves(...Object.keys(inputs)) } }], CLASSIC)
    for (const [input, directions] of Object.entries(inputs)) {
      const exercise = exercises.find(({ character, input: other }) => character && other === input)!
      for (const buttons of ['LP+MP', 'LP+HP', 'MP+HP', 'LP+MP+HP']) expect(startDrill(exercise.id, {}, exercises).run(`${COUNTDOWN}${directions}+${buttons} 5*8`).successes, `${input} ${buttons}`).toBe(1)
    }
    for (const buttons of ['LP+MP', 'LP+MP+HP']) expect(startDrill('ryu-down-down-p').run(`${COUNTDOWN}2 5 2+${buttons} 5*8`).successes, `Denjin Charge ${buttons}`).toBe(1)
  })

  it('give the throw or the special to a character without the kick version', () => {
    const moves = { classic: toMoves('236LP', '236MP', '236HP', '236PP') }
    const play = (buttons: string) => {
      const drill = startDrill('no-kick-qcf-p', {}, getTrainerExercises(SF6, [{ id: 'no-kick', name: 'No kick', moves }], CLASSIC))
      const { successes } = drill.run(`${COUNTDOWN}2 3 6+${buttons} 5*8`)
      return successes === 1 ? '236P' : drill.getFeedback().title
    }
    expect(play('LP+LK')).toBe('You got LP+LK')
    expect(play('LP+MK')).toBe('236P')
    expect(getTitle('ryu-qcf-p', '2 3 6+LP+MK'), 'the stronger button decides between two specials').toBe('You got 236K')
  })

  it('give the special of the stronger button, unless only the other one can use a half circle', () => {
    const play = (frames: string) => {
      const drill = startDrill('ryu-qcf-k')
      const { successes } = drill.run(`${COUNTDOWN}${frames} 5*8`)
      return successes === 1 ? highBladeKick : drill.getFeedback().title.replace('You got ', '')
    }
    const highBladeKick = '236K'
    const inputs: Record<string, string> = {
      '2 3 6+LP+MK': highBladeKick,
      '2 3 6+LP 6+MK': '236P',
      '4 1 3 6+LP+MK': '236P',
      '4 2 3 6+LP+MK': '236P',
      '4 1 2 3 6+LP+MK': '236P',
      '4 5*11 2 3 6+LP+MK': '236P',
      '4 5*12 2 3 6+LP+MK': highBladeKick,
      '4 2 3 6+MK': highBladeKick,
    }
    for (const [frames, move] of Object.entries(inputs)) expect(play(frames), frames).toBe(move)
  })

  it('take the button type of the half circle forms from the 623 of the character', () => {
    const create = (id: string, inputs: string[]) => ({ id, name: id, moves: { classic: toMoves(...inputs) } })
    const exercises = getTrainerExercises(SF6, [create('kick', ['236P', '236K', '623K']), create('none', ['236P', '236K'])], CLASSIC)
    const succeeds = (id: string, frames: string) => startDrill(id, {}, exercises).run(`${COUNTDOWN}${frames} 5*8`).successes === 1
    expect(succeeds('kick-qcf-k', '4 2 3 6+MP+LK')).toBe(true)
    expect(succeeds('kick-qcf-k', '4 1 3 6+LK')).toBe(true)
    expect(succeeds('kick-qcf-p', '4 1 3 6+LP')).toBe(false)
    expect(succeeds('none-qcf-p', '4 1 3 6+LP')).toBe(false)
    expect(succeeds('none-qcf-p', '4 2 3 6+LP')).toBe(true)
  })

  it('name the normal move when it is the wrong one and has no OD version', () => {
    const moves = { classic: toMoves('236P', '623P') }
    const drill = startDrill('no-od-qcf-p', {}, getTrainerExercises(SF6, [{ id: 'no-od', name: 'No OD', moves }], CLASSIC))
    drill.run(`${COUNTDOWN}6 2 3 6+LP+MP 5*8`)
    expect(drill.getFeedback().title).toBe('You got 623P')
  })
})

describe('the countdown', () => {
  const WAIT_FOR_GO_CUE = 'Wait for “Go!” before starting.'
  const PRESS_LP_WITH_FORWARD_CUE = 'Press LP as you reach 6.'
  const ONE_FRAME_BEFORE_GO = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_COUNTDOWN_FRAMES - 1}`
  const WAIT_THROUGH_COUNTDOWN_AND_TIMEOUT = DEFAULT_COUNTDOWN_FRAMES + DEFAULT_TIMEOUT_FRAMES

  it('says when a failed attempt began before “Go!”', () => {
    const early = expect.stringMatching(/^You started before “Go!”/)
    const getReview = (exerciseId: string, frames: string) => {
      const drill = startDrill(exerciseId)
      drill.run(frames)
      return drill.getReview()
    }
    expect(getReview('dp-p', `${ONE_FRAME_BEFORE_GO} 6 2 3+LP 5-LP*8`)).toMatchObject({ badge: { reason: early, cue: WAIT_FOR_GO_CUE }, details: ['Complete the 623 motion before pressing LP.'] })
    expect(getReview('dp-p', `5*50 6 2 3+LP 5-LP*${WAIT_THROUGH_COUNTDOWN_AND_TIMEOUT}`)).toMatchObject({ badge: { reason: early }, details: [] })
    expect(getReview('charge-back-p', '5*30 4*45 6+LP 5-LP*8')).toMatchObject({ badge: { reason: early }, details: ['The hold lasted 15 frames, which is 30 frames too short. Hold 4 longer.'] })
    expect(getReview('charge-back-p', '5*30 4*75 6+LP 5-LP*8').details, 'a success needs no hint').not.toContainEqual(early)
    expect(getReview('dp-p', `${COUNTDOWN}5+LP 5-LP*8`).details).not.toContainEqual(early)
  })

  it.each([
    ['a motion whose first direction came early', 'qcf-p', `${ONE_FRAME_BEFORE_GO} 2 3 6+LP 5-LP*8`],
    ['a dragon punch whose 6 and 2 came early', 'dp-p', '5*54 6*3 2*3 3*2 6+LP 5-LP*8'],
    ['a dragon punch whose 6 came early', 'dp-p', '5*57 6*3 2*2 3*2 6+LP 5-LP*8'],
    ['a charge released before “Go!”', 'charge-back-p', '5*10 4*50 6+LP 5-LP*8'],
    ['the first tap of a dash', 'dash', `5*58 6 5 6 ${NEUTRAL_NUMPAD_DIRECTION}*${WAIT_THROUGH_COUNTDOWN_AND_TIMEOUT}`],
  ])('blames the early start for %s', (_, exerciseId, frames) => {
    const drill = startDrill(exerciseId)
    drill.run(frames)
    expect(drill.getReview().badge.cue).toBe(WAIT_FOR_GO_CUE)
  })

  it.each([
    ['an unrelated button', 'qcf-p', '5*40 5+LK 5-LK*19 2 3 6*14 6+LP 5-LP*8', PRESS_LP_WITH_FORWARD_CUE],
    ['an unrelated direction', 'qcf-p', '5*40 6*3 5*17 2 3 6*14 6+LP 5-LP*8', PRESS_LP_WITH_FORWARD_CUE],
    ['the first direction, held into a complete motion', 'qcf-p', '5*40 2*22 3 6*14 6+LP 5-LP*8', PRESS_LP_WITH_FORWARD_CUE],
    ['a direction that is not the missing one', 'qcf-p', '5*40 6*3 5*17 3 6+LP 5-LP*8', 'Include 2.'],
    ['the skipped direction in an earlier motion', 'qcf-p', '5*40 2*3 3*3 5*14 2*2 6+LP 5-LP*8', 'Include 3.'],
    ['the first direction, held into a skip', 'qcf-p', '5*40 2*22 6+LP 5-LP*8', 'Include 3.'],
    ['an unrelated button before a short charge', 'charge-back-p', '5*40 5+LK 5-LK*19 4*15 6+LP 5-LP*8', 'Hold 4 longer.'],
  ])('keeps the real cause after %s before “Go!”', (_, exerciseId, frames, cue) => {
    const drill = startDrill(exerciseId)
    drill.run(frames)
    const { badge, details } = drill.getReview()
    expect(badge.cue).toBe(cue)
    expect(details).toContain('You started before “Go!”, and only what comes after it counts.')
  })
})

describe('chosen buttons', () => {
  const play = (search: DrillSearch, frames: string) => {
    const drill = startDrill('ryu-dp-p', { reps: 1, ...search })
    const { successes } = drill.run(`${COUNTDOWN}${frames} 5*8`)
    return { successes, reason: drill.getFeedback().reason }
  }

  it('count alone or together, and name another one that worked', () => {
    expect(play({ buttons: ['LP'] }, '6 2 3+LP').successes).toBe(1)
    expect(play({ buttons: ['LP', 'HP'] }, '6 2 3+HP').successes).toBe(1)
    expect(play({ buttons: ['LP', 'HP'] }, '6 2 3+MP')).toEqual({ successes: 0, reason: 'The move came out with MP. This drill counts only LP or HP.' })
    expect(play({ buttons: ['LK'] }, '6 2 3+MP').successes, 'ignores a button that the input does not have').toBe(1)
  })

  it('combine with chosen inputs', () => {
    const search = { inputs: ['623'], buttons: ['LP'] }
    expect(play(search, '6 2 3+LP').successes).toBe(1)
    expect(play(search, '6 2 3+MP').reason).toBe('The move came out with MP. This drill counts only LP.')
    expect(play(search, '3 2 3+LP').reason).toBe('The move came out with 323. This drill counts only 623.')
    expect(NOTATION.formatStages(startDrill('ryu-dp-p', search).drill.goal)).toEqual(['623LP'])
    expect(getDrillMessage({}, DEFAULT_I18N, '623', 'LP')).toMatch(/^Only 623 with LP counts\./)
  })
})
