// Ham EGO JSON verisini temiz `RingResponse` sözleşmesine dönüştüren saf (pure) fonksiyonlar.
// Hiçbir yan etki (ağ isteği, global state vb.) içermez; aynı girdiyle her zaman aynı çıktıyı üretir.

import { LINE_NUMBER, STOP_ID, STOP_NAME } from "@/lib/config";
import type {
  BusOccupancy,
  BusTraffic,
  Coordinates,
  RingBus,
  RingResponse,
  TrafficLevel,
  VehicleType,
} from "@/types/ring";
import type {
  RawEgoOccupancy,
  RawEgoResponse,
  RawEgoRow,
  RawEgoTraffic,
} from "./types";

/** EGO'nun durağı geçmiş araçlar için `saniye` alanında kullandığı sihirli değer. */
const PASSED_SENTINEL_SECONDS = 999_999;

/** EGO'nun Türkçe trafik kodlarını kendi temiz İngilizce tipimize çeviren eşleme tablosu. */
const TRAFFIC_LEVEL_MAP: Record<string, TrafficLevel> = {
  normal: "normal",
  yogun: "busy",
  cok_yogun: "very_busy",
};

/** Bu değerin (dakika) üzerindeki pozitif gecikmeler kullanıcıya anlamlı gecikme olarak gösterilir. */
const MIN_DISPLAY_DELAY_MINUTES = 0.5;

/**
 * Boş olmayan bir string'i temizleyip (trim) döner; boşsa veya string değilse `null` döner.
 */
function parseNonEmptyString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * EGO'dan string veya sayı olarak gelen bir değeri güvenli şekilde sonlu (finite) sayıya çevirir.
 * JavaScript'te `Number("")` ve `Number("   ")` sonucu yanlışlıkla `0` döndüğü için
 * boş string'leri önce eliyoruz; geçersiz tüm durumlarda `null` döner.
 */
function parseFiniteNumber(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * EGO'nun `detay` alanından (örn. "Körüklü‚ Engelli") araç tipini ve engelli erişimini çıkarır.
 * EGO standart virgül (`,`) yerine özel alt virgül (`‚` - U+201A) gönderebildiği için
 * metni virgülden bölmek yerine Türkçe küçük harfe çevirip doğrudan kelime araması yapıyoruz.
 */
function parseVehicleDetails(detail: string | null | undefined): {
  vehicleType: VehicleType;
  isAccessible: boolean;
} {
  if (typeof detail !== "string" || detail.trim() === "") {
    return { vehicleType: "unknown", isAccessible: false };
  }

  // Türkçe `İ -> i`, `I -> ı` dönüşümleri doğru çalışsın diye `tr-TR` locale kullanıyoruz.
  const normalized = detail.toLocaleLowerCase("tr-TR");

  let vehicleType: VehicleType = "unknown";
  if (normalized.includes("körüklü")) {
    vehicleType = "articulated";
  } else if (normalized.includes("solo")) {
    vehicleType = "solo";
  }

  const isAccessible = normalized.includes("engelli");

  return { vehicleType, isAccessible };
}

/**
 * EGO'nun `trafik` nesnesini temiz `BusTraffic` yapısına çevirir.
 * EGO'nun `label` alanı hatalı olabildiği için tamamen yok sayılır;
 * doğrudan `trafficLevel` ve pozitif `avgDelayMinutes` alanları kullanılır.
 */
function parseTraffic(rawTraffic: RawEgoTraffic | null | undefined): BusTraffic | null {
  if (!rawTraffic || typeof rawTraffic.trafficLevel !== "string") {
    return null;
  }

  // EGO kodunu (normal / yogun / cok_yogun) sözlükten karşılığına çeviriyoruz.
  const level = TRAFFIC_LEVEL_MAP[rawTraffic.trafficLevel.trim().toLowerCase()];
  if (!level) {
    return null;
  }

  // Gecikme süresini `parseFiniteNumber` ile güvenli sayıya çeviriyoruz.
  // Sadece > 0.5 dk pozitif gecikmeleri tam dakikaya yuvarlayıp gösteriyoruz;
  // negatif (erken gelme) veya sıfıra yakın değerlerde gecikme metni gizlenir (null).
  const rawDelay = parseFiniteNumber(rawTraffic.avgDelayMinutes);
  const delayMinutes =
    rawDelay !== null && rawDelay > MIN_DISPLAY_DELAY_MINUTES
      ? Math.round(rawDelay)
      : null;

  return { level, delayMinutes };
}

/**
 * EGO'nun `doluluk` nesnesini temiz `BusOccupancy` yapısına çevirir.
 * Eski araçlarda `{ message: "no data" }` döndüğü için `densityLevel` boşsa veya yoksa
 * doğrudan `null` döner (böylece arayüzde boş rozet gösterilmez).
 */
function parseOccupancy(
  rawOccupancy: RawEgoOccupancy | null | undefined,
): BusOccupancy | null {
  if (!rawOccupancy || typeof rawOccupancy.densityLevel !== "string") {
    return null;
  }

  // EGO'dan gelen doluluk metni (örn. "boş") yapay olarak değiştirilmeden,
  // yalnızca baş/son boşlukları temizlenerek saklanır.
  const level = rawOccupancy.densityLevel.trim();
  if (level === "") {
    return null;
  }

  const snapshotTime = parseNonEmptyString(rawOccupancy.snapshotTime);

  return { level, snapshotTime };
}

/**
 * Tek bir ham EGO araç satırını temiz `RingBus` nesnesine dönüştürür.
 * Önceki tüm yardımcı fonksiyonları (`parseFiniteNumber`, `parseVehicleDetails`,
 * `parseTraffic`, `parseOccupancy`) burada tek çatı altında birleştirir.
 */
function parseBusRow(row: RawEgoRow, isPassed: boolean): RingBus | null {
  const busId = parseNonEmptyString(row.arac_no);
  if (!busId || busId === "-") {
    return null;
  }

  // Durağı geçmiş araçlarda EGO `saniye: "999999"` gönderir; biz bunları `null` olarak temizliyoruz.
  const rawSeconds = parseFiniteNumber(row.saniye);
  const hasValidEta =
    !isPassed &&
    rawSeconds !== null &&
    rawSeconds >= 0 &&
    rawSeconds < PASSED_SENTINEL_SECONDS;

  const etaSeconds = hasValidEta ? Math.round(rawSeconds) : null;
  // Örn. 482 sn -> 8.03 dk -> yukarı yuvarlanınca 9 dk (EGO'nun "9 dk" gösterimiyle birebir uyumlu).
  const etaMinutes = etaSeconds !== null ? Math.ceil(etaSeconds / 60) : null;

  const { vehicleType, isAccessible } = parseVehicleDetails(row.detay);

  // Hem enlem hem boylam geçerli olmalı; (0, 0) koordinatı bozuk GPS verisi sayılır.
  const lat = parseFiniteNumber(row.lat);
  const lng = parseFiniteNumber(row.lng);
  const coordinates: Coordinates | null =
    lat !== null && lng !== null && (lat !== 0 || lng !== 0) ? { lat, lng } : null;

  // Kaç durak kaldığını hesapla (örn. seçili durak 8, araç 1. duraktaysa -> 7 durak kaldı).
  const currentStopOrder = parseFiniteNumber(row.durak_sira_no);
  const selectedStopOrder = parseFiniteNumber(row.secili_durak_sira_no);
  const stopsAway =
    !isPassed &&
    currentStopOrder !== null &&
    selectedStopOrder !== null &&
    selectedStopOrder >= currentStopOrder
      ? selectedStopOrder - currentStopOrder
      : null;

  return {
    busId,
    plate: parseNonEmptyString(row.plaka_no),
    etaSeconds,
    etaMinutes,
    vehicleType,
    isAccessible,
    coordinates,
    heading: parseFiniteNumber(row.aci),
    speedKmh: parseFiniteNumber(row.hiz),
    stopsAway,
    occupancy: parseOccupancy(row.doluluk),
    traffic: parseTraffic(row.trafik),
    locationUpdatedAt: parseNonEmptyString(row.konum_tarihi),
  };
}

/**
 * Ham EGO yanıtının tamamını temiz `RingResponse` sözleşmesine dönüştürür.
 * Bu dosyanın dışa açık (`export`) tek fonksiyonudur; `route.ts` sadece bunu çağırır.
 */
export function parseEgoResponse(
  raw: RawEgoResponse,
  fetchedAt: string = new Date().toISOString(),
): RingResponse {
  const rows = Array.isArray(raw.table) ? raw.table : [];

  let nextScheduled: string | null = null;
  const incoming: RingBus[] = [];
  const passed: RingBus[] = [];

  for (const row of rows) {
    const busId = parseNonEmptyString(row.arac_no);

    // 1. Planlı kalkış satırı: `arac_no === "-"` (henüz yola çıkmamış sıradaki sefer).
    if (busId === "-") {
      if (nextScheduled === null) {
        nextScheduled = parseNonEmptyString(row.sure);
      }
      continue;
    }

    // Araç numarası hiç yoksa geçersiz satırdır, atla.
    if (!busId) {
      continue;
    }

    // 2. Durağı geçmiş mi kontrolü: `durum === "gecti"` VEYA `saniye >= 999999`.
    const status = parseNonEmptyString(row.durum)?.toLowerCase();
    const rawSeconds = parseFiniteNumber(row.saniye);
    const isPassed =
      status === "gecti" ||
      (rawSeconds !== null && rawSeconds >= PASSED_SENTINEL_SECONDS);

    if (isPassed) {
      const bus = parseBusRow(row, true);
      if (bus) {
        passed.push(bus);
      }
      continue;
    }

    // 3. Durağa yaklaşan aktif ring: geçerli ve negatif olmayan bir `saniye` değeri olmalı.
    // (Boş/bozuk `saniye` gelen kayıtlar yanlışlıkla "0 dk" diye başa düşmesin diye elenir.)
    if (rawSeconds === null || rawSeconds < 0) {
      continue;
    }

    const bus = parseBusRow(row, false);
    if (bus) {
      incoming.push(bus);
    }
  }

  // Durağa en yakın araç her zaman ilk sırada olacak şekilde küçükten büyüğe sırala.
  incoming.sort((a, b) => (a.etaSeconds ?? Infinity) - (b.etaSeconds ?? Infinity));

  return {
    lineNumber: LINE_NUMBER,
    stopId: STOP_ID,
    stopName: STOP_NAME,
    incoming,
    passed,
    nextScheduled,
    fetchedAt,
  };
}
