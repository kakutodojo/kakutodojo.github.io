export function requestPlaybackDownload(gameId: string, playback: string, promptText: string) {
  const fileName = window.prompt(promptText, `${gameId}-training`)
  if (fileName === null) return

  const file = new Blob([playback], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `${fileName.trim().replace(/\.txt$/i, '') || 'dojo-training'}.txt`
  link.click()
  URL.revokeObjectURL(url)
}
