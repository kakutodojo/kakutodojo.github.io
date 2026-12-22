type ReaderData = Record<string, unknown>

export function mergeReaderData(
  first: ReaderData | undefined,
  second: ReaderData | undefined,
): ReaderData | undefined {
  if (!first) return second
  if (!second) return first
  return { ...first, ...second }
}
