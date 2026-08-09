export function omitRecordKey<Value>(record: Record<string, Value>, key: string) {
  return Object.fromEntries(Object.entries(record).filter(([entryKey]) => entryKey !== key)) as Record<string, Value>
}
