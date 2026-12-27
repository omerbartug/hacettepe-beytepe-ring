// Ham EGO JSON verisini temiz `RingResponse` sözleşmesine dönüştüren saf (pure) fonksiyonlar.
// Hiçbir yan etki (ağ isteği, global state vb.) içermez; aynı girdiyle her zaman aynı çıktıyı üretir.

import { LINE_NUMBER, STOP_ID, STOP_NAME } from "@/lib/config";
import type {
  BusOccupancy,
  BusTraffic,
  Coordinates,
  RingBus,
  RingResponse,
  ScheduledDeparture,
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

/** Metindeki "16:30" gibi saat ifadesini yakalar (saat ve dakika ayrı gruplarda). */
const CLOCK_TIME_PATTERN = /\b(\d{1,2}):(\d{2})\b/;

/** Metindeki "2 sa" veya "2 saat" gibi saat süresi ifadesini yakalar. */
const HOURS_PATTERN = /(\d+)\s*sa(?:at)?\b/i;

/** Metindeki "3 dk" gibi dakika ifadesini yakalar. */
const MINUTES_PATTERN = /(\d+)\s*dk\b/i;

/**
 * "Bugün İçin Son Hareket Saati\n01:25" satırındaki "son hareket" ifadesini yakalar.
 * Kelime sınırı (`\b`) sayesinde gündüz gelen "Sonraki Hareket Saati" metniyle asla eşleşmez.
 */
const LAST_DEPARTURE_PATTERN = /\bson\s+hareket\b/;

/**
 * EGO'nun `arac_no === "-"` satırında günün seferlerinin bittiğini bildiren metinleri tanır
 * (örn. "Hattın Bugün İçin Başka Servisi Yok", "Bugün İçin Son Hareket Saati\n01:25").
 */
function isServiceEndedText(text: string): boolean {
  const normalized = text.toLocaleLowerCase("tr-TR");
  return (
    normalized.includes("servisi yok") ||
    normalized.includes("servis yok") ||
    normalized.includes("seferi yok") ||
    normalized.includes("sefer yok") ||
    LAST_DEPARTURE_PATTERN.test(normalized)
  );
}

/**
 * EGO'nun planlı kalkış metnini (örn. "Sonraki Hareket Saati İlk Duraktan\n16:30 / 3 dk Sonra")
 * temiz `ScheduledDeparture` yapısına çevirir.
 * Gün sonu bilgi satırları ("Bugün İçin Son Hareket Saati 01:25" vb.) gelecekteki bir sefer
 * sanılmasın diye önce `isServiceEndedText` ile elenir.
 */
function parseScheduledDeparture(text: string | null | undefined): ScheduledDeparture | null {
  const cleanText = parseNonEmptyString(text);
  if (!cleanText || isServiceEndedText(cleanText)) {
    return null;
  }

  // Saat: geçerli aralıkta değilse (örn. "27:90") yok sayılır; tek haneli saat "09:05" biçimine tamamlanır.
  let departureTime: string | null = null;
  const timeMatch = CLOCK_TIME_PATTERN.exec(cleanText);
  if (timeMatch) {
    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    if (hours < 24 && minutes < 60) {
      departureTime = `${String(hours).padStart(2, "0")}:${timeMatch[2]}`;
    }
  }

  // "2 sa 26 dk", "2 sa" veya "3 dk" biçimlerini toplam dakikaya (örn. 146 dk) çevirir.
  const hoursMatch = HOURS_PATTERN.exec(cleanText);
  const minutesMatch = MINUTES_PATTERN.exec(cleanText);

  let minutesUntilDeparture: number | null = null;
  if (hoursMatch || minutesMatch) {
    const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
    const minutes = minutesMatch ? Number(minutesMatch[1]) : 0;
    minutesUntilDeparture = hours * 60 + minutes;
  }

  if (departureTime === null && minutesUntilDeparture === null) {
    return null;
  }

  return { departureTime, minutesUntilDeparture };
}

/** EGO `konum_tarihi` biçimi: "26.12.2026 16:57:26" (Ankara yerel saati, sabit UTC+3). */
const EGO_TIMESTAMP_PATTERN =
  /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/;

/** Türkiye saat dilimi yıl boyu sabit UTC+3 (yaz saati uygulaması yok). */
const ISTANBUL_UTC_OFFSET_HOURS = 3;

/**
 * EGO'nun `konum_tarihi` metnini `fetchedAtMs` ile kıyaslayıp GPS konumunun kaç saniye eski
 * olduğunu döner. Ayrıştırılamazsa veya mantıksız aralıktaysa (örn. > 1 saat eski) `null` döner.
 */
function parseEgoLocationAgeSeconds(
  locationUpdatedAt: string | null,
  fetchedAtMs: number,
): number | null {
  if (locationUpdatedAt === null || !Number.isFinite(fetchedAtMs)) {
    return null;
  }

  const match = EGO_TIMESTAMP_PATTERN.exec(locationUpdatedAt);
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  const locationMs = Date.UTC(
    year,
    month - 1,
    day,
    hour - ISTANBUL_UTC_OFFSET_HOURS,
    minute,
    second,
  );
  if (!Number.isFinite(locationMs)) {
    return null;
  }

  const ageSec = Math.round((fetchedAtMs - locationMs) / 1000);
  // Küçük sunucu saat kaymalarını (-10..0 sn) 0 sn kabul et; bozuk/çok eski veriyi ele.
  if (ageSec < -10 || ageSec > 3_600) {
    return null;
  }

  return Math.max(0, ageSec);
}

/**
 * Tek bir ham EGO araç satırını temiz `RingBus` nesnesine dönüştürür.
 * Önceki tüm yardımcı fonksiyonları (`parseFiniteNumber`, `parseVehicleDetails`,
 * `parseTraffic`, `parseOccupancy`) burada tek çatı altında birleştirir.
 */
function parseBusRow(
  row: RawEgoRow,
  isPassed: boolean,
  fetchedAtMs: number,
): RingBus | null {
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

  // Aracın mevcut durak sırası (`durak_sira_no`) ve seçili durağa kalan durak farkı.
  const rawCurrentStopOrder = parseFiniteNumber(row.durak_sira_no);
  const currentStopOrder =
    rawCurrentStopOrder !== null && rawCurrentStopOrder > 0
      ? Math.trunc(rawCurrentStopOrder)
      : null;
  const selectedStopOrder = parseFiniteNumber(row.secili_durak_sira_no);
  const stopsAway =
    !isPassed &&
    currentStopOrder !== null &&
    selectedStopOrder !== null &&
    selectedStopOrder >= currentStopOrder
      ? selectedStopOrder - currentStopOrder
      : null;

  const locationUpdatedAt = parseNonEmptyString(row.konum_tarihi);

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
    currentStopOrder,
    stopsAway,
    occupancy: parseOccupancy(row.doluluk),
    traffic: parseTraffic(row.trafik),
    locationUpdatedAt,
    gpsAgeSeconds: parseEgoLocationAgeSeconds(locationUpdatedAt, fetchedAtMs),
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
  const fetchedAtMs = Date.parse(fetchedAt);

  let nextScheduled: ScheduledDeparture | null = null;
  let isServiceEnded = false;
  const incoming: RingBus[] = [];
  const passed: RingBus[] = [];

  for (const row of rows) {
    const busId = parseNonEmptyString(row.arac_no);

    // 1. Durum veya planlı kalkış satırı: `arac_no === "-"`.
    // Gece sefer bittiğinde EGO art arda iki `-` satırı döner:
    //   1) "Hattın Bugün İçin Başka Servisi Yok"
    //   2) "Bugün İçin Son Hareket Saati\n01:25"
    // İlk satır gün sonunu işaretlediğinde ikinci satırdaki "01:25" asla yeni sefer sayılmaz.
    if (busId === "-") {
      const cleanSure = parseNonEmptyString(row.sure);
      if (cleanSure && isServiceEndedText(cleanSure)) {
        isServiceEnded = true;
        nextScheduled = null;
      } else if (!isServiceEnded && nextScheduled === null) {
        nextScheduled = parseScheduledDeparture(cleanSure);
      }
      continue;
    }

    // Araç numarası hiç yoksa geçersiz satırdır, atla.
    if (!busId) {
      continue;
    }

    // 2. Hedef durağa ulaşmış / geçmiş mi kontrolü:
    // - `durak_sira_no >= secili_durak_sira_no` (örn. 8/8 "Metroda"): EGO'nun "gecti" bilgisi
    //   10-15 sn gecikmeli geliyor veya araç metro bekleme cebinde mola verirken uzun süre
    //   `durum: "geldi", saniye: "0"` olarak takılı kalıp diğer ringleri kapatabiliyor.
    //   Saha gözlemine göre `8/8` bilgisi doğru geldiği için seçili durağa ulaştığı anda
    //   `passed` yapılır (haritada 20 sn gri/soluk görünüp kendiliğinden kaybolur).
    // - Yedek (defensive) kontroller: `durak_sira_no` gelmezse `gecti` / `gidiyor` / `geldi`
    //   veya `saniye >= 999999` kayıtları da `passed` sayılır.
    const status = parseNonEmptyString(row.durum)?.toLowerCase();
    const sureText = parseNonEmptyString(row.sure)?.toLocaleLowerCase("tr-TR");
    const rawSeconds = parseFiniteNumber(row.saniye);
    const rawCurrentStopOrder = parseFiniteNumber(row.durak_sira_no);
    const rawSelectedStopOrder = parseFiniteNumber(row.secili_durak_sira_no);
    const hasReachedSelectedStop =
      rawCurrentStopOrder !== null &&
      rawSelectedStopOrder !== null &&
      rawCurrentStopOrder >= rawSelectedStopOrder;

    const isPassed =
      hasReachedSelectedStop ||
      status === "gecti" ||
      status === "gidiyor" ||
      status === "geldi" ||
      sureText === "gidiyor" ||
      sureText === "geldi" ||
      (rawSeconds !== null && rawSeconds >= PASSED_SENTINEL_SECONDS);

    if (isPassed) {
      const bus = parseBusRow(row, true, fetchedAtMs);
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

    const bus = parseBusRow(row, false, fetchedAtMs);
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
    isServiceEnded,
    fetchedAt,
  };
}
