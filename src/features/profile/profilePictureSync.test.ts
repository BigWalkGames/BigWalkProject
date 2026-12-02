import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLocalStorage } from '../../tests/wordEngineFixtures'

const supabase = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('../../lib/supabase', () => ({ getSupabase: () => supabase.current }))

type RpcResult = { data: unknown; error: unknown }

/** The rows of users.profile_pics; set_profile_pic rejects anything else. */
const LOOKUP = ['Bear', 'Bird', 'Default', 'Frog', 'Pigeon', 'Wolf']

// Stands in for Supabase: the two profile picture functions, with a controllable reply.
class FakeProfileSupabase {
  saved: unknown
  saves: string[] = []
  failSaves = false
  failLoad = false
  /** Holds the next load until release() is called. */
  private held: ((value: RpcResult) => void) | null = null
  holdLoad = false

  constructor(saved: unknown = 'Default') {
    this.saved = saved
  }

  rpc = async (fn: string, args?: { p_profile_pic: string }): Promise<RpcResult> => {
    if (fn === 'get_profile_pic') {
      if (this.failLoad) return { data: null, error: new Error('offline') }
      if (this.holdLoad) return new Promise((resolve) => (this.held = resolve))
      return { data: this.saved, error: null }
    }
    if (fn === 'set_profile_pic') {
      if (this.failSaves) return { data: null, error: new Error('offline') }
      if (!LOOKUP.includes(args!.p_profile_pic)) {
        return { data: null, error: new Error('unknown profile pic') }
      }
      this.saves.push(args!.p_profile_pic)
      this.saved = args!.p_profile_pic
      return { data: null, error: null }
    }
    throw new Error(`Unexpected rpc: ${fn}`)
  }

  release() {
    this.held?.({ data: this.saved, error: null })
  }
}

// The store and the sync module keep state at module level, so each test loads fresh copies.
async function setUp(saved: unknown = 'Default') {
  const fake = new FakeProfileSupabase(saved)
  supabase.current = fake
  vi.resetModules()
  const sync = await import('./profilePictureSync')
  const store = await import('./profilePicture')
  return { fake, sync, store }
}

beforeEach(() => {
  fakeLocalStorage()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('profile picture sync', () => {
  it('uses only names from the lookup table', async () => {
    const { sync, store } = await setUp()
    const names = [null, ...store.PROFILE_PICTURES.map((p) => p.id)].map(sync.toDatabaseName)
    expect([...names].sort()).toEqual(LOOKUP)
    for (const name of LOOKUP) expect(sync.fromDatabaseName(name)).not.toBeUndefined()
  })

  it("loads a Member's picture from their account", async () => {
    const { sync, store } = await setUp('Frog')
    await sync.loadProfilePicture('member-1')
    expect(store.getProfilePicture('member-1')).toBe('frog')
  })

  it("replaces this device's picture with the account's, including Default", async () => {
    const { sync, store } = await setUp('Default')
    store.setProfilePicture('member-1', 'wolf')
    await sync.loadProfilePicture('member-1')
    expect(store.getProfilePicture('member-1')).toBeNull()
  })

  it('keeps the current picture when the account has an unknown name', async () => {
    const { sync, store } = await setUp('Dragon')
    store.setProfilePicture('member-1', 'bird')
    await sync.loadProfilePicture('member-1')
    expect(store.getProfilePicture('member-1')).toBe('bird')
  })

  it("keeps this device's picture when loading fails", async () => {
    const { fake, sync, store } = await setUp('Frog')
    fake.failLoad = true
    store.setProfilePicture('member-1', 'bird')
    await sync.loadProfilePicture('member-1')
    expect(store.getProfilePicture('member-1')).toBe('bird')
  })

  it('keeps a pick made while the account is loading', async () => {
    const { fake, sync, store } = await setUp('Frog')
    fake.holdLoad = true
    const loading = sync.loadProfilePicture('member-1')
    await sync.chooseProfilePicture('member-1', 'pigeon', true)
    fake.release()
    await loading
    expect(store.getProfilePicture('member-1')).toBe('pigeon')
    expect(fake.saves).toEqual(['Pigeon'])
  })

  it('shows right away and saves to the account for a Member', async () => {
    const { fake, sync, store } = await setUp()
    const saved = sync.chooseProfilePicture('member-1', 'bear', true)
    expect(store.getProfilePicture('member-1')).toBe('bear')
    await saved
    expect(fake.saves).toEqual(['Bear'])
  })

  it('saves going back to the default as Default', async () => {
    const { fake, sync } = await setUp('Wolf')
    await sync.chooseProfilePicture('member-1', null, true)
    expect(fake.saves).toEqual(['Default'])
  })

  it('saves quick picks in order, ending on the last one', async () => {
    const { fake, sync } = await setUp()
    void sync.chooseProfilePicture('member-1', 'bear', true)
    void sync.chooseProfilePicture('member-1', 'bird', true)
    await sync.chooseProfilePicture('member-1', 'wolf', true)
    expect(fake.saves).toEqual(['Bear', 'Bird', 'Wolf'])
    expect(fake.saved).toBe('Wolf')
  })

  it('keeps the picture on this device when saving fails', async () => {
    const { fake, sync, store } = await setUp()
    fake.failSaves = true
    await sync.chooseProfilePicture('member-1', 'frog', true)
    expect(store.getProfilePicture('member-1')).toBe('frog')
    expect(console.warn).toHaveBeenCalled()
  })

  it('never saves for a guest', async () => {
    const { fake, sync, store } = await setUp()
    await sync.chooseProfilePicture('guest-1', 'frog', false)
    expect(store.getProfilePicture('guest-1')).toBe('frog')
    expect(fake.saves).toEqual([])
  })
})
