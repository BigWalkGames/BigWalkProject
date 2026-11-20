import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLocalStorage } from '../../tests/wordEngineFixtures'

// The store reads localStorage when it loads, so each test gets a fresh copy.
async function freshStore() {
  vi.resetModules()
  return import('./backgroundColors')
}

describe('background colors', () => {
  let storage: Map<string, string>

  beforeEach(() => {
    vi.unstubAllGlobals()
    storage = fakeLocalStorage()
  })

  it('starts with the default background', async () => {
    const store = await freshStore()
    expect(store.getBackgroundColors('member-1')).toEqual({})
  })

  it('first preset of each part is the current design color', async () => {
    const { BACKGROUND_PRESETS } = await freshStore()
    expect(BACKGROUND_PRESETS.base[0]).toBe('#ede7da')
    expect(BACKGROUND_PRESETS.swirlLight[0]).toBe('#e8dcc8')
    expect(BACKGROUND_PRESETS.swirlDark[0]).toBe('#c0a180')
    expect(BACKGROUND_PRESETS.highlight[0]).toBe('#d98e36')
  })

  it('sets presets and custom colors, and ignores bad ones', async () => {
    const store = await freshStore()
    store.setBackgroundColor('member-1', 'base', '#e6eef0')
    store.setBackgroundColor('member-1', 'highlight', '#ABCDEF') // custom, any case
    store.setBackgroundColor('member-1', 'swirlDark', 'red')
    store.setBackgroundColor('member-1', 'swirlLight', '#12345')
    expect(store.getBackgroundColors('member-1')).toEqual({ base: '#e6eef0', highlight: '#abcdef' })
  })

  it('picking the default color clears that part', async () => {
    const store = await freshStore()
    store.setBackgroundColor('member-1', 'base', '#e6eef0')
    store.setBackgroundColor('member-1', 'base', '#ede7da')
    expect(store.getBackgroundColors('member-1')).toEqual({})
  })

  it('keeps each account separate, and reset clears only that account', async () => {
    const store = await freshStore()
    store.setBackgroundColor('member-1', 'base', '#e6eef0')
    store.setBackgroundColor('member-2', 'base', '#f2e6ea')
    store.resetBackgroundColors('member-1')
    expect(store.getBackgroundColors('member-1')).toEqual({})
    expect(store.getBackgroundColors('member-2')).toEqual({ base: '#f2e6ea' })
  })

  it('keeps the colors after a reload and drops bad saved data', async () => {
    const store = await freshStore()
    store.setBackgroundColor('member-1', 'swirlDark', '#8fb3bf')
    const saved = JSON.parse(storage.get(store.BACKGROUND_STORAGE_KEY)!)
    saved['member-1'].base = 'not a color'
    saved['member-2'] = 'nonsense'
    storage.set(store.BACKGROUND_STORAGE_KEY, JSON.stringify(saved))

    const reloaded = await freshStore()
    expect(reloaded.getBackgroundColors('member-1')).toEqual({ swirlDark: '#8fb3bf' })
    expect(reloaded.getBackgroundColors('member-2')).toEqual({})
  })
})
