import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useLibraryStore } from '../src/renderer/src/stores/library'
import type { Track } from '../src/shared/types'

vi.mock('../src/renderer/src/stores/player', () => ({
  usePlayerStore: vi.fn()
}))

function track(id: string): Track {
  return { id, bvid: id, page: 1, title: id, cover: '', owner: 'test', duration: 30 }
}

async function setup(initial: Track[] = []) {
  setActivePinia(createPinia())
  const saveLikes = vi.fn(async (tracks: Track[]) => tracks)
  vi.stubGlobal('window', {
    api: {
      listFolders: vi.fn().mockResolvedValue([]),
      listLikes: vi.fn().mockResolvedValue(initial),
      saveLikes
    }
  })
  const library = useLibraryStore()
  await library.init()
  return { library, saveLikes }
}

afterEach(() => vi.unstubAllGlobals())

describe('library likes', () => {
  it('keeps both removals when the user clicks before the first IPC write finishes', async () => {
    const a = track('a')
    const b = track('b')
    const c = track('c')
    const { library, saveLikes } = await setup([a, b, c])

    await Promise.all([library.toggleLike(a), library.toggleLike(b)])

    expect(saveLikes).toHaveBeenNthCalledWith(1, [b, c])
    expect(saveLikes).toHaveBeenNthCalledWith(2, [c])
    expect(library.likes).toEqual([c])
  })

  it('applies two quick clicks on the same song as two toggles', async () => {
    const a = track('a')
    const { library, saveLikes } = await setup()

    await Promise.all([library.toggleLike(a), library.toggleLike(a)])

    expect(saveLikes).toHaveBeenNthCalledWith(1, [a])
    expect(saveLikes).toHaveBeenNthCalledWith(2, [])
    expect(library.likes).toEqual([])
  })

  it('continues processing subsequent clicks when one IPC write fails', async () => {
    const a = track('a')
    const b = track('b')
    const { library, saveLikes } = await setup()
    saveLikes.mockRejectedValueOnce(new Error('write failed'))

    const first = library.toggleLike(a)
    const second = library.toggleLike(b)

    await expect(first).rejects.toThrow('write failed')
    await expect(second).resolves.toBeUndefined()
    expect(library.likes).toEqual([b])
  })
})
