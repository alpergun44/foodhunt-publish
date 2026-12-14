import type { HuntPlace } from './types'

export type BracketSize = 0 | 4 | 8 | 16 | 32

export type BracketState = {
  size: number
  // Participants of the round in progress, flattened as consecutive pairs.
  round: HuntPlace[]
  // Index of the match (pair) currently being decided within `round`.
  match: number
  // Winners of the matches already decided in this round.
  winners: HuntPlace[]
  champion: HuntPlace | null
}

export function bracketSize(count: number, wanted: 16 | 32): BracketSize {
  const cap = Math.min(Math.floor(count), wanted)
  for (const s of [32, 16, 8, 4] as const) {
    if (cap >= s) return s
  }
  return 0
}

/**
 * Standart seri başı sırası: her eşleşmenin üst seri başı (1 tabanlı).
 * 16 için 1,8,5,4,3,6,7,2 → 1v16, 8v9, 5v12, 4v13, 3v14, 6v11, 7v10, 2v15 — 1 ile 2 ancak finalde.
 */
function topSeeds(matches: number): number[] {
  let t = [1]
  while (t.length < matches) {
    const k = t.length
    t = t.flatMap((s, i) => (i % 2 === 0 ? [s, 2 * k + 1 - s] : [2 * k + 1 - s, s]))
  }
  return t
}

export function createBracket(places: HuntPlace[], size: number): BracketState {
  if (![4, 8, 16, 32].includes(size)) throw new Error(`Invalid bracket size: ${size}`)
  if (places.length < size) throw new Error(`Need ${size} places, got ${places.length}`)
  const seeds = [...places].sort((a, b) => b.score - a.score).slice(0, size)
  const round: HuntPlace[] = []
  for (const s of topSeeds(size / 2)) round.push(seeds[s - 1], seeds[size - s])
  return { size, round, match: 0, winners: [], champion: null }
}

export function currentMatch(state: BracketState): [HuntPlace, HuntPlace] | null {
  if (state.champion) return null
  return [state.round[state.match * 2], state.round[state.match * 2 + 1]]
}

export function pick(state: BracketState, winnerId: string): BracketState {
  const m = currentMatch(state)
  if (!m) throw new Error('Bracket is already finished')
  const winner = m.find(p => p.id === winnerId)
  if (!winner) throw new Error(`Place ${winnerId} is not in the current match`)

  const winners = [...state.winners, winner]
  if (state.match + 1 < state.round.length / 2) {
    return { ...state, match: state.match + 1, winners }
  }
  if (winners.length === 1) {
    return { ...state, winners, champion: winner }
  }
  return { ...state, round: winners, match: 0, winners: [] }
}

export function champion(state: BracketState): HuntPlace | null {
  return state.champion
}

export function roundLabel(state: BracketState): string {
  switch (state.champion ? 2 : state.round.length) {
    case 32: return 'Son 32'
    case 16: return 'Son 16'
    case 8: return 'Çeyrek final'
    case 4: return 'Yarı final'
    default: return 'Final'
  }
}
