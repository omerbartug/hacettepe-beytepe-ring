"use client";

// Arayüzün TEK Client Component giriş noktası ve state yöneticisi.
// `useRingData` ve `useNow` yalnızca burada çağrılır; alt bileşenler sadece prop alıp görüntüler.
// Düzen: Üst sahne (Faz 4'te harita alanı) + alttan binen yuvarlak beyaz sheet (Martı / Uber düzeni).

import { NextRingCard, NextRingCardSkeleton } from "@/components/NextRingCard";
import { StopHeader } from "@/components/StopHeader";
import { UpcomingList, UpcomingListSkeleton } from "@/components/UpcomingList";
import { useNow } from "@/hooks/useNow";
import { useRingData } from "@/hooks/useRingData";
import { isDataStale } from "@/lib/format";

export function RingDashboard() {
  const { data, receivedAtMs, error, isLoading, refresh } = useRingData();
  const nowMs = useNow();

  const nextRing = data?.incoming[0] ?? null;
  const laterRings = data?.incoming.slice(1) ?? [];
  const nextScheduled = data?.nextScheduled ?? null;
  const isServiceEnded = data?.isServiceEnded ?? false;
  const isStale = isDataStale(receivedAtMs, nowMs);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface sm:shadow-xl">
      {/* Üst Sahne: Faz 3'te tatlı mavi başlık alanı; Faz 4'te harita bu kutunun içine yerleşecek */}
      <div className="relative bg-linear-to-b from-brand-500 to-brand-600 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
        <StopHeader
          lineNumber={data?.lineNumber ?? null}
          stopName={data?.stopName ?? null}
          stopId={data?.stopId ?? null}
          receivedAtMs={receivedAtMs}
          nowMs={nowMs}
          hasError={error !== null}
        />
      </div>

      {/* Alt Sheet: Üst alana binen yuvarlak köşeli beyaz kart */}
      <section
        aria-label="Ring varış bilgileri"
        className="relative z-10 -mt-5 flex flex-1 flex-col rounded-t-sheet bg-white px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-sheet"
      >
        {/* Martı / Uber tarzı bottom-sheet tutamaç çizgisi */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-zinc-200"
        />

        {isLoading ? (
          <div className="flex flex-col gap-5">
            <NextRingCardSkeleton />
            <UpcomingListSkeleton />
          </div>
        ) : error !== null && data === null ? (
          <div className="rounded-card border border-rose-100 bg-rose-50/70 p-5 text-center">
            <p className="text-sm font-medium text-rose-900">{error}</p>
            <button
              type="button"
              onClick={refresh}
              className="mt-3 inline-flex items-center justify-center rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white transition active:bg-brand-600"
            >
              Tekrar dene
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Veri varken bağlantı koparsa veya bayatlarsa kullanıcıya net uyarı + anında yenileme sun */}
            {(error !== null || isStale) && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-xs text-amber-900"
              >
                <p className="leading-snug font-medium">
                  {error ??
                    "Canlı veri gecikti. Ekrandaki süreler güncel olmayabilir."}
                </p>
                <button
                  type="button"
                  onClick={refresh}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white transition active:bg-amber-700"
                >
                  Yenile
                </button>
              </div>
            )}

            {/* Yolda hiç araç yoksa gün sonu mesajı veya `nextScheduled` doğrudan ana kartta gösterilir */}
            <NextRingCard
              bus={nextRing}
              nextScheduled={nextRing === null ? nextScheduled : null}
              isServiceEnded={isServiceEnded}
              receivedAtMs={receivedAtMs}
              nowMs={nowMs}
              isStale={isStale}
            />

            {/* Yolda en az 1 araç varsa, 2. ve 3. sıralar (veya eksik sırada `nextScheduled` / gün sonu) burada listelenir */}
            {nextRing !== null && (
              <UpcomingList
                buses={laterRings}
                nextScheduled={nextScheduled}
                isServiceEnded={isServiceEnded}
                receivedAtMs={receivedAtMs}
                nowMs={nowMs}
                isStale={isStale}
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}
