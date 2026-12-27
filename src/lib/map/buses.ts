// Harita üzerinde gösterilecek otobüslerin saf (pure) görünürlük, rol ve etiket mantığı.
// React veya Leaflet'e hiçbir bağımlılığı yoktur; aynı girdiyle her zaman aynı çıktıyı üretir.
// Kendi içinde `Date.now()` çağırmaz (Next.js 16 prerender kuralı + test edilebilirlik).

import { PASSED_BUS_VISIBILITY_MS } from "@/lib/config";
import {
  formatBusLocation,
  formatVehicleType,
  getRemainingSeconds,
  isArriving,
  toEtaMinutes,
} from "@/lib/format";
import type { Coordinates, RingBus } from "@/types/ring";

/**
 * Bir aracın harita üzerindeki görsel hiyerarşi rolü:
 * - primary: Durağa en yakın 1. sıradaki ring (`NextRingCard` ile aynı canlı mavi ton)
 * - secondary: Arkadan gelen diğer yaklaşan ringler (daha sade ikincil ton)
 * - passed: Durağı geçmiş ring (20 sn boyunca gri/soluk görünür, sonra kaybolur)
 */
export type MapBusRole = "primary" | "secondary" | "passed";

/** Harita katmanının bir otobüsü çizmek ve akıcı hareket ettirmek için ihtiyaç duyduğu temiz veri modeli. */
export interface MapBus {
  busId: string;
  coordinates: Coordinates;
  /** Aracın gidiş açısı (0-359 derece; bilinmiyorsa null). */
  heading: number | null;
  /** EGO'nun bildirdiği anlık hız (km/s; yoksa null). */
  speedKmh: number | null;
  /** EGO GPS verisinin `fetchedAt` anına göre yaşı (saniye; yoksa null). */
  gpsAgeSeconds: number | null;
  role: MapBusRole;
  /** İkonun yanında gösterilecek çok ufak süre metni (örn. "4 dk", "<1 dk"; passed ise null). */
  etaLabel: string | null;
  /** Araç boyutu etiketi (erişilebilirlik / tooltip için). */
  vehicleLabel: string | null;
  /** Bulunduğu kampüs durağı etiketi (erişilebilirlik / tooltip için). */
  locationLabel: string | null;
}

/** Yaklaşan bir ring için harita ikonunun yanına yazılacak en kısa süre metnini üretir. */
export function formatMapEtaLabel(
  etaSeconds: number | null,
  receivedAtMs: number | null,
  nowMs: number | null,
  isStale: boolean,
): string | null {
  if (isStale || etaSeconds === null) {
    return null;
  }

  const remainingSeconds =
    receivedAtMs !== null && nowMs !== null
      ? getRemainingSeconds(etaSeconds, receivedAtMs, nowMs)
      : etaSeconds;

  if (isArriving(remainingSeconds)) {
    return "<1 dk";
  }

  return `${toEtaMinutes(remainingSeconds)} dk`;
}

/**
 * `passed` araçların ilk görülme zaman damgalarını güncelleyen saf yardımcı.
 * - `incoming` listesinde görülen araçların eski `passed` kaydı silinir (yeni turda tekrar 20 sn gösterilebilsin).
 * - İlk kez `passed` olarak görülen araçlara `nowMs` atanır.
 * - Artık ne `incoming` ne `passed` listesinde olan araçlar temizlenir (bellek sızıntısı olmaz).
 */
export function syncPassedFirstSeenMap(
  previousMap: ReadonlyMap<string, number>,
  incoming: readonly RingBus[],
  passed: readonly RingBus[],
  nowMs: number,
): Map<string, number> {
  const incomingIds = new Set(incoming.map((bus) => bus.busId));
  const nextMap = new Map<string, number>();

  for (const bus of passed) {
    // Aynı araç hem incoming hem passed gelirse öncelik incoming'dedir.
    if (incomingIds.has(bus.busId)) {
      continue;
    }

    const firstSeenAt = previousMap.get(bus.busId) ?? nowMs;
    nextMap.set(bus.busId, firstSeenAt);
  }

  return nextMap;
}

export interface BuildVisibleMapBusesParams {
  incoming: readonly RingBus[];
  passed: readonly RingBus[];
  passedFirstSeenMap: ReadonlyMap<string, number>;
  receivedAtMs: number | null;
  nowMs: number | null;
  isStale: boolean;
}

/**
 * Haritada çizilecek aktif ve (henüz 20 sn'yi doldurmamış) geçmiş ringleri üretir.
 * Geçerli GPS koordinatı olmayan (`coordinates === null`) kayıtlar sessizce elenir.
 */
export function buildVisibleMapBuses({
  incoming,
  passed,
  passedFirstSeenMap,
  receivedAtMs,
  nowMs,
  isStale,
}: BuildVisibleMapBusesParams): MapBus[] {
  const result: MapBus[] = [];
  const seenBusIds = new Set<string>();

  // 1. Yaklaşan aktif ringler: ilk sıradaki `primary`, diğerleri `secondary`.
  incoming.forEach((bus, index) => {
    if (bus.coordinates === null) {
      return;
    }

    seenBusIds.add(bus.busId);
    result.push({
      busId: bus.busId,
      coordinates: bus.coordinates,
      heading: bus.heading,
      speedKmh: bus.speedKmh,
      gpsAgeSeconds: bus.gpsAgeSeconds,
      role: index === 0 ? "primary" : "secondary",
      etaLabel: formatMapEtaLabel(bus.etaSeconds, receivedAtMs, nowMs, isStale),
      vehicleLabel: formatVehicleType(bus.vehicleType),
      locationLabel: formatBusLocation(bus.currentStopOrder, bus.stopsAway),
    });
  });

  // 2. Durağı geçmiş ringler: ilk görüldüğü andan itibaren `PASSED_BUS_VISIBILITY_MS` (20 sn) boyunca kalır.
  for (const bus of passed) {
    if (bus.coordinates === null || seenBusIds.has(bus.busId)) {
      continue;
    }

    const firstSeenAt = passedFirstSeenMap.get(bus.busId);
    // Saat henüz ilk değerini üretmediyse veya ilk görülme kaydı yeni oluştuysa görünür kabul et.
    if (firstSeenAt !== undefined && nowMs !== null) {
      const elapsedMs = Math.max(0, nowMs - firstSeenAt);
      if (elapsedMs >= PASSED_BUS_VISIBILITY_MS) {
        continue;
      }
    }

    seenBusIds.add(bus.busId);
    result.push({
      busId: bus.busId,
      coordinates: bus.coordinates,
      heading: bus.heading,
      speedKmh: bus.speedKmh,
      gpsAgeSeconds: bus.gpsAgeSeconds,
      role: "passed",
      etaLabel: null,
      vehicleLabel: formatVehicleType(bus.vehicleType),
      locationLabel: formatBusLocation(bus.currentStopOrder, bus.stopsAway),
    });
  }

  return result;
}
