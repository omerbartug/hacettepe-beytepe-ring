"use client";

// Uygulamanın TEK veri state sahibi (Mimari Prensip 6).
// `/api/ring`'i düzenli aralıklarla sorar; bileşenler veriyi sadece prop olarak alır.
// Ekstra kütüphane (SWR, React Query) yerine React'in kendi `useState` / `useEffect`'i yeterli.

import { useCallback, useEffect, useRef, useState } from "react";
import { POLL_INTERVAL_MS } from "@/lib/config";
import {
  getRemainingSeconds,
  smoothEtaSeconds,
  toEtaMinutes,
} from "@/lib/format";
import { syncPassedFirstSeenMap } from "@/lib/map/buses";
import type { RingApiError, RingResponse } from "@/types/ring";

/**
 * API adresi tek bir yerde üretilir.
 * İleride başka duraklar eklendiğinde (örn. `/api/ring?stop=XXXX`) değişecek tek satır budur.
 */
const RING_API_PATH = "/api/ring";

/** Sunucudan anlamlı bir mesaj gelmezse gösterilecek genel hata metni. */
const FALLBACK_ERROR_MESSAGE = "Ring bilgisi alınamadı. Bağlantınızı kontrol edin.";

export interface RingDataState {
  /** Son BAŞARILI API yanıtı. Sonraki bir istek hata verse bile ekranda kalır. */
  data: RingResponse | null;
  /** `data`'nın tarayıcıya ulaştığı an (ms, istemci saati). Geri sayım bu ana göre akar. */
  receivedAtMs: number | null;
  /** Durağı geçmiş (`passed`) araçların ilk görülme anları (`busId -> ms`); 20 sn görünürlük için. */
  passedFirstSeenMap: ReadonlyMap<string, number>;
  /** Son isteğin hata mesajı; son istek başarılıysa `null`. */
  error: string | null;
  /** Henüz hiç cevap (ne veri ne hata) gelmediyse `true` — iskelet (skeleton) göstermek için. */
  isLoading: boolean;
  /** Beklemeden hemen yeniden sorgular (Faz 5'teki "Tekrar dene" butonu için). */
  refresh: () => void;
}

/** Hata yanıtının gövdesinden (`RingApiError`) Türkçe mesajı güvenle okur. */
async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Partial<RingApiError>;
    return typeof body.error === "string" ? body.error : FALLBACK_ERROR_MESSAGE;
  } catch {
    return FALLBACK_ERROR_MESSAGE;
  }
}

interface DataSnapshot {
  data: RingResponse;
  receivedAtMs: number;
}

/**
 * Yeni yanıttaki yaklaşan ringlerin sürelerini bir önceki anlık görüntüyle (`busId` bazında)
 * karşılaştırarak 30 saniyenin altındaki küçük yukarı sıçramaları sönümler.
 */
function smoothIncomingResponse(
  nextData: RingResponse,
  prevSnapshot: DataSnapshot | null,
  nowMs: number,
): RingResponse {
  if (prevSnapshot === null || nextData.incoming.length === 0) {
    return nextData;
  }

  const prevRemainingByBusId = new Map<string, number>();
  for (const prevBus of prevSnapshot.data.incoming) {
    if (prevBus.etaSeconds !== null) {
      prevRemainingByBusId.set(
        prevBus.busId,
        getRemainingSeconds(prevBus.etaSeconds, prevSnapshot.receivedAtMs, nowMs),
      );
    }
  }

  const smoothedIncoming = nextData.incoming
    .map((bus) => {
      if (bus.etaSeconds === null) {
        return bus;
      }

      const prevRemaining = prevRemainingByBusId.get(bus.busId);
      if (prevRemaining === undefined) {
        return bus;
      }

      const etaSeconds = smoothEtaSeconds(bus.etaSeconds, prevRemaining);
      if (etaSeconds === bus.etaSeconds) {
        return bus;
      }

      return {
        ...bus,
        etaSeconds,
        etaMinutes: toEtaMinutes(etaSeconds),
      };
    })
    .sort((a, b) => (a.etaSeconds ?? Infinity) - (b.etaSeconds ?? Infinity));

  return {
    ...nextData,
    incoming: smoothedIncoming,
  };
}

const EMPTY_PASSED_MAP: ReadonlyMap<string, number> = new Map();

/** HTTP `Age` başlığını (CDN + sunucu bellek önbellek yaşı) güvenli saniyeye çevirir. */
function readHttpAgeMs(response: Response): number {
  const rawAge = response.headers.get("age");
  if (rawAge === null) {
    return 0;
  }

  const parsedSeconds = Number(rawAge.trim());
  if (!Number.isFinite(parsedSeconds) || parsedSeconds <= 0) {
    return 0;
  }

  // Anormal büyük bir başlık değerine karşı makul üst sınır (120 sn).
  return Math.min(parsedSeconds, 120) * 1000;
}

export function useRingData(): RingDataState {
  const [data, setData] = useState<RingResponse | null>(null);
  const [receivedAtMs, setReceivedAtMs] = useState<number | null>(null);
  const [passedFirstSeenMap, setPassedFirstSeenMap] =
    useState<ReadonlyMap<string, number>>(EMPTY_PASSED_MAP);
  const [error, setError] = useState<string | null>(null);

  // Effect içindeki "hemen sorgula" fonksiyonunu dışarıya (`refresh`) açmak için köprü.
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let lastSnapshot: DataSnapshot | null = null;
    let lastPassedMap: ReadonlyMap<string, number> = EMPTY_PASSED_MAP;

    /** Varsa bekleyen zamanlayıcıyı ve yarım kalmış isteği iptal eder. */
    const cancelPending = () => {
      clearTimeout(timeoutId);
      controller?.abort();
    };

    /** Bir sonraki turu planlar (sadece sekme görünürken). */
    const scheduleNext = () => {
      if (document.visibilityState === "visible") {
        timeoutId = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    /** Tek bir sorgu turu: iste → state'i güncelle → bir sonrakini planla. */
    const poll = async () => {
      cancelPending();
      const currentController = new AbortController();
      controller = currentController;

      try {
        // `no-store`: Sadece TARAYICI önbelleğini atlar; Vercel CDN'in 10 sn'lik önbelleği yine çalışır.
        const response = await fetch(RING_API_PATH, {
          cache: "no-store",
          signal: currentController.signal,
        });

        if (!response.ok) {
          setError(await readErrorMessage(response));
        } else {
          const rawJson = (await response.json()) as RingResponse;
          const nowMs = Date.now();
          const effectiveReceivedAtMs = nowMs - readHttpAgeMs(response);
          const smoothedData = smoothIncomingResponse(
            rawJson,
            lastSnapshot,
            effectiveReceivedAtMs,
          );
          lastPassedMap = syncPassedFirstSeenMap(
            lastPassedMap,
            smoothedData.incoming,
            smoothedData.passed,
            nowMs,
          );

          lastSnapshot = {
            data: smoothedData,
            receivedAtMs: effectiveReceivedAtMs,
          };
          setData(smoothedData);
          setReceivedAtMs(effectiveReceivedAtMs);
          setPassedFirstSeenMap(lastPassedMap);
          setError(null);
        }
      } catch (caught) {
        // Kendi iptallerimiz (sekme gizlendi / bileşen kapandı) hata sayılmaz.
        if (currentController.signal.aborted) {
          return;
        }
        console.error("[useRingData] İstek başarısız:", caught);
        setError(FALLBACK_ERROR_MESSAGE);
      }

      scheduleNext();
    };

    /**
     * Sekme gizlenince sorgulamayı durdur, geri gelince beklemeden yenile.
     * QR okutup telefonu kilitleyen öğrenci geri döndüğünde bayat veri görmez,
     * arka planda da boşuna istek atılmaz.
     */
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void poll();
      } else {
        cancelPending();
      }
    };

    refreshRef.current = () => void poll();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    void poll();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      cancelPending();
    };
  }, []);

  // Bileşenlere her render'da aynı (sabit referanslı) fonksiyon verilir.
  const refresh = useCallback(() => refreshRef.current(), []);

  return {
    data,
    receivedAtMs,
    passedFirstSeenMap,
    error,
    isLoading: data === null && error === null,
    refresh,
  };
}
