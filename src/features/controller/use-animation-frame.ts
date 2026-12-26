import { useEffect } from 'react'

export function useAnimationFrame(onFrame: (nowMs: number) => void) {
  useEffect(() => {
    let request = 0
    const run = (nowMs: number) => {
      onFrame(nowMs)
      request = requestAnimationFrame(run)
    }
    request = requestAnimationFrame(run)
    return () => cancelAnimationFrame(request)
  }, [onFrame])
}
