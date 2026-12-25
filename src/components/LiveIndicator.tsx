// Veri akışının canlılığını ve son güncellemeden bu yana geçen süreyi gösteren durum satırı.
// Kendi içinde saat tutmaz veya `Date.now()` çağırmaz; zamanı üst bileşenden prop olarak alır.

import {
  formatSecondsAgo,
  getElapsedSeconds,
  isDataStale,
} from "@/lib/format";

export interface LiveIndicatorProps {
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). Henüz veri gelmediyse `null`. */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). İlk render'da `null`. */
  nowMs: number | null;
  /** Son yoklama isteği hata verdiyse `true`. */
  hasError?: boolean;
  /** Minimal üst rozet içinde daha küçük tipografiyle gösterim için. */
  compact?: boolean;
}

export function LiveIndicator({
  receivedAtMs,
  nowMs,
  hasError = false,
  compact = false,
}: LiveIndicatorProps) {
  const textSizeClass = compact ? "text-[10px] leading-none" : "text-xs";
  const dotSizeClass = compact ? "h-1.5 w-1.5" : "h-2 w-2";

  // 1. Henüz hiçbir başarılı veri alınamadıysa: ilk yükleme veya bağlantı hatası durumu.
  if (receivedAtMs === null) {
    if (hasError) {
      return (
        <div
          className={`inline-flex items-center gap-1 font-medium text-rose-600 ${textSizeClass}`}
        >
          <span
            aria-hidden="true"
            className={`${dotSizeClass} rounded-full bg-rose-500`}
          />
          <span>{compact ? "Bağlantı yok" : "Bağlantı kurulamadı"}</span>
        </div>
      );
    }

    return (
      <div
        className={`inline-flex items-center gap-1 font-medium text-ink-soft ${textSizeClass}`}
      >
        <span
          aria-hidden="true"
          className={`${dotSizeClass} animate-pulse rounded-full bg-brand-400`}
        />
        <span>{compact ? "Yükleniyor..." : "Canlı veri alınıyor..."}</span>
      </div>
    );
  }

  // 2. İlk veri geldi ama saniyelik saat henüz ilk değerini üretmediyse.
  if (nowMs === null) {
    return (
      <div
        className={`inline-flex items-center gap-1 font-medium text-ink-soft ${textSizeClass}`}
      >
        <span
          aria-hidden="true"
          className={`${dotSizeClass} rounded-full bg-emerald-500`}
        />
        <span>Canlı</span>
      </div>
    );
  }

  // 3. Normal akış: geçen saniyeyi hesapla ve verinin bayatlayıp bayatlamadığını kontrol et.
  const elapsedSeconds = getElapsedSeconds(receivedAtMs, nowMs);
  const agoText = formatSecondsAgo(elapsedSeconds);
  const isWeakConnection = hasError || isDataStale(receivedAtMs, nowMs);

  if (isWeakConnection) {
    return (
      <div
        className={`inline-flex items-center gap-1 font-medium text-amber-700 tabular-nums ${textSizeClass}`}
      >
        <span
          aria-hidden="true"
          className={`${dotSizeClass} rounded-full bg-amber-500`}
        />
        <span>
          {compact ? `Gecikmeli • ${agoText}` : `Bağlantı zayıf • ${agoText}`}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1 font-medium text-ink-soft tabular-nums ${textSizeClass}`}
    >
      <span aria-hidden="true" className={`relative flex ${dotSizeClass}`}>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span
          className={`relative inline-flex ${dotSizeClass} rounded-full bg-emerald-500`}
        />
      </span>
      <span>
        <span className="font-semibold text-emerald-700">Canlı</span> • {agoText}
      </span>
    </div>
  );
}
