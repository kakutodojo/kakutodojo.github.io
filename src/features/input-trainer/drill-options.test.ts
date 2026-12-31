import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { getDrillLinkSearch, getInitialRandomPause, parseDrillSearch, resolveDrillOptions, type DrillSearch, type DrillSettings } from './drill-options'
import { resolveTrainerSettings } from './trainer-settings'

const GAME = { inputDelayFrames: 2 }
const RANGE_SEARCH = { pause: 1, pauseMax: 4 }
const RANGE_SECONDS = { min: RANGE_SEARCH.pause, max: RANGE_SEARCH.pauseMax }

function resolveOptions(search: DrillSearch, settings: DrillSettings, exercise: Parameters<typeof resolveDrillOptions>[2] = {}) {
  return resolveDrillOptions(search, resolveTrainerSettings(settings, GAME), exercise)
}

describe('parseDrillSearch', () => {
  it('reads the options of a link', () => {
    const search = { reps: 10, side: 'p2', delay: 0, scheme: 'modern', timeout: 1.5, pause: 3, minScore: 90, inputs: ['623'], views: ['history'] }
    expect(parseDrillSearch(search)).toEqual(search)
    expect(parseDrillSearch(RANGE_SEARCH)).toEqual(RANGE_SEARCH)
  })

  it('treats equal pause bounds as a fixed interval and drops invalid ranges', () => {
    expect(parseDrillSearch({ pause: 2, pauseMax: 2 })).toEqual({ pause: 2 })
    const fractionalTimes = { pause: 1.01, pauseMax: 1.04, timeout: 1.26 }
    expect(parseDrillSearch(fractionalTimes)).toEqual(fractionalTimes)
    expect(parseDrillSearch({ pause: 4, pauseMax: 1 })).toEqual({})
    expect(parseDrillSearch({ pause: 1.04, pauseMax: 1.01 })).toEqual({})
    expect(parseDrillSearch({ pause: 0.4, pauseMax: 2 })).toEqual({})
    expect(parseDrillSearch({ pause: 1, pauseMax: 31 })).toEqual({})
    expect(parseDrillSearch({ pauseMax: 4 })).toEqual({})
    expect(parseDrillSearch({ pause: 1, pauseMax: '4' })).toEqual({})
  })

  it('leaves out values it cannot use', () => {
    expect(parseDrillSearch({ reps: 0, window: 23, side: 'p3', delay: -1, scheme: 4, reader: 'strict', late: 4, timeout: 0, pause: '3', minScore: 101, inputs: [], views: ['history', 'unknown'] })).toEqual({})
    expect(parseDrillSearch({ scheme: '', returnDrill: '', inputs: ['236', ''], buttons: [{}], views: 'history' })).toEqual({})
  })

  it('reads a single value as a list and drops repeated ones', () => {
    expect(parseDrillSearch({ inputs: 236, buttons: 'LP', views: ['history', 'history'] })).toEqual({ inputs: ['236'], buttons: ['LP'], views: ['history'] })
    expect(parseDrillSearch({ inputs: [236, '323', 236] })).toEqual({ inputs: ['236', '323'] })
  })

  it('replaces the raw values of the URL in the router', () => {
    const readLink = (link: string) => {
      const root = createRootRoute()
      const route = createRoute({ getParentRoute: () => root, path: '/drill', validateSearch: parseDrillSearch })
      const router = createRouter({ routeTree: root.addChildren([route]), history: createMemoryHistory({ initialEntries: [`/drill?${link}`] }), search: { strict: true } })
      const { search } = router.matchRoutes('/drill', router.latestLocation.search).at(-1)!
      return Object.fromEntries(Object.entries(search).filter(([, value]) => value !== undefined))
    }
    expect(readLink('side=9&reps=1e3&buttons=%7B%7D&minScore=-1')).toEqual({})
    expect(readLink('inputs=236&reps=3')).toEqual({ inputs: ['236'], reps: 3 })
    expect(readLink('inputs=236&inputs=323')).toEqual({ inputs: ['236', '323'] })
    expect(readLink('pause=1&pauseMax=4')).toEqual(RANGE_SEARCH)
    expect(readLink('pause=2&pauseMax=2')).toEqual({ pause: 2 })
    expect(readLink('pause=4&pauseMax=1')).toEqual({})
  })
})

describe('resolveDrillOptions', () => {
  it('prefers the link, then the settings, then the exercise and game', () => {
    expect(resolveOptions({}, {})).toEqual({ side: 'p1', reps: 10, inputDelayFrames: 2, timeoutSeconds: 5, pauseSeconds: { min: 2, max: 2 }, minScore: 0, views: ['controller', 'history', 'inspector'] })
    expect(resolveOptions({}, { side: 'p2', inputDelayFrames: 0 }, { reps: 5 }))
      .toMatchObject({ side: 'p2', reps: 5, inputDelayFrames: 0 })
    expect(resolveOptions({ side: 'p1', reps: 3, delay: 4, timeout: 9, ...RANGE_SEARCH }, { side: 'p2', inputDelayFrames: 0 }, { reps: 5 }))
      .toMatchObject({ side: 'p1', reps: 3, inputDelayFrames: 4, timeoutSeconds: 9, pauseSeconds: RANGE_SECONDS })
    expect(resolveOptions({ pause: 3, pauseMax: 3 }, {})).toMatchObject({ pauseSeconds: { min: 3, max: 3 } })
  })

  it('lets the link lower the minimum score of the exercise', () => {
    const strict = { conditions: { minScore: 90 } }
    expect(resolveOptions({}, {}, strict).minScore).toBe(90)
    expect(resolveOptions({ minScore: 0 }, {}, strict).minScore).toBe(0)
  })

  it('shows the views of the link, then those of the exercise', () => {
    expect(resolveOptions({}, {}, { views: ['inspector'] }).views).toEqual(['inspector'])
    expect(resolveOptions({ views: [] }, {}, { views: ['inspector'] }).views).toEqual([])
  })

  it('writes links that reproduce the drill with any settings', () => {
    const scheme = 'classic'
    const fixedOptions = resolveOptions({ timeout: 3 }, { side: 'p2', inputDelayFrames: 0 }, { reps: 5, views: ['history'], conditions: { minScore: 90 } })
    const fixedSearch = getDrillLinkSearch(fixedOptions, scheme)
    expect(fixedSearch).toEqual({ scheme, side: 'p2', reps: 5, delay: 0, timeout: 3, pause: 2, minScore: 90, views: ['history'] })
    expect(resolveOptions(parseDrillSearch(fixedSearch), {})).toEqual(fixedOptions)

    const rangeOptions = resolveOptions(RANGE_SEARCH, { side: 'p1', inputDelayFrames: 2 }, { reps: 5, views: ['inspector'] })
    const rangeSearch = getDrillLinkSearch(rangeOptions, scheme)
    expect(rangeSearch).toEqual({ scheme, side: 'p1', reps: 5, delay: 2, timeout: 5, ...RANGE_SEARCH, minScore: 0, views: ['inspector'] })
    expect(resolveOptions(parseDrillSearch(rangeSearch), {})).toEqual(rangeOptions)
  })

  it('picks a valid starting range when switching from a fixed pause to random', () => {
    expect(getInitialRandomPause(2)).toEqual(RANGE_SECONDS)
    expect(getInitialRandomPause(5)).toEqual({ min: 5, max: 6 })
    expect(getInitialRandomPause(29.5)).toEqual({ min: 29.5, max: 30 })
    expect(getInitialRandomPause(30)).toEqual({ min: 29, max: 30 })
  })
})
