export const MOVE_INPUT_CHAIN_SEPARATOR: '>'
export const MOTION_STEP_SEPARATOR: ' '
export const MOTION_STEPS_PATTERN: RegExp
export const MOTION_PATTERN: RegExp
export const DOUBLE_TAP_COUNT: number
export function getWrittenMotion(input: string): string | undefined
export function getMiddleDirections(motion: string): string
export function countMoveInputStages(input: string): number | undefined
