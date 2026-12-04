import { describe, expect, it } from 'vitest'
import { parsePlaybackConfig } from './playback-config'

const DEFAULT_PLAYBACKS = import.meta.glob('../../tests/fixtures/eddienput-playbacks/*.txt', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

describe('parsePlaybackConfig', () => {
  it('rejects an empty playback file', () => {
    expect(() => parsePlaybackConfig(' \n\n')).toThrow('The playback file is empty.')
  })

  it.each(Object.entries(DEFAULT_PLAYBACKS))('parses the Eddienput default playback %s', (_, source) => {
    expect(() => parsePlaybackConfig(source)).not.toThrow()
  })

  it('combines uninterrupted root input lines into one sequence', () => {
    const playback = parsePlaybackConfig('configs\\dojo-sf6-classic.json\n236 LP\nW20 5 HP')

    expect(playback.sections).toMatchObject([
      { loops: 1, blocks: [{ kind: 'sequence', sequence: { source: '236 LP\nW20 5 HP' } }] },
    ])
  })

  it('uses root comments to divide sequences', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
# First
236 LP
# Second
W20 5 HP`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'sequence', sequence: { description: 'First', source: '236 LP' } }] },
      { blocks: [{ kind: 'sequence', sequence: { description: 'Second', source: 'W20 5 HP' } }] },
    ])
  })

  it('preserves trailing root comments as an empty sequence', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
# Opening
236 LP
# Finish safely`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'sequence', sequence: { description: 'Opening', source: '236 LP' } }] },
      { blocks: [{ kind: 'sequence', sequence: { description: 'Finish safely', source: '' } }] },
    ])
  })

  it('preserves the lines of a multiline root sequence', () => {
    const source = DEFAULT_PLAYBACKS['../../tests/fixtures/eddienput-playbacks/sf_test.txt']
    const playback = parsePlaybackConfig(source!)

    expect(playback.sections).toMatchObject([
      {
        blocks: [{ kind: 'sequence', sequence: { source: '2 3 6 LP\nW60\nLK W60\nMK W60\nHK W60\nLP W60\nMP W60\nHP W60' } }],
      },
    ])
  })

  it('combines option input lines into one sequence', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
startmix
# Forward
option 2
  6 LP
  W5 HP
endmix`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'sequence', sequence: { description: 'Forward', source: '6 LP\nW5 HP' } }] },
    ])
  })

  it('moves inline mixup comments to the sequence description', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
startmix
option 2
  6 LP
  # Forward option
  W5 HP
endmix`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'sequence', sequence: { description: 'Forward option', source: '6 LP\nW5 HP' } }] },
    ])
  })

  it('assigns comments above an option line to that option', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
startmix
# First option
option 1
  LP
# Second option
option 1
  MP
endmix`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'mixup', options: [
        { sequence: { description: 'First option', source: 'LP' } },
        { sequence: { description: 'Second option', source: 'MP' } },
      ] }] },
    ])
  })

  it('preserves multiline mixup comments as a description', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
startmix
# First line
# Second line
option 1
  LP
endmix`)

    expect(playback.sections).toMatchObject([
      { blocks: [{ kind: 'sequence', sequence: { description: 'First line\nSecond line', source: 'LP' } }] },
    ])
  })

  it('supports a mixup inside a loop with surrounding actions', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
loop 3
  5 LP
  startmix
  option 1
    6 HP
  option 2
    4 HK
  endmix
  W10
endloop`)

    expect(playback.sections).toMatchObject([
      {
        loops: 3,
        blocks: [
          { kind: 'sequence', sequence: { source: '5 LP' } },
          { kind: 'mixup', options: [
            { weight: 1, sequence: { source: '6 HP' } },
            { weight: 2, sequence: { source: '4 HK' } },
          ] },
          { kind: 'sequence', sequence: { source: 'W10' } },
        ],
      },
    ])
  })

  it('supports multiple sequential mixups inside a loop', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
loop 2
  startmix
  option 1
    LP
  option 1
    MP
  endmix
  W5
  startmix
  option 3
    HP
  option 1
    HK
  endmix
endloop`)

    expect(playback.sections[0]).toMatchObject({
      loops: 2,
      blocks: [
        { kind: 'mixup', options: [{ sequence: { source: 'LP' } }, { sequence: { source: 'MP' } }] },
        { kind: 'sequence', sequence: { source: 'W5' } },
        { kind: 'mixup', options: [{ weight: 3, sequence: { source: 'HP' } }, { sequence: { source: 'HK' } }] },
      ],
    })
  })

  it('preserves trailing comments inside loops and mixups', () => {
    const playback = parsePlaybackConfig(`configs\\dojo-sf6-classic.json
loop 2
  LP
  # Loop trailing comment
endloop
startmix
option 1
  LP
option 1
  MP
# Mixup trailing comment
endmix`)

    expect(playback.sections).toMatchObject([
      {
        loops: 2,
        blocks: [
          { kind: 'sequence', sequence: { source: 'LP' } },
          { kind: 'sequence', sequence: { description: 'Loop trailing comment', source: '' } },
        ],
      },
      {
        blocks: [{ kind: 'mixup', options: [
          { sequence: { source: 'LP' } },
          { sequence: { description: 'Mixup trailing comment', source: 'MP' } },
        ] }],
      },
    ])
  })

  it('rejects nested mixups', () => {
    expect(() =>
      parsePlaybackConfig(`configs\\dojo-sf6-classic.json
startmix
option 1
  startmix
  option 1
    LP
  endmix
endmix`),
    ).toThrow('Nested mixups are not supported.')
  })

  it('rejects empty mixups and unexpected control keywords', () => {
    expect(() => parsePlaybackConfig('configs\\dojo-test.json\nstartmix\nendmix')).toThrow('A mixup needs at least one option.')
    expect(() => parsePlaybackConfig('configs\\dojo-test.json\nendmix')).toThrow('Unexpected control keyword.')
  })

  it('rejects missing loop and mixup terminators', () => {
    expect(() => parsePlaybackConfig('configs\\dojo-test.json\nstartmix\noption 1\nLP')).toThrow('Missing endmix.')
    expect(() => parsePlaybackConfig('configs\\dojo-test.json\nloop 2\nLP')).toThrow('Missing endloop.')
  })
})
