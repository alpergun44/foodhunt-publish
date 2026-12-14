# FoodHunt — Launch-Ready MVP

**"Ne yesem?" sorusunu 60 saniyede bracket turnuvasıyla çöz.**

## Quick Start

### Backend
```bash
cd backend
npm install
node server.js
# → http://localhost:3001
```

### Frontend
```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

## Av Sahaları & İstanbul Places Senkronizasyonu (v3)

FoodHunt artık bir **yemek yakalama rehberi**: kullanıcı bir av sahası (kategori) seçer,
etrafındaki restoranlar özellikleriyle (puan, yorum sayısı, fiyat, mesafe, açık/kapalı, imza ürünler)
ikili eşleşir, kazanan "yakalanır".

- Kategori tanımları tek yerde: `backend/config/categories.js` (`/api/categories` ile frontend'e gider)
- `/api/catalog?category=kebap&lat=&lng=&radius=` ve `/api/nearby?...&category=` kategori filtresi alır
- Foto proxy: `/api/places/photo/:name` (anahtar gizli, 7 gün cache)

**Batch pipeline (İstanbul, 39 ilçe):**

```bash
cd backend
node scripts/sync-istanbul.js --plan                  # sadece plan + maliyet tahmini (çağrı yok)
node scripts/sync-istanbul.js --districts Kadıköy,Tuzla --max-calls 300
```

Otomatik koşu için `.env`: `PLACES_SYNC_ENABLED=true`, `PLACES_SYNC_INTERVAL_HOURS=168`,
`PLACES_SYNC_MAX_CALLS=1500`. Bütçe kapağı dolunca koşu durur; bir sonraki koşu kaldığı ilçeden
devam eder (round-robin). Admin: `GET /api/admin/sync/status`, `POST /api/admin/sync/run`.

> Not: Nearby Search (Pro SKU) ~ $35 / 1000 çağrı. Tam İstanbul (tier 1+2) ≈ 5.800 çağrı ≈ $200.
> Güncel fiyatı Google Cloud'dan doğrula; `PLACES_SYNC_MAX_CALLS` ile aylık bütçeyi kilitle.

## Admin Panel
- URL: `http://localhost:5173/admin`
- Şifre: `.env` dosyasındaki `ADMIN_PASSWORD` (güçlü bir değer set et — README'ye asla yazma)

## CSV Import Formatı
Admin panelinden `Şablon İndir` butonu ile örnek CSV indir.

Zorunlu sütun: `name`
Opsiyonel: `cuisine, area, price_level, rating, calories_min, calories_max, yemeksepeti_link, getir_link, trendyol_link, image_url, description`

## GA4 Kurulumu
`frontend/index.html` içindeki `GA_MEASUREMENT_ID` değerini kendi GA4 ölçüm ID'nle değiştir.

## Deploy
- **Frontend:** Vercel (root: `frontend/`, build: `npm run build`, output: `dist/`)
- **Backend:** Railway / Render / Fly.io
- **Env:** `ADMIN_PASSWORD`, `PORT`, `ALLOWED_ORIGINS` set et

## MongoDB'ye Geçiş (NeDB → Mongo)
1. MongoDB Atlas'ta cluster + database oluştur
2. `backend/.env` → `MONGO_URI=mongodb+srv://...` ekle
3. `cd backend && node scripts/migrate-nedb-to-mongo.js`
4. Doğrulama çıktısını kontrol et → `.env`'e `DB_TYPE=mongo` ekle → server'ı yeniden başlat

⚠️ Prod'da NeDB kullanma: ephemeral filesystem'de (Railway vb.) her deploy'da veri silinir.

## Özellikler (v2.0)
- ✅ Bracket turnuvası (8 veya 16 restoran)
- ✅ Filtre: bölge + mutfak
- ✅ Deeplink: Yemeksepeti / Getir / Trendyol
- ✅ Sonucu paylaş (WhatsApp, Twitter, kopyala)
- ✅ Food Radio (mini player)
- ✅ İlham kartları
- ✅ GA4 + backend analytics
- ✅ Admin panel: CRUD + CSV import + fotoğraf yükleme
- ✅ KVKK / Kullanım Şartları / Çerez sayfaları
- ✅ Mobile-first responsive
- ✅ Dark theme
