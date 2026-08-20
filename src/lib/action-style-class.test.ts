import { describe, expect, it } from 'vitest'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from './action-style-class'

describe('action style classes', () => {
  it('uses the established readable game, scheme, and lowercase action key format', () => {
    expect(getActionStyleClass(ACTION_STYLE_SURFACE.action, 'sf6', 'c', 'LPK')).toBe('action-sf6-c-lpk')
    expect(getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, 'avatar-legends', 'standard', 'Flow')).toBe('binding-action-avatar-legends-standard-flow')
    expect(['L', 'M', 'H', 'A', 'U', 'QS', 'QD', 'T', 'QA', 'LM', 'HM', 'LA'].map((id) => (
      getActionStyleClass(ACTION_STYLE_SURFACE.action, 'marvel-tokon', 'standard', id)
    ))).toEqual(['l', 'm', 'h', 'a', 'u', 'qs', 'qd', 't', 'qa', 'lm', 'hm', 'la'].map((suffix) => (
      `action-marvel-tokon-standard-${suffix}`
    )))
  })
})
