import { describe, expect, it } from 'vitest'
import { importPlayback } from './playback-file'

const CONFIG_PATH = 'configs\\dojo-sf6-classic.json'

describe('importPlayback', () => {
  it('validates the config path and converts parsed sections', () => {
    const sections = importPlayback(`configs/dojo-sf6-classic.json
loop 2
  startmix
  # Fireball
  option 3
    236 LP
  option 1
    236 HP
  endmix
endloop`, CONFIG_PATH, 'Street Fighter 6', 'Classic')

    expect(sections).toEqual([
      {
        id: 1,
        description: '',
        loopCount: 2,
        blocks: [
          { kind: 'mixup', id: 1, description: '', options: [
            { id: 1, weight: 3, sequence: { id: 1, description: 'Fireball', source: '236 LP', loops: 1 } },
            { id: 2, weight: 1, sequence: { id: 2, description: '1.1.2', source: '236 HP', loops: 1 } },
          ] },
        ],
      },
    ])
  })

  it('rejects a playback for another game or control scheme', () => {
    expect(() => importPlayback('configs\\dojo-sf6-modern.json\nLP', CONFIG_PATH, 'Street Fighter 6', 'Classic'))
      .toThrow("The playback must start with configs\\dojo-sf6-classic.json for Street Fighter 6's Classic control scheme.")
  })

  it('creates a default section for a config-only playback', () => {
    expect(importPlayback(CONFIG_PATH, CONFIG_PATH, 'Street Fighter 6', 'Classic')).toMatchObject([
      { id: 1, loopCount: 1, blocks: [{ kind: 'sequence', sequence: { id: 1, source: '', loops: 1 } }] },
    ])
  })

  it('preserves custom sequence descriptions during import', () => {
    const sections = importPlayback(`${CONFIG_PATH}
# Anti-air
623 HP`, CONFIG_PATH, 'Street Fighter 6', 'Classic')

    expect(sections[0]!.blocks).toEqual([
      { kind: 'sequence', sequence: { id: 1, description: 'Anti-air', source: '623 HP', loops: 1 } },
    ])
  })
})
