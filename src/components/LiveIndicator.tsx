// Veri akışının canlılığını ve son güncellemeden bu yana geçen süreyi gösteren durum satırı.
// Kendi içinde saat tutmaz veya `Date.now()` çağırmaz; zamanı üst bileşenden prop olarak alır.

import { STALE_AFTER_SECONDS } from "@/lib/config";
import { formatSecondsAgo } from "@/lib/format";

export interface LiveIndicatorProps {
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). Henüz veri gelmediyse `null`. */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). İlk render'da `null`. */
  nowMs: number | null;
  /** Son yoklama isteği hata verdiyse `true`. */
  hasError?: boolean;
}

export function LiveIndicator({
  receivedAtMs,
  nowMs,
  hasError = false,
}: LiveIndicatorProps) {
  // 1. Henüz hiçbir başarılı veri alınamadıysa: ilk yükleme veya bağlantı hatası durumu.
  if (receivedAtMs === null) {
    if (hasError) {
      return (
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-500" />
          <span>Bağlantı kurulamadı</span>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
        <span
          aria-hidden="true"
          className="h-2 w-2 animate-pulse rounded-full bg-brand-400"
        />
        <span>Canlı veri alınıyor...</span>
      </div>
    );
  }

  // 2. İlk veri geldi ama saniyelik saat henüz ilk değerini üretmediyse.
  if (nowMs === null) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
        <span>Canlı</span>
      </div>
    );
  }

  // 3. Normal akış: geçen saniyeyi hesapla ve verinin bayatlayıp bayatlamadığını kontrol et.
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - receivedAtMs) / 1000));
  const agoText = formatSecondsAgo(elapsedSeconds);
  const isWeakConnection = hasError || elapsedSeconds > STALE_AFTER_SECONDS;

  if (isWeakConnection) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 tabular-nums">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
        <span>Bağlantı zayıf • {agoText}</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft tabular-nums">
      <span aria-hidden="true" className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span>
        <span className="font-semibold text-emerald-700">Canlı</span> • {agoText}
      </span>
    </div>
  );
}
