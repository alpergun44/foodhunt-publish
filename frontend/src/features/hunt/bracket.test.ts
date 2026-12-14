import { describe, it, expect } from 'vitest'
import type { HuntPlace } from './types'
import { bracketSize, createBracket, pick, currentMatch, champion, roundLabel } from './bracket'

const place = (n: number): HuntPlace => ({
  id: String(n), name: `P${n}`, cuisine: 'x', rating: 4, rating_count: 10,
  score: 100 - n, distance_km: null, image_url: '', photo_attribution: '',
  phone: '', address: '', lat: null, lng: null, source: 'google',
})
const places = (n: number) => Array.from({ length: n }, (_, i) => place(i + 1))

describe('bracketSize', () => {
  it('picks largest power of two <= min(count, wanted)', () => {
    expect(bracketSize(11, 16)).toBe(8)
    expect(bracketSize(3, 16)).toBe(0)
    expect(bracketSize(40, 32)).toBe(32)
    expect(bracketSize(40, 16)).toBe(16)
    expect(bracketSize(4, 16)).toBe(4)
  })
})

describe('bracket', () => {
  it('seeds 1 vs size by score regardless of input order', () => {
    const shuffled = places(16).reverse()
    const m = currentMatch(createBracket(shuffled, 16))!
    expect(m[0].id).toBe('1')
    expect(m[1].id).toBe('16')
  })

  it('second match is seed 2 vs seed 15', () => {
    const s = pick(createBracket(places(16), 16), '1')
    const m = currentMatch(s)!
    expect([m[0].id, m[1].id]).toEqual(['2', '15'])
  })

  it('plays through 15 picks of first card to the top seed, with round labels', () => {
    let s = createBracket(places(16), 16)
    const labels: string[] = []
    for (let i = 0; i < 15; i++) {
      const l = roundLabel(s)
      if (labels[labels.length - 1] !== l) labels.push(l)
      expect(champion(s)).toBeNull()
      s = pick(s, currentMatch(s)![0].id)
    }
    expect(labels).toEqual(['Son 16', 'Çeyrek final', 'Yarı final', 'Final'])
    expect(currentMatch(s)).toBeNull()
    expect(champion(s)!.id).toBe('1')
  })

  it('upsets advance the picked place', () => {
    let s = createBracket(places(4), 4)
    s = pick(s, '4')
    s = pick(s, '3')
    expect(currentMatch(s)!.map(p => p.id)).toEqual(['4', '3'])
    s = pick(s, '3')
    expect(champion(s)!.id).toBe('3')
  })

  it('pick throws for an id not in the current match', () => {
    const s = createBracket(places(16), 16)
    expect(() => pick(s, '8')).toThrow()
  })

  it('pick throws after the bracket is finished', () => {
    let s = createBracket(places(4), 4)
    while (!champion(s)) s = pick(s, currentMatch(s)![0].id)
    expect(() => pick(s, '1')).toThrow()
  })

  it('does not mutate the previous state', () => {
    const s = createBracket(places(4), 4)
    pick(s, '1')
    expect(currentMatch(s)!.map(p => p.id)).toEqual(['1', '4'])
  })

  it('labels size-32, 8 and 4 brackets', () => {
    expect(roundLabel(createBracket(places(32), 32))).toBe('Son 32')
    expect(roundLabel(createBracket(places(8), 8))).toBe('Çeyrek final')
    expect(roundLabel(createBracket(places(4), 4))).toBe('Yarı final')
  })

  it('createBracket rejects too few places or invalid size', () => {
    expect(() => createBracket(places(3), 4)).toThrow()
    expect(() => createBracket(places(8), 6 as never)).toThrow()
  })
})
