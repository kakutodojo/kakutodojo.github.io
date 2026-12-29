import { useCallback, useEffect, useRef, useState } from 'react'
import type { SessionInputFrame } from '@/engine/loading/session-input'
import { createFrameClock } from './frame-clock'
import type { InputRecorder, LiveInput } from './input-recorder'
import { useAnimationFrame } from './use-animation-frame'

export const SESSION_STATUS = {
  IDLE: 'idle',
  RUNNING: 'running',
  FINISHED: 'finished',
  STOPPED: 'stopped',
} as const

export type SessionStatus = typeof SESSION_STATUS[keyof typeof SESSION_STATUS]

export type LiveSession<TSnapshot> = {
  step: (input: SessionInputFrame) => void
  stop: () => void
  getSnapshot: () => TSnapshot
  isFinished: () => boolean
  isAwaitingRelease: () => boolean
}

type InputSessionOptions<TSnapshot> = {
  recorder: InputRecorder
  pollDevices: (timeMs: number) => void
  createSession: () => LiveSession<TSnapshot>
}

type InputSession<TSnapshot> = {
  snapshot: TSnapshot
  liveInput: LiveInput
  status: SessionStatus
  start: (createRun?: () => LiveSession<TSnapshot>) => void
  stop: () => void
}

export function useInputSession<TSnapshot>({ recorder, pollDevices, createSession }: InputSessionOptions<TSnapshot>): InputSession<TSnapshot> {
  const session = useRef<LiveSession<TSnapshot> | undefined>(undefined)
  const [snapshot, setSnapshot] = useState(() => createSession().getSnapshot())
  const [liveInput, setLiveInput] = useState(() => recorder.getLiveInput())
  const [status, setStatus] = useState<SessionStatus>(SESSION_STATUS.IDLE)
  const [clock] = useState(() => createFrameClock())
  const shownSession = useRef(createSession)

  const reset = useCallback((nextStatus: SessionStatus, createRun = createSession) => {
    const next = createRun()
    session.current = nextStatus === SESSION_STATUS.RUNNING ? next : undefined
    setSnapshot(next.getSnapshot())
    setStatus(nextStatus)
  }, [createSession])

  const start = useCallback((createRun?: () => LiveSession<TSnapshot>) => reset(SESSION_STATUS.RUNNING, createRun), [reset])
  const stop = useCallback(() => {
    const current = session.current
    if (!current) return
    current.stop()
    setSnapshot(current.getSnapshot())
    setStatus(SESSION_STATUS.STOPPED)
  }, [])

  useEffect(() => {
    if (shownSession.current === createSession) return
    shownSession.current = createSession
    reset(SESSION_STATUS.IDLE)
  }, [createSession, reset])

  useAnimationFrame(useCallback((nowMs) => {
    const boundaries = clock.advance(nowMs)
    // Timestamp the poll at the frame boundary so it applies now.
    pollDevices(boundaries.at(-1) ?? nowMs)
    setLiveInput(recorder.getLiveInput())
    const frames = boundaries.map((boundaryMs) => recorder.sample(boundaryMs))
    const current = session.current
    if (!current || frames.length === 0) return
    const isLive = () => !current.isFinished() || current.isAwaitingRelease()
    for (const frame of frames) if (isLive()) current.step(frame)
    setSnapshot(current.getSnapshot())
    if (!current.isFinished()) return
    if (!isLive()) session.current = undefined
    setStatus((shown) => shown === SESSION_STATUS.STOPPED ? shown : SESSION_STATUS.FINISHED)
  }, [clock, pollDevices, recorder]))

  return { snapshot, liveInput, status, start, stop }
}
