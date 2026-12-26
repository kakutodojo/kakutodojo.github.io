export type SearchOption = { id: string; label: string }

function normalize(text: string): string {
  return text.normalize('NFD').toLowerCase().replaceAll(/[^a-z\d]/g, '')
}

export function searchOptions(options: readonly SearchOption[], query: string): SearchOption[] {
  const searched = normalize(query)
  return options.filter(({ label }) => normalize(label).includes(searched))
}
