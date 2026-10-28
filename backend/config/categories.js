/**
 * FoodHunt — Av Sahaları (kategori sistemi)
 *
 * Her kategori üç şeye eşlenir:
 *  - cuisines : DB'deki `cuisine` alanıyla (regex, case-insensitive) eşleşme
 *  - tags     : DB'deki `tags[]` alanıyla eşleşme
 *  - places   : Google Places (New) includedTypes — batch sync ve anlık keşif için
 *
 * Tek kaynak burası. Frontend /api/categories üzerinden okur.
 */

const CATEGORIES = [
  {
    id: 'kahvalti',
    label: 'Kahvaltı & Brunch',
    short: 'Kahvaltı',
    emoji: '🍳',
    tagline: 'Serpme, menemen, brunch tabağı',
    hours: [6, 14],
    cuisines: ['Kahvaltı', 'Brunch', 'Börek', 'Serpme', 'Kafe'],
    tags: ['kahvaltı', 'breakfast', 'brunch', 'börek', 'menemen', 'serpme'],
    places: ['breakfast_restaurant', 'brunch_restaurant'],
  },
  {
    id: 'sokak',
    label: 'Sokak Lezzetleri',
    short: 'Sokak',
    emoji: '🌯',
    tagline: 'Döner, tost, kumpir, kokoreç, lahmacun',
    cuisines: ['Döner', 'Tost', 'Kumpir', 'Kokoreç', 'Lahmacun', 'Pide', 'Çiğ Köfte', 'Midye', 'Fast Food', 'Paket Servis', 'Köfte', 'Tantuni', 'Sandviç'],
    tags: ['döner', 'tost', 'kumpir', 'kokoreç', 'lahmacun', 'pide', 'çiğ köfte', 'midye', 'sokak', 'tantuni', 'köfte', 'sandviç', 'hızlı', 'atıştırmalık'],
    places: ['meal_takeaway', 'fast_food_restaurant', 'sandwich_shop'],
  },
  {
    id: 'kebap',
    label: 'Kebap & Ocakbaşı',
    short: 'Kebap',
    emoji: '🔥',
    tagline: 'Adana, beyti, ocakbaşı, et',
    cuisines: ['Kebap', 'Ocakbaşı', 'Izgara', 'Et', 'Steak', 'Steakhouse', 'Mangal'],
    tags: ['kebap', 'ocakbaşı', 'izgara', 'et', 'steak', 'adana', 'beyti', 'mangal', 'protein'],
    places: ['turkish_restaurant', 'barbecue_restaurant', 'steak_house'],
  },
  {
    id: 'burger_pizza',
    label: 'Burger & Pizza',
    short: 'Burger',
    emoji: '🍔',
    tagline: 'Smash burger, napoliten, cheat meal',
    cuisines: ['Burger', 'Pizza', 'Hamburger', 'Amerikan'],
    tags: ['burger', 'pizza', 'cheat', 'fast-food', 'patates'],
    places: ['hamburger_restaurant', 'pizza_restaurant', 'american_restaurant'],
  },
  {
    id: 'balik',
    label: 'Balık & Meyhane',
    short: 'Balık',
    emoji: '🐟',
    tagline: 'Boğaz kenarı, meze, rakı-balık',
    cuisines: ['Balık', 'Deniz Ürünleri', 'Meyhane', 'Meze', 'Seafood'],
    tags: ['balık', 'deniz', 'seafood', 'meyhane', 'meze', 'rakı', 'midye'],
    places: ['seafood_restaurant'],
  },
  {
    id: 'dunya',
    label: 'Dünya Mutfağı',
    short: 'Dünya',
    emoji: '🌍',
    tagline: 'Suşi, ramen, İtalyan, Meksika, Hint',
    cuisines: ['Suşi', 'Sushi', 'Japon', 'Ramen', 'Çin', 'Kore', 'Tayland', 'Asya', 'Hint', 'İtalyan', 'Meksika', 'Akdeniz', 'Fransız', 'Lübnan', 'Orta Doğu', 'Yunan', 'İspanyol', 'Vietnam', 'Uzak Doğu', 'Dünya'],
    tags: ['suşi', 'sushi', 'ramen', 'italyan', 'pasta', 'meksika', 'taco', 'hint', 'çin', 'kore', 'tayland', 'asya', 'noodle', 'wok'],
    places: ['italian_restaurant', 'japanese_restaurant', 'sushi_restaurant', 'ramen_restaurant', 'chinese_restaurant', 'korean_restaurant', 'thai_restaurant', 'asian_restaurant', 'indian_restaurant', 'mexican_restaurant', 'mediterranean_restaurant', 'french_restaurant', 'lebanese_restaurant', 'middle_eastern_restaurant', 'greek_restaurant', 'spanish_restaurant', 'vietnamese_restaurant'],
  },
  {
    id: 'ev_yemegi',
    label: 'Ev Yemeği & Lokanta',
    short: 'Lokanta',
    emoji: '🍲',
    tagline: 'Esnaf lokantası, sulu yemek, günün menüsü',
    cuisines: ['Türk Mutfağı', 'Lokanta', 'Ev Yemekleri', 'Ev Yemeği', 'Esnaf', 'Geleneksel', 'Anadolu'],
    tags: ['lokanta', 'ev yemeği', 'esnaf', 'geleneksel', 'sulu yemek', 'günün menüsü', 'anadolu'],
    places: ['turkish_restaurant'],
  },
  {
    id: 'tatli',
    label: 'Tatlı & Pastane',
    short: 'Tatlı',
    emoji: '🍰',
    tagline: 'Baklava, künefe, dondurma, pasta',
    cuisines: ['Tatlıcı', 'Tatlı', 'Pastane', 'Baklava', 'Künefe', 'Dondurma', 'Fırın', 'Waffle', 'Dessert'],
    tags: ['tatlı', 'dessert', 'pasta', 'dondurma', 'baklava', 'künefe', 'waffle', 'çikolata', 'fırın'],
    places: ['dessert_shop', 'dessert_restaurant', 'bakery', 'ice_cream_shop', 'confectionery'],
  },
  {
    id: 'kahve',
    label: 'Kahve & Kafe',
    short: 'Kahve',
    emoji: '☕',
    tagline: 'Üçüncü dalga, çay bahçesi, çalışma köşesi',
    cuisines: ['Kafe', 'Kahve', 'Cafe', 'Coffee', 'Çay'],
    tags: ['kahve', 'coffee', 'kafe', 'çay', 'latte', 'çalışma', 'espresso'],
    places: ['cafe', 'coffee_shop', 'tea_house'],
  },
  {
    id: 'saglikli',
    label: 'Sağlıklı & Vegan',
    short: 'Sağlıklı',
    emoji: '🥗',
    tagline: 'Bowl, salata, vegan, glutensiz',
    cuisines: ['Salata', 'Vejetaryen', 'Vegan', 'Sağlıklı', 'Bowl', 'Fit', 'Diyet'],
    tags: ['salata', 'sağlıklı', 'vegan', 'vejetaryen', 'diyet', 'bowl', 'fit', 'glutensiz', 'protein'],
    places: ['vegetarian_restaurant', 'vegan_restaurant'],
  },
  {
    id: 'gece',
    label: 'Gece Avı',
    short: 'Gece',
    emoji: '🌙',
    tagline: 'Geç saatte açık, paket getiren',
    hours: [22, 5],
    cuisines: ['Döner', 'Burger', 'Pizza', 'Fast Food', 'Kebap', 'Çorba', 'Paket Servis', 'Delivery', 'Kokoreç'],
    tags: ['gece', '24 saat', 'geç', 'late', 'çorba', 'paket', 'fast-food', 'kokoreç'],
    places: ['fast_food_restaurant', 'meal_delivery', 'meal_takeaway'],
    openNow: true,
  },
  {
    id: 'hepsi',
    label: 'Serbest Av',
    short: 'Hepsi',
    emoji: '🎯',
    tagline: 'Kategori yok, her şey masada',
    cuisines: [],
    tags: [],
    places: ['restaurant', 'cafe', 'meal_takeaway', 'meal_delivery'],
    all: true,
  },
];

const BY_ID = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Kategoriyi id ile getir (bilinmiyorsa null) */
function getCategory(id) {
  if (!id) return null;
  return BY_ID[String(id).toLowerCase()] || null;
}

/** Bir restoran bu kategoriye giriyor mu? (DB kayıtları için) */
function matchCategory(restaurant, cat) {
  if (!cat || cat.all) return true;
  const cuisine = String(restaurant.cuisine || '').toLowerCase();
  const tags = (restaurant.tags || []).map(t => String(t).toLowerCase());
  const placeTypes = (restaurant.place_types || []).map(t => String(t).toLowerCase());
  const catIds = restaurant.category_ids || [];

  if (catIds.includes(cat.id)) return true;
  if (cat.cuisines.some(c => cuisine.includes(c.toLowerCase()))) return true;
  if (cat.tags.some(t => tags.some(tag => tag.includes(t.toLowerCase())))) return true;
  if (cat.places.some(p => placeTypes.includes(p))) return true;
  return false;
}

/** Bir restoranın girdiği tüm kategori id'leri (sync sırasında etiketlemek için) */
function classify(restaurant) {
  return CATEGORIES.filter(c => !c.all && matchCategory(restaurant, c)).map(c => c.id);
}

/** NeDB/Mongo için ortak sorgu parçası (cuisine/tags/category_ids) */
function buildQuery(cat) {
  if (!cat || cat.all) return null;
  const or = [{ category_ids: cat.id }];
  if (cat.cuisines.length) {
    or.push({ cuisine: { $regex: cat.cuisines.map(escapeRe).join('|'), $options: 'i' } });
  }
  if (cat.tags.length) {
    or.push({ tags: { $in: cat.tags.map(t => new RegExp(escapeRe(t), 'i')) } });
  }
  if (cat.places.length) {
    or.push({ place_types: { $in: cat.places } });
  }
  return { $or: or };
}

/** Frontend'e giden hafif şekil */
function publicShape(cat) {
  return {
    id: cat.id,
    label: cat.label,
    short: cat.short,
    emoji: cat.emoji,
    tagline: cat.tagline,
    hours: cat.hours || null,
    all: !!cat.all,
  };
}

module.exports = { CATEGORIES, getCategory, matchCategory, classify, buildQuery, publicShape };
