import type { CharacterMove, Game, InputMove, InputScheme } from '@/features/training/types'

const SINGLE_BUTTON_INPUT_PATTERN = /^(.*\d)([A-Za-z]+)$/

export type MoveSource = Pick<Game, 'inputMoves' | 'inputMotions'>
type ButtonNames = Pick<InputScheme, 'buttonAliases'>
type ReadableMove = InputMove & Partial<Pick<CharacterMove, 'name'>>

function mergeStrengths({ name, inputs: { numpad } }: CharacterMove, listed: ReadonlySet<string>, { buttonAliases = {} }: ButtonNames): Pick<CharacterMove, 'name'> & Pick<InputMove, 'input'> {
  const [, motion, button] = SINGLE_BUTTON_INPUT_PATTERN.exec(numpad) ?? []
  if (motion === undefined || button === undefined) return { name, input: numpad }
  const alias = Object.entries(buttonAliases)
    .find(([, buttons]) => buttons.includes(button) && buttons.every((strength) => listed.has(motion + strength)))
  if (!alias) return { name, input: numpad }
  const strengthPrefix = `${button} `
  return { name: name.startsWith(strengthPrefix) ? name.slice(strengthPrefix.length) : name, input: motion + alias[0] }
}

export function getReadableMotions(moves: readonly CharacterMove[] | undefined, game: MoveSource, scheme: ButtonNames): Game['inputMotions'] {
  const { inputMotions } = game
  if (!moves || !inputMotions) return inputMotions
  const own = getReadableMoves(moves, game, scheme).flatMap(({ input }) => {
    const [, motion, button] = SINGLE_BUTTON_INPUT_PATTERN.exec(input) ?? []
    return motion === undefined || button === undefined ? [] : [{ motion, button }]
  })
  const getButtons = (motion: string) => own.filter((move) => move.motion === motion).map(({ button }) => button)
  return Object.fromEntries(Object.entries(inputMotions).map(([motion, rule]) => [motion, {
    ...rule,
    forms: rule.forms?.map((form) => form.sameButtonsAs === undefined ? form : { ...form, buttons: getButtons(form.sameButtonsAs) }),
  }]))
}

export function getReadableMoves(moves: readonly CharacterMove[] | undefined, game: MoveSource, scheme: ButtonNames): readonly ReadableMove[] {
  const { inputMoves = [] } = game
  if (!moves) return inputMoves
  const listed = new Set(moves.map(({ inputs }) => inputs.numpad))
  const rules = new Map(inputMoves.map((move) => [move.input, move]))
  const own = new Map(moves.map((move) => {
    const merged = mergeStrengths(move, listed, scheme)
    const rule = rules.get(merged.input)
    return [merged.input, { ...rule, ...merged, chargeDurations: move.chargeDurations ?? rule?.chargeDurations }]
  }))
  return [...own.values(), ...inputMoves.filter(({ input, isShared }) => isShared && !own.has(input))]
}
