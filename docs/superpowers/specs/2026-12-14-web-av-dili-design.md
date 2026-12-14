# FoodHunt Web: Av dili + canlı Google verisi (kısa tasarım)

**Tarih:** 2026-12-14 · **Durum:** Kurucu onayladı (2026-12-14) · **Bağlı:** `2026-12-08-foodhunt-product-design.md`, tasarım tuvali https://claude.ai/artifact/J74L8MAcRTVefexDo3XLWG

## Niyet
Bu gece çalışan bir web sitesi. Kullanıcı çevresindeki açık, iyi puanlı, gerçek restoranlarla iki oyundan birini oynar: kaydırma (sonunda beğendiklerinin listesi) ya da 16'lı / 32'li turnuva. Görsel dil onaylı "Av dili". Yalnızca İstanbul Anadolu yakasında çalışır.

## Hedefler
- Anadolu yakası dışındaki konumda oyun başlamaz; anlaşılır mesaj gösterilir.
- Puan, yorum sayısı ve fotoğraf Google Places (New) üzerinden **canlı** gelir (kurucu kararı 2026-12-14).
- Sıralama: puan ve yorum sayısının birlikte tartıldığı skor (az yorumlu yüksek puan öne geçmez).
- Ekranlar: karşılama → av sahası (harita, açık mekan sayısı, kategori, Kaydır/16/32) → oyun → kazanan (yol tarifi, arama, ismi kopyala + sipariş uygulaması).
- 32'li ve tam kaydırma, web'de ödeme gelene kadar herkese açık, "Premium" rozetiyle (Claude'un önerisi, kurucu onayladı).

## Hedef dışı
Ödeme, grup odası, Android, pazarlama beyni, toplu tarama (`sync.js`).

## Anti-hedefler
- Google içeriğini (puan, foto, isim, telefon) veritabanına yazmak ya da uzun süre önbelleklemek.
- Kapalı restoranı göstermek.
- Ham konum kaydetmek.
- Bütçeyi aşan Google çağrısı.

## Kısıtlar ve kararlar
- **Saklama:** yalnızca `place_id`. Fotoğraf proxy'si `Cache-Control: no-store`. Sunucudaki kısa süreli hafıza önbelleği (aynı hücre, birkaç saat) maliyet için kalır; kalıcı depoya yazılmaz.
- **Atıf:** Google verisi gösteren kartlarda "Google Maps" ibaresi; fotoğrafta `authorAttributions` adı.
- **Maliyet koruması:** günlük Nearby çağrısı ve fotoğraf üst sınırı (ortam değişkeni). Aşılırsa kategori görseliyle devam.
- **Fotoğraf:** yalnızca ekrana gelecek kart için yüklenir.
- **Güvenlik düzeltmeleri:** `POST /api/nearby/save` yalnızca admin; `game_start` olayındaki konum hücreye yuvarlanır.
- **Anahtar:** `backend/.env` içindeki `GOOGLE_PLACES_API_KEY`, kurucu tarafından girilir. Anahtar yoksa örnek veriyle (stok fotoğraflar) çalışır.

## Yaklaşım
Tek makul yol: mevcut `services/places.js` ve `/api/nearby` üzerine kurmak. Ayrı bir katalog/ön tarama yaklaşımı (mimari C'nin tam hali) bu gece yetişmez ve canlı puan kararıyla gereksizleşir.

## Uygulayıcıya bırakılanlar
Skor formülünün ayrıntısı, 32 sonuç için çoklu Nearby çağrısı stratejisi, bileşen yapısı, kategori görselleri.
