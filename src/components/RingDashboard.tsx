"use client";

// Arayüzün TEK Client Component giriş noktası ve state yöneticisi.
// `useRingData` ve `useNow` yalnızca burada çağrılır; alt bileşenler sadece prop alıp görüntüler.
// Düzen: Üst sahne (Faz 4'te harita alanı) + alttan binen yuvarlak beyaz sheet (Martı / Uber düzeni).

import { useRef } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { RingMap } from "@/components/map/RingMap";
import { NextRingCard, NextRingCardSkeleton } from "@/components/NextRingCard";
import { StopHeader } from "@/components/StopHeader";
import { UpcomingList, UpcomingListSkeleton } from "@/components/UpcomingList";
import { useNow } from "@/hooks/useNow";
import { useRingData } from "@/hooks/useRingData";
import { LINE_BOUNDS, STOP_COORDINATES, STOP_ID, STOP_NAME } from "@/lib/config";
import { isDataStale } from "@/lib/format";
import type { RingBus } from "@/types/ring";

/** İlk yüklemede haritaya her render'da yeni boş dizi referansı geçmemek için sabit. */
const EMPTY_BUSES: readonly RingBus[] = [];

export function RingDashboard() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { data, receivedAtMs, passedFirstSeenMap, error, isLoading, refresh } =
    useRingData();
  const nowMs = useNow();

  const incomingBuses = data?.incoming ?? EMPTY_BUSES;
  const passedBuses = data?.passed ?? EMPTY_BUSES;
  const nextRing = incomingBuses[0] ?? null;
  const laterRings = incomingBuses.slice(1);
  const nextScheduled = data?.nextScheduled ?? null;
  const isServiceEnded = data?.isServiceEnded ?? false;
  const isStale = isDataStale(receivedAtMs, nowMs);

  return (
    <div
      ref={hostRef}
      className="relative mx-auto h-dvh w-full max-w-md overflow-hidden bg-white sm:shadow-xl"
    >
      {/* Arka Plan Tam Boy Harita: sheet aşağı çekildiğinde WebGL resize olmadan akıcı açılır */}
      <div className="isolate absolute inset-0 h-full w-full">
        <RingMap
          stopCoordinates={STOP_COORDINATES}
          stopName={data?.stopName ?? STOP_NAME}
          stopId={data?.stopId ?? STOP_ID}
          routeBounds={LINE_BOUNDS}
          incoming={incomingBuses}
          passed={passedBuses}
          passedFirstSeenMap={passedFirstSeenMap}
          receivedAtMs={receivedAtMs}
          nowMs={nowMs}
          isStale={isStale}
        />
      </div>

      {/* Sağ üstte yüzen minimal durak başlığı: sol/orta üst haritayı açık bırakır */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-end px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="pointer-events-auto max-w-[75%]">
          <StopHeader
            lineNumber={data?.lineNumber ?? null}
            stopName={data?.stopName ?? null}
            stopId={data?.stopId ?? null}
            receivedAtMs={receivedAtMs}
            nowMs={nowMs}
            hasError={error !== null}
          />
        </div>
      </div>

      {/* Alt Sheet: haritayı genişletmek için tutamaçtan aşağı/yukarı kaydırılabilir beyaz kart */}
      <BottomSheet hostRef={hostRef}>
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
      </BottomSheet>
    </div>
  );
}
