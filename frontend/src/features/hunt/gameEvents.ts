// Bir oyun = bir game_start + en fazla bir game_complete.
// Kaydırma oyunu deste bitince tamamlanır; Beğendiklerin'den yapılan seçim ya da
// beğenilerle açılan turnuva aynı oyunun devamıdır, ayrı oyun sayılmaz.
export type BracketOrigin = 'b16' | 'b32' | 'liked'

export const bracketStartEvent = (origin: BracketOrigin): 'game_start' | null =>
  origin === 'liked' ? null : 'game_start'

export const bracketEndEvent = (origin: BracketOrigin): 'game_complete' | 'winner_pick' =>
  origin === 'liked' ? 'winner_pick' : 'game_complete'

export const likedPickEvent = 'winner_pick' as const
