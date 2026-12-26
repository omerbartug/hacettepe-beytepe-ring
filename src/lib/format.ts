// Arayüzün kullandığı saf (pure) biçimlendirme yardımcıları.
// "Büyük" / "Küçük" yazısı, "yoğun trafik = turuncu" kararı veya "X sn önce" metni gibi
// görüntüleme kuralları tek bir yerde durur; bileşenler sadece bu fonksiyonları çağırır.
// Hiçbir fonksiyon kendi içinde `Date.now()` çağırmaz: "şu an" her zaman parametre olarak gelir.
// Böylece fonksiyonlar test edilebilir kalır ve Next.js prerender kuralı ihlal edilmez.

import {
  ARRIVING_THRESHOLD_SECONDS,
  ETA_UPWARD_JITTER_SECONDS,
  LINE_STOP_LABELS,
  SECONDS_COUNTDOWN_THRESHOLD_SECONDS,
  STALE_AFTER_SECONDS,
} from "@/lib/config";
import type { TrafficLevel, VehicleType } from "@/types/ring";

/**
 * Rozet/çiplerin renk tonu. Bileşenler bu anlamsal tonu kendi Tailwind sınıflarına çevirir;
 * böylece "neyin uyarı olduğu" (burası) ile "uyarının nasıl göründüğü" (bileşen) ayrı kalır.
 */
export type Tone = "ok" | "warn" | "danger" | "neutral";

// --- Araç tipi ---

const VEHICLE_TYPE_LABELS: Record<VehicleType, string | null> = {
  articulated: "Büyük",
  solo: "Küçük",
  unknown: null,
};

/** Araç tipini Türkçe etikete çevirir. Tip bilinmiyorsa `null` döner (çip hiç gösterilmez). */
export function formatVehicleType(type: VehicleType): string | null {
  return VEHICLE_TYPE_LABELS[type];
}

// --- Trafik ---

const TRAFFIC_LABELS: Record<TrafficLevel, string> = {
  normal: "Trafik akıcı",
  busy: "Trafik yoğun",
  very_busy: "Trafik çok yoğun",
};

const TRAFFIC_TONES: Record<TrafficLevel, Tone> = {
  normal: "ok",
  busy: "warn",
  very_busy: "danger",
};

/** Temizlenmiş trafik seviyesini kendi Türkçe etiketimize çevirir (EGO'nun hatalı `label` alanı kullanılmaz). */
export function formatTrafficLevel(level: TrafficLevel): string {
  return TRAFFIC_LABELS[level];
}

/** Trafik seviyesinin renk tonu. */
export function getTrafficTone(level: TrafficLevel): Tone {
  return TRAFFIC_TONES[level];
}

/** Parser'ın süzdüğü pozitif gecikmeyi metne çevirir; gecikme yoksa `null` (metin gizlenir). */
export function formatDelay(delayMinutes: number | null): string | null {
  return delayMinutes === null ? null : `+${delayMinutes} dk gecikme`;
}

// --- Doluluk ---

/**
 * EGO'nun serbest metin doluluk seviyesinden (örn. "boş") renk tonu tahmin eder.
 * Metnin kendisi değiştirilmez; sadece rengi seçilir. Tanınmayan değerler nötr gri kalır.
 * "yarı dolu" gibi ifadeler yanlışlıkla "dolu" sayılmasın diye ara seviye önce kontrol edilir.
 */
export function getOccupancyTone(level: string): Tone {
  const normalized = level.toLocaleLowerCase("tr-TR");

  if (normalized.includes("boş")) return "ok";
  if (normalized.includes("orta") || normalized.includes("yarı")) return "warn";
  if (normalized.includes("dolu") || normalized.includes("kalabalık")) return "danger";
  return "neutral";
}

// --- Durak ve süre ---

/** Seçili durağa kalan durak sayısını metne çevirir (yedek gösterim). */
export function formatStopsAway(stopsAway: number | null): string | null {
  if (stopsAway === null) return null;
  if (stopsAway === 0) return "Durakta";
  return `${stopsAway} durak uzakta`;
}

/** Kartlarda araç konumunu ve üstünde "Son geçilen durak" yazılıp yazılmayacağını taşır. */
export interface BusLocationInfo {
  label: string;
  /** Gerçek bir durak adıysa `true` ("Son geçilen durak" başlığı gösterilir); yol durumundaysa `false`. */
  isLastPassedStop: boolean;
}

/**
 * Aracın konum bilgisini ve bunun gerçek bir "son geçilen durak" olup olmadığını döner.
 * Örn. `6` ("Nizamiye") -> `isLastPassedStop: true`; `7` ("Metroya doğru yolda") -> `isLastPassedStop: false`.
 */
export function getBusLocationInfo(
  currentStopOrder: number | null,
  stopsAway: number | null = null,
): BusLocationInfo | null {
  if (currentStopOrder !== null) {
    const entry = LINE_STOP_LABELS[currentStopOrder];
    if (entry) {
      return {
        label: entry.label,
        isLastPassedStop: entry.isStop,
      };
    }
  }

  const fallback = formatStopsAway(stopsAway);
  return fallback !== null ? { label: fallback, isLastPassedStop: false } : null;
}

/**
 * Aracın şu an güzergahta nerede olduğunu yalnızca metin olarak döner (harita tooltip'i vb. için).
 */
export function formatBusLocation(
  currentStopOrder: number | null,
  stopsAway: number | null = null,
): string | null {
  return getBusLocationInfo(currentStopOrder, stopsAway)?.label ?? null;
}

/**
 * İki zaman damgası arasında geçen tam saniyeyi döner (asla negatif olmaz).
 * Yeni veri geldiğinde `useNow` tick'i birkaç ms geride kalabileceği için `Math.max(0, ...)`
 * ile alt sınır konur; böylece geri sayım 1 sn yukarı sıçramaz.
 */
export function getElapsedSeconds(fromMs: number, toMs: number): number {
  return Math.max(0, Math.floor((toMs - fromMs) / 1000));
}

/**
 * Son başarılı verinin üstünden `STALE_AFTER_SECONDS` (30 sn) geçtiyse `true` döner.
 * Canlılık göstergesi ve geri sayım dondurma mantığı aynı eşiği kullanır.
 */
export function isDataStale(
  receivedAtMs: number | null,
  nowMs: number | null,
): boolean {
  if (receivedAtMs === null || nowMs === null) {
    return false;
  }

  return getElapsedSeconds(receivedAtMs, nowMs) > STALE_AFTER_SECONDS;
}

/**
 * API'nin verdiği `etaSeconds` değerinden, verinin tarayıcıya ulaştığı andan bu yana geçen
 * süreyi düşerek "şu an" kalan saniyeyi hesaplar. Böylece veri 10 sn'de bir gelse de
 * ekrandaki geri sayım her saniye akar.
 * Sunucunun saati yerine istemcinin kendi saatleri (`receivedAtMs`, `nowMs`) kullanıldığı için
 * telefonun saati yanlış ayarlı olsa bile sonuç doğru kalır (iki değer aynı saatten okunur).
 */
export function getRemainingSeconds(
  etaSeconds: number,
  receivedAtMs: number,
  nowMs: number,
): number {
  const elapsedSeconds = getElapsedSeconds(receivedAtMs, nowMs);
  return Math.max(0, etaSeconds - elapsedSeconds);
}

/**
 * 10 saniyelik yoklamalarda geri sayımın küçük farklarla yukarı zıplamasını önler.
 * Yeni EGO tahmini (`newEtaSeconds`), o an ekranda akan süreden (`currentRemainingSeconds`)
 * pozitif ama `ETA_UPWARD_JITTER_SECONDS` (30 sn) değerinden az fazlaysa mevcut akış korunur.
 * Süre azaldıysa veya fark >= 30 sn ise (gerçek trafik gecikmesi) yeni değer kabul edilir.
 */
export function smoothEtaSeconds(
  newEtaSeconds: number,
  currentRemainingSeconds: number,
): number {
  if (currentRemainingSeconds <= 0) {
    return newEtaSeconds;
  }

  const upwardDiff = newEtaSeconds - currentRemainingSeconds;
  if (upwardDiff > 0 && upwardDiff < ETA_UPWARD_JITTER_SECONDS) {
    return currentRemainingSeconds;
  }

  return newEtaSeconds;
}

/** Kalan saniyeyi dakikaya yukarı yuvarlar (EGO'nun "9 dk" gösterimiyle uyumlu). */
export function toEtaMinutes(seconds: number): number {
  return Math.ceil(seconds / 60);
}

/** Ring durağa çok yakın mı? (Dakika yerine "Gelmek üzere" yazmak için.) */
export function isArriving(seconds: number): boolean {
  return seconds < ARRIVING_THRESHOLD_SECONDS;
}

/** Kalan süre 3 dakikanın altındaysa (ama henüz "Gelmek üzere" olmadıysa) saniyeli geri sayım açılır. */
export function shouldShowSecondsCountdown(seconds: number): boolean {
  return (
    seconds >= ARRIVING_THRESHOLD_SECONDS &&
    seconds < SECONDS_COUNTDOWN_THRESHOLD_SECONDS
  );
}

/** Toplam saniyeyi dakika ve kalan saniye parçalarına böler (örn. 179 -> { minutes: 2, seconds: 59 }). */
export function splitSecondsToClock(totalSeconds: number): {
  minutes: number;
  seconds: number;
} {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  return {
    minutes: Math.floor(safeSeconds / 60),
    seconds: safeSeconds % 60,
  };
}

/**
 * İlk duraktan planlı kalkışa kalan dakikadan, veri alındığından beri geçen tam dakikaları düşer.
 * Normal 10 sn'lik yoklamada `elapsedMinutes` 0 olduğu için EGO'nun değeri korunur;
 * bağlantı gecikirse ekrandaki dakikanın donup kalmasını önler.
 */
export function getRemainingScheduledMinutes(
  minutesUntilDeparture: number | null,
  receivedAtMs: number | null,
  nowMs: number | null,
): number | null {
  if (minutesUntilDeparture === null) {
    return null;
  }

  if (receivedAtMs === null || nowMs === null) {
    return Math.max(0, minutesUntilDeparture);
  }

  const elapsedMinutes = Math.max(0, Math.floor((nowMs - receivedAtMs) / 60_000));
  return Math.max(0, minutesUntilDeparture - elapsedMinutes);
}

/** Toplam dakikayı saat ve kalan dakika parçalarına böler (örn. 146 -> { hours: 2, minutes: 26 }). */
export function splitMinutesToDuration(totalMinutes: number): {
  hours: number;
  minutes: number;
} {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  return {
    hours: Math.floor(safeMinutes / 60),
    minutes: safeMinutes % 60,
  };
}

/** "Canlı • X sn önce" göstergesi için geçen süreyi kısa Türkçe metne çevirir. */
export function formatSecondsAgo(seconds: number): string {
  if (seconds < 5) return "az önce";
  if (seconds < 60) return `${seconds} sn önce`;
  return `${Math.floor(seconds / 60)} dk önce`;
}

/**
 * Saat biçimlendiricisi modül seviyesinde BİR KEZ oluşturulur (her render'da yeniden kurmak pahalıdır).
 * Saat dilimi sabit: kullanıcı yurt dışı ayarlı bir telefonla baksa bile Ankara saati görünür.
 */
const clockFormatter = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

/** Milisaniye cinsinden zaman damgasını "16:42" biçiminde saate çevirir. */
export function formatClockTime(timestampMs: number): string {
  return clockFormatter.format(timestampMs);
}
