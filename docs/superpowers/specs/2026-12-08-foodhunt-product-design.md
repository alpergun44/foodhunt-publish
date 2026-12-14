# FoodHunt — Ürün Tasarımı (onaylı tanım)

**Tarih:** 2026-12-08 · **Kurucular:** Adnan Alpergün, Kutluhan Gök · **Durum:** Tanım onaylandı ($4,99 fiyatıyla)

## 1. Niyet ve neden
İstanbul'da "ne yesem?" kararsızlığını 1 dakikada, oyunla çözmek. Kullanıcı konumunu ve yarıçapını seçer; çevresindeki **açık ve onaylı** restoranlar **32'li eleme turnuvası** veya **swipe (sağ = isterim, sol = geç)** ile yarışır; kazanan için anında aksiyon sunulur.

## 2. Hedefler
- Lansman kapsamı: **sadece İstanbul**.
- Kazanan ekranı: **yol tarifi** (ücretsiz Google Maps URL, `destination_place_id`), **telefon** (tek dokunuş `tel:`), **ismi kopyala + sipariş uygulamasını aç** (Yemeksepeti / Getir / Trendyol). Doğrudan arama linkleri ancak her platformda gerçek cihazda doğrulanırsa açılır; aksi hâlde kopyala + uygulamayı aç.
- Oyun başı marjinal maliyet ≈ 0.
- Freemium → premium dönüşümü **özellik bazlı sınırlarla**.

## 3. Hedef dışı (şimdilik)
- İstanbul dışı şehirler. Haftalık plan. Tek seferlik "Grup Geçişi". Ücretli kullanıcı edinimi (CPI tavanı ~2,5 TL; ücretli kanallar payback'i bozar). Restoran B2B satışı (90 gün sonrası).

## 4. Anti-hedefler (çalışsa bile başarısızlık sayılır)
- Kapalı restoranı kazanan olarak göstermek.
- Google Maps Platform şartlarını ihlal edip API erişimini riske atmak.
- Parayla kazananı belirlemek (sponsorlu içerik yalnızca etiketli ve kazanma şansını değiştirmeden).
- İstemcinin "premium'um" beyanına güvenmek; ham konum verisi saklamak (KVKK).

## 5. Kısıtlar
- **Google şartları:** yalnızca `place_id` süresiz saklanabilir; lat/lng ≤ 30 gün; isim, puan, telefon, saat gibi içerik kalıcı önbelleklenemez. *(2024-04-22 sürümüne göre; güncel metin uygulama öncesi yeniden doğrulanacak.)*
- **Mağazalar:** iOS/Android dijital abonelik mağaza içi ödeme ile; komisyon %15 (küçük işletme programı) varsayımı. KDV %20 fiyata dahil.
- **Kur:** 1 USD ≈ 50 TL (Aralık 2026 varsayımı).

## 6. Yaklaşımlar (veri/maliyet mimarisi)
| | Yaklaşım | Artı | Eksi | Karar |
|---|---|---|---|---|
| A | Her oyunda canlı Google sorgusu | Basit, taze | Oyun başı ~$0,07; kullanıcıyla doğrusal büyür | Elendi |
| B | Paylaşılan hücre önbelleği (Google verisi saklanır) | %90+ tasarruf | Şart ihlali riski; bayat saat → kapalı restoran | Elendi |
| **C** | **Kendi kataloğumuz + Google sadece keşif** | Maliyet ~sabit; kural uyumlu; kendi popülerlik verimiz | Google puanı gösterilemez; katalog operasyonu gerekir | **Seçildi** |

### C'nin ayrıntıları (kurucular karar verdi)
- Aylık toplu tarama ile yeni `place_id` keşfi (Pro SKU; ayda 5.000 ücretsiz çağrı — güncel fiyat Cloud konsolundan teyit edilecek).
- **Hibrit onay:** otomatik filtre + admin panelinden elle onay. İsim, telefon, saat, kategori **bizim doğrulanmış verimiz** olarak tutulur.
- **Hücre destesi (Spotify benzeri paylaşım):** İstanbul ~500 m hücrelere bölünür; hücre × saat dilimi için aday destesi hazırlanır, aynı bölgedeki kullanıcılar paylaşır. Google çağrısı yok.
- **Açık/kapalı kontrolü** oyunun başladığı dakikada kendi saat verimizle yapılır.
- Oyun sonuçları → kendi **FoodHunt skoru** ve popülerlik sinyali (Google puanı yerine).

## 7. Gelir modeli (kurucular karar verdi)
- **Ücretsiz:** reklamlı (oyun sonu interstitial, sıklık sınırlı), 16'lı turnuva, tek kişilik oyun.
- **Premium:** aylık **$4,99 → 249,99 TL**, yıllık **$39,99 → 1.999,99 TL** (7 gün deneme sadece yıllıkta), Aile Paylaşımı açık.
  - Premium özellikler: 32'li turnuva ve tam swipe, **grup odası kurma** (davetliler ücretsiz katılır), geçmiş + "son yediklerimi çıkar", gelişmiş filtreler (bütçe, diyet, sadece açık), reklamsız.
- Net (abone başı): aylık ~177 TL ($3,54), yıllık ~1.417 TL.
- TL fiyatı çeyreklik kura göre gözden geçirilir; mevcut aboneler bir dönem korunur.
- İlk 30 gün: $4,99 vs $6,99 A/B testi; karar metriği **paywall görüntüleme başına gelir**.
- Model ve varsayımlar: `scratchpad/usd_pricing.py` (baz: 2.000 MAU, %25/ay büyüme, ayda 6 reklam gösterimi, $1,5 eCPM). Hedef: 100 bin TL/ay net ≈ 565 aktif abone.

## 8. Güvenlik ve uyum (zorunlu)
- Abonelik makbuzu **sunucuda** App Store / Google Play ile doğrulanır.
- Analitikte ham lat/lng yerine yalnızca hücre ID'si (şu an `game_start` ham konum logluyor — düzeltilecek).
- Google API anahtarı sunucuda, IP + API kısıtlı, bütçe kotası ve alarm.
- Oyun oluşturma: cihaz + kullanıcı bazlı hız sınırı.
- Mevcut `services/sync.js` Google'dan isim/puan/telefonu kalıcı yazıyor → C mimarisine geçişte kaldırılacak.
- Repo uyarısı: git index'te 91 dosya "silinmiş" olarak stage'li (dosyalar diskte duruyor). Commit öncesi düzeltilmeli.

## 9. Mevcut kod (v2.5) üzerine kurulacak
Var: 8/16'lı bracket, yarıçap seçimi, Places nearby + İstanbul batch, Firebase auth, deeplinkler, Capacitor (iOS), `plan: 'premium'` alanı.
Eksik: 32'li bracket, swipe modu, grup odası, reklam SDK, mağaza abonelik + sunucu doğrulaması, hücre destesi, açık/kapalı motoru, katalog onay akışı.

## 10. Claude'un verdiği kararlar (kurucular düzeltebilir)
- **Mevcut veri:** Google kaynaklı isim/puan/telefon/saat alanları silinir; yalnızca `place_id` ve FoodHunt'ın kendi alanları (sipariş linkleri, etiketler) kalır, kayıtlar yeniden doğrulama kuyruğuna girer.
- **Saati doğrulanmamış restoran** hiçbir desteye girmez (anti-hedef 1'in garantisi).
- **Ücretsiz katman:** 16'lı turnuva + 20 kartlık swipe; günlük 3 oyun limiti güvenlik sınırı olarak kalır (A/B ile ayarlanır).
- **Giriş:** ücretsiz oyun misafir olarak oynanabilir; premium, grup odası kurma ve geçmiş için hesap zorunlu (makbuz hesaba bağlanır).
- **Görseller:** Google fotoğrafı kullanılmaz; kategori illüstrasyonu + kendi/restorandan alınan fotoğraf.
- **Sponsorlu içerik:** lansman kapsamı dışında.

## 11. Lansman kapsamı (kurucular onayladı, 2026-12-08)
1. **Katalog:** ~300 restoran; Kadıköy, Beşiktaş, Şişli, Ataşehir, Üsküdar. Admin panelinde Google bilgisi canlı görüntülenir (saklanmaz); ekip restoranın kendi sitesi/telefonu ile teyit edip isim, telefon, saat ve kategoriyi kendisi girer. Saati doğrulanmamış restoran desteye girmez.
2. **Grup odası:** davetliler uygulamasız **web linkiyle** katılır; oda en fazla **8 kişi**; her eşleşmede **çoğunluk oyu** kazanır (eşitlikte oda sahibi belirler). Odayı yalnızca premium kullanıcı kurar.
3. **Platform:** lansman **iOS + web**; Android lansmandan 2–3 hafta sonra.

## 12. Uygulayıcıya bırakılanlar
Hücre geometrisi (geohash vs H3), deste boyutu/yenileme sıklığı, reklam SDK seçimi, abonelik kütüphanesi (ör. StoreKit 2 / Play Billing ya da bir aracı), skor formülü.
