// Tarayıcı oturumu boyunca foto yeniden kullanımı: /api/places/photo/* bir kez çekilir,
// object URL bellekteki Map'te tutulur; kart yeniden takıldığında aynı URL verilir.
// Kalıcı depo (localStorage/IndexedDB) YOK — Google içeriği yalnızca bu sekmenin belleğinde.

const PROXY_PREFIX = '/api/places/photo/'

const cache = new Map<string, Promise<string>>()

export function isProxyPhoto(url: string): boolean {
  return url.startsWith(PROXY_PREFIX)
}

/** Proxy fotoğrafını object URL olarak verir; 4xx/5xx'te reddeder (hata önbelleğe alınmaz). */
export function loadPhoto(url: string): Promise<string> {
  const hit = cache.get(url)
  if (hit) return hit
  const p = fetch(url)
    .then(res => {
      if (!res.ok) throw new Error(`photo ${res.status}`)
      return res.blob()
    })
    .then(blob => URL.createObjectURL(blob))
  cache.set(url, p)
  p.catch(() => { if (cache.get(url) === p) cache.delete(url) })
  return p
}

/** Yalnızca testler için. */
export function _resetPhotoCache(): void {
  cache.clear()
}

