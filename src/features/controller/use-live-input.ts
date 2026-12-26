import { useCallback, useState } from 'react'
import type { InputRecorder } from './input-recorder'
import { useAnimationFrame } from './use-animation-frame'

type LiveInputOptions = {
  recorder: InputRecorder
  pollDevices: (timeMs: number) => void
}

export function useLiveInput({ recorder, pollDevices }: LiveInputOptions) {
  const [liveInput, setLiveInput] = useState(() => recorder.getLiveInput())
  useAnimationFrame(useCallback((nowMs) => {
    pollDevices(nowMs)
    // Drain edges so they can’t accumulate outside a session.
    recorder.sample(nowMs)
    setLiveInput(recorder.getLiveInput())
  }, [pollDevices, recorder]))
  return liveInput
}
