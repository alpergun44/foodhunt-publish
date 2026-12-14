# FoodHunt Pazarlama Beyni — Tasarım

**Tarih:** 2026-12-14 · **Kurucular:** Adnan Alpergün, Kutluhan Gök · **Durum:** Taslak, kurucu onayı bekliyor
**Bağlı belge:** `2026-12-08-foodhunt-product-design.md` (ürün tanımı)

## 1. Niyet
CMO kararlarını otomatikleştirmek. Ne anlatılacağına, hangi açıdan ve ne zaman anlatılacağına sistem karar verir. Kurucular yalnızca hazır gönderiyi (görsel + metin) onaylar ve kendi hesaplarından **elle paylaşır**. Sistem neyi pazarlaması gerektiğini uygulamanın gerçek verisinden çıkarır ve hangi gönderinin **kullanıcı getirdiğine** bakarak öğrenir. İçerik, FoodHunt'ın ne olduğunu doğal bir dille anlatır; yapay zekâ üretimi gibi durmaz.

## 2. Hedefler
- Sistemin **ilk çıktısı lansman paketi**: lansmandan 7 gün önce başlayıp 7 gün sonrasına kadar süren, kullanıcı getirmeye yönelik hamle listesi (gönderiler + kurucu eylemleri: WhatsApp grupları, restoranlara mesaj vb.). Her hamlenin kendi takip kodu olur, böylece öğrenme ilk günden başlar.
- Lansmandan sonra haftalık gönderi paketi (varsayılan 5 gönderi/hafta) onay kuyruğuna düşer.
- Tek başarı ölçütü: **gönderiden gelen kullanıcı**. Önce web'de oyun başlatma, ardından App Store tıklaması. Beğeni ikincil bilgidir.
- Onay bir gönderi için en fazla bir dakika sürer: gör, onayla, indir/kopyala, paylaş, "paylaştım" işaretle.

## 3. Hedef dışı
- Platformlara otomatik yayınlama (platform API'leri ya da aracı servisler). Kurucular elle paylaşır.
- Ücretli reklam ve influencer yönetimi.
- v1'de video kurgusu. Sistem video için çekim listesi ve ekran yazısı üretir; çekimi kurucu yapar.

## 4. Anti-hedefler (çalışsa bile başarısızlık sayılır)
- **AI slop:** üretilmiş yemek ya da insan görseli; "lezzet şöleni", "damakları şenlendiren" türü klişe metin; emoji yığını; her gönderide aynı kalıp.
- Kanıtsız iddia: "en iyi", uydurma istatistik. Her sayı uygulama verisinden gelir ve kaynağı kartta görünür.
- İzinsiz restoran adı ya da fotoğrafı; Google'dan gelen içerik (puan, foto); sipariş platformlarıyla ortaklık iması.
- Kurucu onayı olmadan bir şeyin dışarı çıkması.
- Ham konum ya da kişisel veri içeren içerik veya link.

## 5. Kısıtlar
- **KVKK:** sinyal katmanı yalnızca toplulaştırılmış veri kullanır (ilçe/hücre × mutfak × saat). En az 20 oyunun altındaki kırılımlar içerikte kullanılmaz.
- **Reklam mevzuatı:** karşılıklı işbirliği içeren içeriklerde #reklam / #işbirliği etiketi zorunlu.
- **Platform gerçeği:** Instagram gönderi açıklamasındaki link tıklanmaz. Story link çıkartması, X, WhatsApp ve TikTok profil linki tıklanır.
- **Maliyet:** sabit gider bütçesi ~$150/ay. Model maliyeti haftalık pakette birkaç dolar düzeyinde kalmalı.
- **Ölçümün sınırı:** iOS'ta App Store'dan indirme, gönderiye kesin olarak bağlanamaz. Kesin ölçüm web'deki oyun başlatmadır; indirme tarafında tıklama sayısı ve zaman penceresi kullanılır.

## 6. Yaklaşımlar
| | Yaklaşım | Artı | Eksi | Karar |
|---|---|---|---|---|
| A | Beyin + doğrudan platform API'leriyle otomatik paylaşım | Ek ücret yok, tam kontrol | Her platformda ayrı inceleme; TikTok denetimsiz uygulamada gizli paylaşım; haftalar sürer | Elendi |
| B | Notion'a taslak yazan zamanlanmış görev + planlama aracı | Bu gece çalışır | Takip ve öğrenme elle; öğrenen altyapı değil | Elendi |
| C | Beyin bizde, paylaşım aracı serviste | Lansmanda paylaşım | Aylık ücret, bütçeyi zorlar | Elendi |
| **D** | **Beyin bizde, kurucular elle paylaşır** | Ücret ve inceleme yok; her gönderi insan elinden geçer; bu hafta kurulabilir | Paylaşım kurucunun zamanını alır; Instagram'da gönderi bazlı ölçüm zayıf | **Seçildi (kurucular)** |

## 7. Nasıl çalışır (seçilen yaklaşım D)

### 7.1 Sinyal katmanı — "ne anlatılacak"
- Kaynak: mevcut `events` tablosu (`backend/routes/public.js:255`; `area`, `cuisine`, `game_type`, `game_complete`), katalog (ilçe, mutfak, restoran sayısı), ürün tanımı.
- Haftalık özet: ilçe × mutfak kazananları, saat dağılımı, oyun tipi oranları, grup odası kullanımı.
- Lansman öncesi oyun verisi olmadığından lansman paketi yalnızca katalog ve ürün tanımına dayanır. Bu pakette kullanım istatistiği kullanılmaz.

### 7.2 Açı bankası — "hangi açıdan"
Her açı ürünle ilgili gerçek bir şeye dayanır ve bir ağırlık taşır. Başlangıç listesi:
1. Kararsızlık anı ("ne yesek" sahnesi)
2. Grup kararı / grup odası
3. Sadece açık restoran garantisi
4. Haftanın ilçe verisi (gerçek sayı)
5. İzinli restoranın öne çıkarılması
6. Nasıl çalışır (30 saniyede)
7. Kurucu sesi: kim yapıyor, neden

Açı ekleme ve çıkarma kurucuların işidir. Sistem yeni açı önerebilir ama kendi başına ekleyemez.

### 7.3 Seçici — "ne zaman, hangi kanal"
- Her hafta açı × format (tek görsel, carousel, story, X metni, WhatsApp metni, video çekim listesi) × kanal × saat kombinasyonlarını ağırlıklara göre seçer.
- Seçimlerin %20'si keşif içindir: az denenmiş kombinasyonlar.
- Aynı açı art arda iki kez seçilmez.

### 7.4 Üretici — metin
- Claude API metni yazar. Elindekiler: marka ses rehberi, yasaklı ifade listesi, o haftanın gerçek sayıları, açının tanımı.
- **Slop filtresi** iki katmanlıdır: (1) kural tabanlı kontrol (yasaklı kelimeler, emoji sınırı, kanıtsız üstünlük kalıpları, verideki sayılarla eşleşmeyen rakamlar); (2) ikinci model kontrolü ("bir İstanbullu arkadaşın yazacağı gibi mi?"). Filtreden geçemeyen taslak kuyruğa düşmez, yeniden yazılır.

### 7.5 Görsel — şablon, üretim değil
- Sabit marka şablonları (HTML → PNG, sunucuda çizilir).
- Malzeme yalnızca şunlardan gelir: kurucuların yüklediği uygulama ekran görüntüleri ve ekran kayıtları, izin bayrağı açık restoran fotoğrafları, gerçek sayılar, düz tipografi.
- Yapay zekâ görsel üretmez. Yalnızca şablonu seçer ve doldurur.

### 7.6 Onay kuyruğu — admin panelinde "Pazarlama" sekmesi
- Her kartta: görsel, metin, kanal, önerilen saat, takip linki, sayıların kaynağı.
- Kart üzerinde yapılabilecekler: **Onayla**, **Reddet** (sebep seçilir: "yapay duruyor", "yanlış bilgi", "zamanı değil", "beğenmedim"), **Düzenle** (metni değiştir).
- Onaylanan kartta: görseli indir, metni kopyala, paylaştıktan sonra "paylaştım" işaretle ve gönderi linkini yapıştır.
- Reddetme sebepleri ve yapılan düzenlemeler de öğrenme sinyalidir: sistem kurucuların zevkini öğrenir.

### 7.7 Takip
- Her gönderiye bir kısa kod verilir: `/g/:kod`. Bu link tıklamayı kaydeder ve kullanıcıyı web'deki oyuna yönlendirir; web oyununda App Store bağlantısı da bulunur.
- Web'deki oyun başlatma olayı bu kodu taşır. Böylece kesin bir eşleşme sağlanır.
- **Instagram/TikTok gönderisi:** profil linki "son gönderi" koduna yönlenir. Paylaşımdan sonraki 48 saatteki gelişler o gönderiye yazılır (yaklaşık ölçüm). Story'lerde gönderiye özel link çıkartması kullanılır.
- Linkte kişisel veri yoktur. Kod rastgele bir kimliktir.

### 7.8 Öğrenme
- Her pazartesi her gönderi için bir skor hesaplanır: linkten gelen oyun başlatma (kesin ise tam ağırlık, zaman penceresine dayanıyorsa yarım ağırlık) + App Store tıklaması.
- Açı, format, kanal ve saat ağırlıkları bu skorla güncellenir.
- Pazartesi raporu kuruculara gider: neyin kullanıcı getirdiği, neyin getirmediği, bu hafta neyin deneneceği.

### 7.9 Lansman paketi
- Sistemin ilk çalıştırması bir lansman paketi üretir: T−7 ile T+7 arası hamleler.
  - Gönderiler.
  - Kurucu eylemleri: kişisel WhatsApp grupları, restoranlara bilgilendirme mesajı, topluluk paylaşımları.
- Her hamlenin takip kodu, önerilen saati ve sorumlusu (Adnan / Kutluhan) olur.
- Kurucular paketi kart kart onaylar. Reddedilen hamlelerin yerine sistem yenisini önerir.

## 8. Güvenlik ve uyum
- Claude API anahtarı yalnızca sunucudadır. Pazarlama uçları admin yetkisi ister ve hız sınırlıdır.
- `/g/:kod` hız sınırlıdır. Bot tıklamaları basit kurallarla ayıklanır.
- Yüklenen görseller: tür ve boyut doğrulaması, EXIF (konum) verisi silinir.
- İstem enjeksiyonuna karşı: modele yalnızca sayısal özetler ve doğrulanmış katalogdaki alanlar gider. Kullanıcı tarafından yazılmış serbest metin hiçbir zaman istemin içine girmez.
- Restoran adı ve fotoğrafı yalnızca katalogda `pazarlama_izni = true` ise kullanılabilir.

## 9. Mevcut kod üzerine
- **Var:** `events` tablosu ve olay ucu, admin rotaları ve paneli, web istemcisi.
- **Eksik:**
  - Pazarlama tabloları (açılar, taslaklar, takip kodları, skorlar).
  - Haftalık iş (cron).
  - Claude API entegrasyonu.
  - Şablon çizici.
  - Admin "Pazarlama" sekmesi.
  - `/g/:kod` yönlendirmesi.
  - Web oyununda kodun olaylara taşınması.
  - Katalogda `pazarlama_izni` alanı.

## 10. Claude'un verdiği kararlar (kurucular düzeltebilir)
- Haftalık ritim 5 gönderi, keşif oranı %20.
- Video v1'de yalnızca çekim listesi + ekran yazısı olarak üretilir.
- KVKK eşiği: 20 oyunun altındaki kırılım içerikte kullanılmaz.
- Instagram ölçümü 48 saatlik pencereyle yarım ağırlıkla sayılır.
- Yeni açıyı sistem önerir, kurucu ekler.
- **"Gönderiden gelen kullanıcı"** = web'de oyun başlatan tekil oturum. Kod tarayıcıda 7 gün saklanır, son tıklanan kod sayılır.
- **Onay:** iki kurucudan biri tek başına onaylayabilir. Kartta kimin onayladığı görünür.
- **Pazartesi raporu** admin panelinde görünür. Yeni e-posta ya da Notion entegrasyonu yoktur.
- **Marka ses rehberi ve yasaklı ifade listesi:** ilk taslağı Claude yazar, kurucular düzeltip onaylar. Üretici bu belge onaylanmadan çalışmaz.
- **Katalog:** pazarlama yalnızca doğrulanmış katalogdaki kayıtları kullanır (ürün tasarımı, yaklaşım C). Google'dan gelen alanlar hiçbir içerikte kullanılmaz. Doğrulanmış katalog hazır olmadan restoran adı geçen içerik üretilmez; lansman paketi ürün tanımına ve ilçe düzeyindeki sayılara dayanır.
- **Ön koşul:** `game_start` olayının ham konum kaydetmesi, takip kodu eklenmeden önce düzeltilir. Böylece kodlar ham konumla aynı kayıtta durmaz.
- `/g/:kod` misafir olarak oynanabilen web oyununa yönlendirir (ürün tasarımı: misafir oyun serbest, lansman iOS + web).

## 11. Kuruculara açık sorular
(Mühendis kontrolünden sonra doldurulacak.)

## 12. Uygulayıcıya bırakılanlar
Şablon çizim aracı (ör. Satori veya başsız tarayıcı), ağırlık güncelleme formülü (ör. Thompson örnekleme), model seçimi ve istem metinleri, tablo şeması, cron altyapısı.
