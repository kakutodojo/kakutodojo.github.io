import { describe, expect, it } from 'vitest'
import { searchOptions } from './search-options'

const OPTIONS = ['Any', 'A.K.I.', 'Chun-Li', 'Dee Jay', 'Guile', 'Ryu'].map((label) => ({ id: label, label }))

describe('searchOptions', () => {
  it('ignores case, spaces, and punctuation', () => {
    const search = (query: string) => searchOptions(OPTIONS, query).map(({ label }) => label)
    expect(search('chun li')).toEqual(['Chun-Li'])
    expect(search('AKI')).toEqual(['A.K.I.'])
    expect(search('deejay')).toEqual(['Dee Jay'])
    expect(search('u')).toEqual(['Chun-Li', 'Guile', 'Ryu'])
    expect(search('')).toHaveLength(OPTIONS.length)
    expect(search('zangief')).toEqual([])
  })
})
