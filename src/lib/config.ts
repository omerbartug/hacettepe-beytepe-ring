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
 * 130 hattındaki durak sıra numaralarının (`durak_sira_no`) öğrencilerin günlük dildeki karşılıkları.
 * EGO'nun resmi durak adları kampüs içi kullanımdan farklı olduğu ve "X durak uzakta" bilgisi
 * yeterince anlamlı olmadığı için kartlarda doğrudan aracın bulunduğu bu konum gösterilir.
 * İleride dönüş durakları (9+) eklenecekse yalnızca bu tabloya yeni satır eklenir.
 */
export const LINE_STOP_LABELS: Readonly<Record<number, string>> = {
  1: "Teknokent",
  2: "Hukuk Fakültesi",
  3: "Gün Hastanesi",
  4: "ATM / Main Durak",
  5: "Emine Şerife",
  6: "Nizamiye",
  7: "Metroya doğru yolda",
  8: "Metroda",
};

/**
 * Sunucu tarafı önbellek süresi (saniye).
 * Aynı anda onlarca öğrenci QR okutsa bile EGO'ya en fazla bu aralıkta bir istek gider.
 */
export const CACHE_TTL_SECONDS = 10;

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
 */
export const FEATURES = {
  showOccupancy: true,
} as const;
