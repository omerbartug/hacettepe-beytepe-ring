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
 * Sunucu tarafı önbellek süresi (saniye).
 * Aynı anda onlarca öğrenci QR okutsa bile EGO'ya en fazla bu aralıkta bir istek gider.
 */
export const CACHE_TTL_SECONDS = 10;

/**
 * Tarayıcının /api/ring'e ne sıklıkla soracağı (milisaniye).
 * Önbellek süresiyle aynı tutulur: daha sık sormak yeni veri getirmez, sadece trafik üretir.
 */
export const POLL_INTERVAL_MS = CACHE_TTL_SECONDS * 1000;

/**
 * Feature flag'ler: kod silmeden bir özelliği açıp kapatmak için.
 * - showOccupancy: Doluluk rozeti. Saha gözlemi sonucunda veri güvenilmez çıkarsa `false` yapılır.
 */
export const FEATURES = {
  showOccupancy: true,
} as const;
