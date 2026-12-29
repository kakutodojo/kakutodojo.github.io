export function saveChoice(save: () => void) {
  try {
    save()
  } catch (error) {
    // State updates before storage.
    console.error(error)
  }
}
