// Fotoğraf yoksa (ya da proxy 429/400 verirse) kartın yerine geçen görsel:
// tuvaldeki toprak tonlarından biri, #0a0a0a'ya inen gradyan ve büyük mutfak adı.

const TONES = ['#5a3a24', '#3d4a2a', '#4a2c28', '#5e4630', '#2e3a40', '#4a3020'] as const

export type CategoryVisual = { tone: string; background: string; word: string }

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function categoryVisual(cuisine: string): CategoryVisual {
  const word = cuisine.trim() || 'Restoran'
  const tone = TONES[hash(word.toLocaleLowerCase('tr')) % TONES.length]
  return {
    tone,
    word,
    background: `radial-gradient(120% 80% at 20% 0%, ${tone} 0%, transparent 70%), linear-gradient(180deg, ${tone} 0%, #0a0a0a 100%)`,
  }
}
