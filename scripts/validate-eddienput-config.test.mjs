import assert from 'node:assert/strict'
import test from 'node:test'
import { validateEddienputConfig } from './validate-eddienput-config.mjs'

const VALID_CONFIG = {
  FPS: 60,
  Symbols: { LP: 'BtnX' },
  P1_directions: { neutral: { Dpad: 'up' } },
  P2_directions: { forward: { Dpad: 'down_left' } },
  Macros: { TH: 'LP+LK' },
}

test('accepts Eddienput configs with arbitrary notation keys', () => {
  assert.doesNotThrow(() => validateEddienputConfig(VALID_CONFIG, 'valid.yaml'))
})

test('rejects invalid Eddienput config fields', () => {
  const { FPS, ...configWithoutFps } = VALID_CONFIG
  assert.throws(() => validateEddienputConfig(configWithoutFps, 'missing-fps.yaml'), /must have required property 'FPS'/)
  assert.throws(() => validateEddienputConfig({ ...VALID_CONFIG, Symbols: { LP: 1 } }, 'invalid-symbol.yaml'), /\/Symbols\/LP must be string/)
  assert.throws(() => validateEddienputConfig({ ...VALID_CONFIG, P1_directions: { neutral: { Dpad: 'sideways' } } }, 'invalid-direction.yaml'), /\/P1_directions\/neutral\/Dpad must be equal to one of the allowed values/)
  assert.throws(() => validateEddienputConfig({ ...VALID_CONFIG, GameSpecificOption: true }, 'unknown-option.yaml'), /must NOT have additional properties/)
})
