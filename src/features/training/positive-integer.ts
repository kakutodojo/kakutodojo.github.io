const MINIMUM_POSITIVE_INTEGER = 1
const DECIMAL_RADIX = 10

export function getPositiveInteger(value: string) {
  return Math.max(MINIMUM_POSITIVE_INTEGER, Number.parseInt(value, DECIMAL_RADIX) || MINIMUM_POSITIVE_INTEGER)
}
