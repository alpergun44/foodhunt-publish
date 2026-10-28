/**
 * FoodHunt — İstanbul'un 39 ilçesi: tarama merkezleri
 *
 * lat/lng: ilçenin yoğun (restoran) merkezi — idari merkez değil.
 * cover:   merkez etrafında taranacak yarıçap (km). Kırsal ilçelerde küçük tutuldu;
 *          tarama oraya değil, insanların yemek yediği çekirdeğe gider.
 * tier:    1 = ilk dalga (yoğun), 2 = ikinci dalga, 3 = kırsal/düşük yoğunluk
 */
const ISTANBUL_DISTRICTS = [
  // ── Avrupa yakası
  { ilce: 'Beyoğlu',        lat: 41.0330, lng: 28.9780, cover: 2.5, tier: 1 },
  { ilce: 'Beşiktaş',       lat: 41.0480, lng: 29.0100, cover: 3.0, tier: 1 },
  { ilce: 'Şişli',          lat: 41.0600, lng: 28.9870, cover: 3.0, tier: 1 },
  { ilce: 'Fatih',          lat: 41.0150, lng: 28.9500, cover: 3.0, tier: 1 },
  { ilce: 'Kağıthane',      lat: 41.0780, lng: 28.9700, cover: 2.5, tier: 2 },
  { ilce: 'Sarıyer',        lat: 41.1100, lng: 29.0400, cover: 4.0, tier: 2 },
  { ilce: 'Eyüpsultan',     lat: 41.0480, lng: 28.9330, cover: 2.5, tier: 2 },
  { ilce: 'Bakırköy',       lat: 40.9800, lng: 28.8720, cover: 3.0, tier: 1 },
  { ilce: 'Zeytinburnu',    lat: 41.0050, lng: 28.9000, cover: 2.0, tier: 2 },
  { ilce: 'Bahçelievler',   lat: 41.0000, lng: 28.8600, cover: 2.5, tier: 2 },
  { ilce: 'Bağcılar',       lat: 41.0390, lng: 28.8570, cover: 2.5, tier: 2 },
  { ilce: 'Güngören',       lat: 41.0190, lng: 28.8780, cover: 2.0, tier: 2 },
  { ilce: 'Esenler',        lat: 41.0430, lng: 28.8760, cover: 2.0, tier: 2 },
  { ilce: 'Bayrampaşa',     lat: 41.0400, lng: 28.9100, cover: 2.0, tier: 2 },
  { ilce: 'Gaziosmanpaşa',  lat: 41.0580, lng: 28.9120, cover: 2.5, tier: 2 },
  { ilce: 'Sultangazi',     lat: 41.1050, lng: 28.8700, cover: 2.5, tier: 2 },
  { ilce: 'Başakşehir',     lat: 41.0930, lng: 28.8020, cover: 3.5, tier: 2 },
  { ilce: 'Küçükçekmece',   lat: 41.0000, lng: 28.7800, cover: 3.0, tier: 2 },
  { ilce: 'Avcılar',        lat: 40.9800, lng: 28.7200, cover: 3.0, tier: 2 },
  { ilce: 'Esenyurt',       lat: 41.0300, lng: 28.6750, cover: 3.5, tier: 2 },
  { ilce: 'Beylikdüzü',     lat: 41.0020, lng: 28.6420, cover: 3.5, tier: 2 },
  { ilce: 'Büyükçekmece',   lat: 41.0200, lng: 28.5900, cover: 3.0, tier: 3 },
  { ilce: 'Arnavutköy',     lat: 41.1850, lng: 28.7400, cover: 2.5, tier: 3 },
  { ilce: 'Çatalca',        lat: 41.1430, lng: 28.4620, cover: 2.0, tier: 3 },
  { ilce: 'Silivri',        lat: 41.0730, lng: 28.2460, cover: 3.0, tier: 3 },
  // ── Anadolu yakası
  { ilce: 'Kadıköy',        lat: 40.9870, lng: 29.0360, cover: 3.5, tier: 1 },
  { ilce: 'Üsküdar',        lat: 41.0250, lng: 29.0300, cover: 3.0, tier: 1 },
  { ilce: 'Ataşehir',       lat: 40.9850, lng: 29.1100, cover: 3.0, tier: 1 },
  { ilce: 'Ümraniye',       lat: 41.0250, lng: 29.0970, cover: 3.0, tier: 1 },
  { ilce: 'Maltepe',        lat: 40.9330, lng: 29.1350, cover: 3.0, tier: 2 },
  { ilce: 'Kartal',         lat: 40.8970, lng: 29.1900, cover: 3.0, tier: 2 },
  { ilce: 'Pendik',         lat: 40.8780, lng: 29.2340, cover: 3.5, tier: 2 },
  { ilce: 'Tuzla',          lat: 40.8160, lng: 29.3010, cover: 3.5, tier: 1 },
  { ilce: 'Sancaktepe',     lat: 41.0020, lng: 29.2310, cover: 2.5, tier: 2 },
  { ilce: 'Sultanbeyli',    lat: 40.9600, lng: 29.2670, cover: 2.5, tier: 2 },
  { ilce: 'Çekmeköy',       lat: 41.0350, lng: 29.1750, cover: 2.5, tier: 2 },
  { ilce: 'Beykoz',         lat: 41.1250, lng: 29.0950, cover: 3.0, tier: 2 },
  { ilce: 'Şile',           lat: 41.1760, lng: 29.6130, cover: 2.0, tier: 3 },
  { ilce: 'Adalar',         lat: 40.8760, lng: 29.0910, cover: 2.0, tier: 3 },
];

module.exports = { ISTANBUL_DISTRICTS };
