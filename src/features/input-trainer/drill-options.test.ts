import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { getDrillLinkSearch, parseDrillSearch, resolveDrillOptions, type DrillSearch, type DrillSettings } from './drill-options'
import { resolveTrainerSettings } from './trainer-settings'

const GAME = { inputDelayFrames: 2 }

function resolveOptions(search: DrillSearch, settings: DrillSettings, exercise: Parameters<typeof resolveDrillOptions>[2] = {}) {
  return resolveDrillOptions(search, resolveTrainerSettings(settings, GAME), exercise)
}

describe('parseDrillSearch', () => {
  it('reads the options of a link', () => {
    const search = { reps: 10, side: 'p2', delay: 0, scheme: 'modern', timeout: 1.5, pause: 3, firstTry: true, inputs: ['623'], views: ['history'] }
    expect(parseDrillSearch(search)).toEqual(search)
  })

  it('leaves out values it cannot use', () => {
    expect(parseDrillSearch({ reps: 0, window: 23, side: 'p3', delay: -1, scheme: 4, reader: 'strict', late: 4, timeout: 0, pause: '3', firstTry: 'yes', inputs: [], views: ['history', 'unknown'] })).toEqual({})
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
    expect(readLink('side=9&reps=1e3&buttons=%7B%7D&firstTry=1')).toEqual({})
    expect(readLink('inputs=236&reps=3')).toEqual({ inputs: ['236'], reps: 3 })
    expect(readLink('inputs=236&inputs=323')).toEqual({ inputs: ['236', '323'] })
  })
})

describe('resolveDrillOptions', () => {
  it('prefers the link, then the settings, then the exercise and game', () => {
    expect(resolveOptions({}, {})).toEqual({ side: 'p1', reps: 10, inputDelayFrames: 2, timeoutSeconds: 5, pauseSeconds: 2, firstTryOnly: false, views: ['controller', 'history', 'inspector'] })
    expect(resolveOptions({}, { side: 'p2', inputDelayFrames: 0 }, { reps: 5 }))
      .toMatchObject({ side: 'p2', reps: 5, inputDelayFrames: 0 })
    expect(resolveOptions({ side: 'p1', reps: 3, delay: 4, timeout: 9 }, { side: 'p2', inputDelayFrames: 0 }, { reps: 5 }))
      .toMatchObject({ side: 'p1', reps: 3, inputDelayFrames: 4, timeoutSeconds: 9 })
  })

  it('shows the views of the link, then those of the exercise', () => {
    expect(resolveOptions({}, {}, { views: ['inspector'] }).views).toEqual(['inspector'])
    expect(resolveOptions({ views: [] }, {}, { views: ['inspector'] }).views).toEqual([])
  })

  it('writes links that reproduce the drill with any settings', () => {
    const options = resolveOptions({ timeout: 3 }, { side: 'p2', inputDelayFrames: 0 }, { reps: 5, views: ['history'] })
    const search = getDrillLinkSearch(options, 'classic')
    expect(search).toEqual({ scheme: 'classic', side: 'p2', reps: 5, delay: 0, timeout: 3, pause: 2, firstTry: false, views: ['history'] })
    expect(resolveOptions(parseDrillSearch(search), {})).toEqual(options)
  })
})
