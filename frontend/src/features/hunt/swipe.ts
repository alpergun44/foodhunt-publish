import type { HuntPlace } from './types'

export type SwipeDecision = 'like' | 'skip'

export type SwipeState = {
  deck: HuntPlace[]
  index: number
  liked: HuntPlace[]
  history: SwipeDecision[]
}

export function swipeInit(deck: HuntPlace[]): SwipeState {
  return { deck, index: 0, liked: [], history: [] }
}

export function isDone(state: SwipeState): boolean {
  return state.index >= state.deck.length
}

export function swipe(state: SwipeState, decision: SwipeDecision): SwipeState {
  if (isDone(state)) return state
  const card = state.deck[state.index]
  return {
    ...state,
    index: state.index + 1,
    liked: decision === 'like' ? [...state.liked, card] : state.liked,
    history: [...state.history, decision],
  }
}

export function undo(state: SwipeState): SwipeState {
  if (state.history.length === 0) return state
  const last = state.history[state.history.length - 1]
  return {
    ...state,
    index: state.index - 1,
    liked: last === 'like' ? state.liked.slice(0, -1) : state.liked,
    history: state.history.slice(0, -1),
  }
}
