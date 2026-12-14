import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isProxyPhoto, loadPhoto, _resetPhotoCache } from './photoCache'

const PHOTO = '/api/places/photo/places%2Fa%2Fphotos%2Fb'

beforeEach(() => {
  _resetPhotoCache()
  let n = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:obj-${++n}`)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('photo session cache', () => {
  it('only /api/places/photo/* goes through the cache', () => {
    expect(isProxyPhoto(PHOTO)).toBe(true)
    expect(isProxyPhoto('/uploads/x.jpg')).toBe(false)
    expect(isProxyPhoto('https://images.example.com/x.jpg')).toBe(false)
  })

  it('fetches a proxy photo once and reuses the object URL on remount', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob([new Uint8Array([1, 2])]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const a = await loadPhoto(PHOTO)
    const b = await loadPhoto(PHOTO)
    expect(a).toBe('blob:obj-1')
    expect(b).toBe(a)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('concurrent loads share one request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob([new Uint8Array([1])]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const [a, b] = await Promise.all([loadPhoto(PHOTO), loadPhoto(PHOTO)])
    expect(a).toBe(b)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([429, 404, 502])('rejects on %i (caller falls back to categoryVisual) and does not cache the failure', async (status) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status }))
      .mockResolvedValueOnce(new Response(new Blob([new Uint8Array([1])]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(loadPhoto(PHOTO)).rejects.toThrow()
    await expect(loadPhoto(PHOTO)).resolves.toBe('blob:obj-1')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
