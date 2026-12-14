import { describe, it, expect } from 'vitest'
import type { HuntPlace } from './types'
import { swipeInit, swipe, undo, isDone } from './swipe'

const place = (n: number): HuntPlace => ({
  id: String(n), name: `P${n}`, cuisine: 'x', rating: 4, rating_count: 10,
  score: n, distance_km: null, image_url: '', photo_attribution: '',
  phone: '', address: '', lat: null, lng: null, source: 'seed',
})
const deck = [place(1), place(2), place(3)]

describe('swipe', () => {
  it('like/skip/like finishes with 2 liked', () => {
    let s = swipeInit(deck)
    expect(isDone(s)).toBe(false)
    s = swipe(s, 'like')
    s = swipe(s, 'skip')
    s = swipe(s, 'like')
    expect(isDone(s)).toBe(true)
    expect(s.liked.map(p => p.id)).toEqual(['1', '3'])
  })

  it('undo after a like removes it', () => {
    let s = swipe(swipeInit(deck), 'like')
    s = undo(s)
    expect(s.liked).toHaveLength(0)
    expect(s.index).toBe(0)
    expect(s.history).toEqual([])
  })

  it('undo after a skip keeps liked untouched', () => {
    let s = swipe(swipeInit(deck), 'like')
    s = swipe(s, 'skip')
    s = undo(s)
    expect(s.liked.map(p => p.id)).toEqual(['1'])
    expect(s.index).toBe(1)
  })

  it('all skips yields no liked and is done', () => {
    let s = swipeInit(deck)
    for (let i = 0; i < 3; i++) s = swipe(s, 'skip')
    expect(s.liked).toHaveLength(0)
    expect(isDone(s)).toBe(true)
  })

  it('undo on a fresh state and swipe when done are no-ops', () => {
    const fresh = swipeInit(deck)
    expect(undo(fresh)).toEqual(fresh)
    let s = fresh
    for (let i = 0; i < 3; i++) s = swipe(s, 'like')
    expect(swipe(s, 'like')).toEqual(s)
  })
})
