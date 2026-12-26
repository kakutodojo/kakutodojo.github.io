import { useCallback, useMemo } from 'react'
import { getDefaultControllerBindings, withStartKey, type ControllerBindings } from '@/features/controller/bindings'
import { getControllerControls } from '@/features/controller/controls'
import { useSessionControllers } from '@/features/controller/use-session-controllers'
import { getSchemeSettingsKey } from '@/features/training/game-scheme'
import { useInputTrainerStore } from '@/store/input-trainer-store'
import { useInputTrainer } from './components/input-trainer-context'

export function useTrainerControllers({ isPlaying }: { isPlaying: boolean }) {
  const { game, scheme, gamepadAssignments } = useInputTrainer()
  const key = getSchemeSettingsKey(game.id, scheme.id)
  const saved = useInputTrainerStore((state) => state.bindings[key])
  const setBindings = useInputTrainerStore((state) => state.setBindings)
  const controls = useMemo(() => getControllerControls(scheme), [scheme])
  const bindings = useMemo(() => saved ? withStartKey(saved) : getDefaultControllerBindings(scheme, controls), [controls, saved, scheme])
  const onBindingsChange = useCallback((next: ControllerBindings) => setBindings(key, next), [key, setBindings])
  const resetBindings = useCallback(() => setBindings(key, undefined), [key, setBindings])
  const controllers = useSessionControllers({ gamepadAssignments, controls, bindings, onBindingsChange, isPlaying })
  return { controllers, controls, bindings, onBindingsChange, resetBindings }
}
