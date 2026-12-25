// Haritanın sağ üst köşesinde yüzen minimal durak başlığı rozeti.
// Haritayı kapatmamak için kompakt tutulur; başka duraklarla da çalışabilmesi için
// tüm bilgileri `config.ts` yerine prop olarak alır.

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
    <header
      title={stopId !== null ? `Durak #${stopId}` : undefined}
      className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white/92 px-2.5 py-1.5 shadow-card ring-1 ring-black/6 backdrop-blur-md"
    >
      {/* Sol: Kompakt yüksek kontrastlı hat rozeti */}
      {lineNumber !== null ? (
        <div
          aria-label={`Hat ${lineNumber}`}
          className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-ink px-1.5 text-xs font-extrabold tracking-tight text-white tabular-nums"
        >
          {lineNumber}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="h-7 w-8 shrink-0 animate-pulse rounded-lg bg-zinc-200"
        />
      )}

      {/* Sağ: Kompakt durak adı ve hemen altında küçük canlılık göstergesi */}
      <div className="min-w-0">
        {stopName !== null ? (
          <h1 className="truncate text-xs leading-tight font-bold text-ink">
            {stopName}
          </h1>
        ) : (
          <div
            aria-hidden="true"
            className="h-3.5 w-20 animate-pulse rounded bg-zinc-200"
          />
        )}

        <div className="mt-0.5">
          <LiveIndicator
            receivedAtMs={receivedAtMs}
            nowMs={nowMs}
            hasError={hasError}
            compact
          />
        </div>
      </div>
    </header>
  );
}
