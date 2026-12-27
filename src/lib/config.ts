import type { Coordinates } from "@/types/ring";

// Uygulamanın tek doğruluk kaynağı (single source of truth).
// Hat, durak, zamanlama ve feature flag gibi "değişebilecek" her değer burada durur;
// başka hiçbir dosyada bu değerler elle (hard-coded) yazılmaz.
// Bu dosya hem sunucu (API route) hem tarayıcı (UI) tarafından import edilir.
// Bu yüzden içine gizli bilgi veya Node'a özgü bir import (örn. `node:https`) KONMAZ.

/** Takip edilen EGO hat numarası. */
export const LINE_NUMBER = "130";

/** Takip edilen durağın EGO numarası. */
export const STOP_ID = "10620";

/** Arayüzde gösterilen durak adı. */
export const STOP_NAME = "Beytepe Metro";

/**
 * Beytepe Metro (10620) otobüs durağının harita üzerindeki sabit koordinatı (OSM doğrulanmış).
 * Saha gözleminde birkaç metrelik ince ayar gerekirse yalnızca burası güncellenir.
 */
export const STOP_COORDINATES: Coordinates = {
  lat: 39.904485,
  lng: 32.733058,
};

/**
 * 130 ring hattının (Teknokent -> Beytepe Metro 10620) başlangıç harita kadraj sınırları.
 * Standart kuzey-yukarı haritada Beytepe Metro üstte, Teknokent altta görünür.
 * Kesirli zoom (`zoomSnap: 0.25`) ile bu sınırlar ekrana boşluksuz ve yakın oturur.
 */
export const LINE_BOUNDS: readonly [Coordinates, Coordinates] = [
  { lat: 39.8608, lng: 32.7305 },
  { lat: 39.9056, lng: 32.7365 },
];

/**
 * Durağı geçmiş (`passed`) bir ringin haritada gri/soluk gösterildikten sonra
 * kendiliğinden kaybolacağı süre (milisaniye).
 */
export const PASSED_BUS_VISIBILITY_MS = 20_000;

/**
 * Harita üzerindeki 60 FPS akıcı otobüs hareketi (interpolation + opsiyonel güzergah akışı) eşikleri.
 * - safeCatchupDurationMs: `FEATURES.useRoutePrediction = false` iken iki gerçek GPS arası hızlı
 *   yakalama süresi (eski 10 sn gecikmeyi 2.5 sn'ye indirir).
 * - blendDurationMs: Tahminli modda yeni GPS'e yumuşak kaynaşma süresi.
 * - maxGpsAgeCompensateSec: EGO `konum_tarihi` yaşı telafi üst tavanı (saniye).
 * - maxCoastDurationSec: Yeni paket gelmeden önce güzergahta frenleyerek süzülme tavanı (saniye).
 * - maxPredictionMeters: Tek turda ileri sürülebilecek maksimum mesafe tavanı (metre).
 * - predictionSpeedFactor: Dur-kalk payı için temkinli hız çarpanı (%75).
 * - minMovingSpeedKmh: Bu hızın altındaki araçlar duruyor sayılır (0 m ileri tahmin).
 * - noMoonwalkMaxBacktrackMeters: Yeni GPS, ekrandaki tahminin bu mesafeden daha az gerisindeyse
 *   otobüs geriye çekilmez; olduğu yerde bekleyip gerçek aracın yetişmesini bekler.
 * - maxSnapDistanceMeters: Araç güzergaha bu mesafeden yakınsa yol kıvrımlarını takip eder.
 * - maxJumpMeters: Tek güncellemede bu mesafe aşılırsa uçmadan doğrudan yerleşir.
 * - minMoveMeters: GPS titreşim eşiği (altındaysa gereksiz hareket başlatılmaz).
 */
export const BUS_ANIMATION = {
  safeCatchupDurationMs: 2_500,
  blendDurationMs: 1_800,
  maxGpsAgeCompensateSec: 12,
  maxCoastDurationSec: 8,
  maxPredictionMeters: 100,
  predictionSpeedFactor: 0.75,
  minMovingSpeedKmh: 5,
  noMoonwalkMaxBacktrackMeters: 140,
  maxSnapDistanceMeters: 90,
  maxJumpMeters: 900,
  minMoveMeters: 1.5,
} as const;

/**
 * Vektör harita altlığı ayarları (OpenFreeMap Positron — %100 ücretsiz, API anahtarsız).
 * Stil çalışma anında `vectorStyle.ts` ile Uber/Martı tarzı saf beyaz zemin + koyu gri yollar
 * görünümüne dönüştürülür ve tüm gereksiz yazı/POI katmanları kapatılır.
 * İleride harita sağlayıcısı değişecekse yalnızca bu nesne güncellenir.
 */
export const MAP_STYLE = {
  url: "https://tiles.openfreemap.org/styles/positron",
  minZoom: 11.5,
  maxZoom: 18.5,
} as const;

/**
 * 130 hattındaki durak sıra numaralarının (`durak_sira_no`) öğrencilerin günlük dildeki karşılıkları.
 * - `isStop: true`: Gerçek kampüs durağı (kartlarda üstünde "Son geçilen durak" etiketi gösterilir).
 * - `isStop: false`: Durak adı değil yol/varış durumu (örn. "Metroya doğru yolda" — üstünde
 *   "Son geçilen durak" yazmaz).
 * İleride dönüş durakları (9+) eklenecekse yalnızca bu tabloya yeni satır eklenir.
 */
export interface LineStopInfo {
  label: string;
  isStop: boolean;
}

export const LINE_STOP_LABELS: Readonly<Record<number, LineStopInfo>> = {
  1: { label: "Teknokent", isStop: true },
  2: { label: "Hukuk Fakültesi", isStop: true },
  3: { label: "Gün Hastanesi", isStop: true },
  4: { label: "ATM / Main Durak", isStop: true },
  5: { label: "Emine Şerife", isStop: true },
  6: { label: "Nizamiye", isStop: true },
  7: { label: "Metroya doğru yolda", isStop: false },
  8: { label: "Metroda", isStop: false },
};

/**
 * Sunucu tarafı önbellek süresi (saniye).
 * Aynı anda onlarca öğrenci QR okutsa bile EGO'ya en fazla bu aralıkta bir istek gider.
 */
export const CACHE_TTL_SECONDS = 7;

/**
 * Tarayıcının /api/ring'e ne sıklıkla soracağı (milisaniye).
 * Önbellek süresiyle aynı tutulur: daha sık sormak yeni veri getirmez, sadece trafik üretir.
 */
export const POLL_INTERVAL_MS = CACHE_TTL_SECONDS * 1000;

/** Kalan süre bu değerin (saniye) altına inince dakika yerine "Gelmek üzere" yazılır. */
export const ARRIVING_THRESHOLD_SECONDS = 40;

/**
 * Kalan süre bu değerin (saniye) altına indiğinde (ve "Gelmek üzere" eşiğinin üstündeyken)
 * ana kartta dakika + saniye canlı geri sayımı gösterilir (3 dk = 180 sn).
 */
export const SECONDS_COUNTDOWN_THRESHOLD_SECONDS = 180;

/**
 * Yeni gelen EGO tahmini ekranda akan süreden bu değerden (saniye) daha az yukarıdaysa
 * geri sayım geri yükseltilmez; yalnızca fark bu eşiği aşarsa (gerçek gecikme) güncellenir.
 */
export const ETA_UPWARD_JITTER_SECONDS = 30;

/**
 * Son başarılı veri bu süreden (saniye) daha eskiyse canlılık göstergesi "Bağlantı zayıf" hâline geçer.
 * 3 polling turu kaçırılmış demektir; ekrandaki süreye artık tam güvenilmemeli.
 */
export const STALE_AFTER_SECONDS = 30;

/**
 * Feature flag'ler: kod silmeden bir özelliği açıp kapatmak için.
 * - showOccupancy: Doluluk rozeti. Saha gözlemi sonucunda veri güvenilmez çıkarsa `false` yapılır.
 * - useRoutePrediction: 130 güzergahı üzerinde 4 kalkanlı (ölçülen hız + no-moonwalk + frenleyen
 *   süzülme + 10620 durağı freni) akıcı konum telafisi. Sahada beğenilmezse `false` yapılıp
 *   doğrudan tahminsiz 2.5 sn hızlı gerçek-GPS yakalama moduna geçilir.
 */
export const FEATURES = {
  showOccupancy: true,
  useRoutePrediction: true,
} as const;
