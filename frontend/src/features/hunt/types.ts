export type HuntPlace = {
  id: string
  name: string
  cuisine: string
  rating: number
  rating_count: number
  score: number
  distance_km: number | null
  image_url: string
  photo_attribution: string
  phone: string
  address: string
  lat: number | null
  lng: number | null
  google_place_id?: string
  source: 'google' | 'seed'
}

export type Mode = 'swipe' | 'b16' | 'b32'
