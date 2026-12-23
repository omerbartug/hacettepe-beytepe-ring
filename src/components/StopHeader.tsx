// Üst alandaki yüzen durak başlığı kartı (Martı / Uber harita üstü bar düzeni).
// Faz 3'te mavi üst sahnenin içinde, Faz 4'te ise hiç değişmeden doğrudan haritanın üzerinde durur.
// Başka duraklarla da çalışabilmesi için `config.ts`'ten sabit okumaz; tüm bilgileri prop olarak alır.

import { LiveIndicator } from "@/components/LiveIndicator";

export interface StopHeaderProps {
  /** Hat numarası (örn. "130"). İlk yüklemede `null`. */
  lineNumber: string | null;
  /** Durak adı (örn. "Beytepe Metro"). İlk yüklemede `null`. */
  stopName: string | null;
  /** Durak numarası (örn. "10620"). İlk yüklemede `null`. */
  stopId: string | null;
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). */
  nowMs: number | null;
  /** Son yoklama isteği hata verdiyse `true`. */
  hasError: boolean;
}

export function StopHeader({
  lineNumber,
  stopName,
  stopId,
  receivedAtMs,
  nowMs,
  hasError,
}: StopHeaderProps) {
  return (
    <header className="flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-3 shadow-card backdrop-blur-md">
      {/* Sol: Uber tarzı yüksek kontrastlı siyah hat rozeti */}
      {lineNumber !== null ? (
        <div
          aria-label={`Hat ${lineNumber}`}
          className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-ink px-2.5 text-base font-extrabold tracking-tight text-white tabular-nums"
        >
          {lineNumber}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="h-11 w-12 shrink-0 animate-pulse rounded-xl bg-zinc-200"
        />
      )}

      {/* Sağ: Durak adı + durak kodu ve hemen altında canlılık göstergesi */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          {stopName !== null ? (
            <h1 className="truncate text-base leading-tight font-bold text-ink">
              {stopName}
            </h1>
          ) : (
            <div
              aria-hidden="true"
              className="h-5 w-32 animate-pulse rounded-md bg-zinc-200"
            />
          )}

          {stopId !== null && (
            <span className="shrink-0 text-xs font-medium text-ink-soft tabular-nums">
              #{stopId}
            </span>
          )}
        </div>

        <div className="mt-1">
          <LiveIndicator
            receivedAtMs={receivedAtMs}
            nowMs={nowMs}
            hasError={hasError}
          />
        </div>
      </div>
    </header>
  );
}
