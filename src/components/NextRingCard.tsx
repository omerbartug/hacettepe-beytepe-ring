// Durağa en yakın sıradaki ring için büyük geri sayım kartı (Martı / Uber vurgu kartı).
// Yolda aktif araç yokken ilk duraktan planlı bir kalkış (`nextScheduled`) varsa,
// yanıltıcı "ring yok" mesajı yerine doğrudan o planlı seferi öne çıkarır.

import { OccupancyBadge } from "@/components/OccupancyBadge";
import { TrafficBadge } from "@/components/TrafficBadge";
import { FEATURES } from "@/lib/config";
import {
  formatBusLocation,
  formatClockTime,
  formatVehicleType,
  getRemainingScheduledMinutes,
  getRemainingSeconds,
  isArriving,
  shouldShowSecondsCountdown,
  splitMinutesToDuration,
  splitSecondsToClock,
  toEtaMinutes,
} from "@/lib/format";
import type { RingBus, ScheduledDeparture } from "@/types/ring";

export interface NextRingCardProps {
  /** Durağa en yakın aktif ring (`incoming[0]`). Aktif ring yoksa `null`. */
  bus: RingBus | null;
  /** Yolda aktif ring yokken gösterilecek ilk durak planlı kalkış bilgisi. */
  nextScheduled?: ScheduledDeparture | null;
  /** Günün tüm seferleri sona erdiyse `true`. */
  isServiceEnded?: boolean;
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). İlk render'da `null`. */
  nowMs: number | null;
  /** Veri bayatladıysa (`> STALE_AFTER_SECONDS`) geri sayım dondurulur ve sahte "Gelmek üzere" engellenir. */
  isStale?: boolean;
}

/** İlk veri yüklenirken sayfa yüksekliğinin zıplamaması için aynı boyutta iskelet kart. */
export function NextRingCardSkeleton() {
  return (
    <div
      aria-label="Sıradaki ring yükleniyor"
      className="rounded-card border border-zinc-100 bg-surface/80 p-5"
    >
      <div className="h-3.5 w-24 animate-pulse rounded-md bg-zinc-200" />
      <div className="mt-3 h-14 w-32 animate-pulse rounded-xl bg-zinc-200" />
      <div className="mt-2 h-4 w-36 animate-pulse rounded-md bg-zinc-200" />
      <div className="mt-4 flex gap-2">
        <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-200" />
        <div className="h-6 w-28 animate-pulse rounded-full bg-zinc-200" />
      </div>
    </div>
  );
}

export function NextRingCard({
  bus,
  nextScheduled = null,
  isServiceEnded = false,
  receivedAtMs,
  nowMs,
  isStale = false,
}: NextRingCardProps) {
  // 1. Yolda aktif bir ring yoksa: gün sonu mesajını, planlı kalkışı veya genel boş durumu göster.
  if (bus === null) {
    if (isServiceEnded) {
      return (
        <div className="rounded-card border border-zinc-100 bg-surface/70 p-5">
          <p className="text-base font-semibold text-ink">
            Hattın bugün için başka servisi yok
          </p>
        </div>
      );
    }

    if (nextScheduled !== null) {
      const remainingMinutes = isStale
        ? null
        : getRemainingScheduledMinutes(
            nextScheduled.minutesUntilDeparture,
            receivedAtMs,
            nowMs,
          );
      const duration =
        remainingMinutes !== null
          ? splitMinutesToDuration(remainingMinutes)
          : null;

      return (
        <div className="rounded-card border border-dashed border-brand-200 bg-linear-to-br from-brand-50/80 via-white to-brand-50/30 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">
              Sıradaki Ring • Planlı Sefer
            </span>
            {nextScheduled.departureTime !== null &&
              remainingMinutes !== null && (
                <span className="text-xs font-semibold text-ink-soft tabular-nums">
                  Kalkış {nextScheduled.departureTime}
                </span>
              )}
          </div>

          <div className="mt-2">
            {remainingMinutes !== null ? (
              <div>
                <p className="text-sm font-semibold text-ink-soft">
                  İlk duraktan kalkmasına
                </p>
                {remainingMinutes === 0 ? (
                  <p className="mt-1 text-3xl leading-tight font-extrabold tracking-tight text-brand-600">
                    Kalkmak üzere
                  </p>
                ) : (
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    {duration !== null && duration.hours > 0 && (
                      <>
                        <span className="text-5xl leading-none font-extrabold tracking-tight text-brand-600">
                          {duration.hours}
                        </span>
                        <span className="mr-1.5 text-xl font-bold text-brand-500">
                          sa
                        </span>
                      </>
                    )}
                    {duration !== null && duration.minutes > 0 && (
                      <>
                        <span className="text-5xl leading-none font-extrabold tracking-tight text-brand-600">
                          {duration.minutes}
                        </span>
                        <span className="text-xl font-bold text-brand-500">
                          dk
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : nextScheduled.departureTime !== null ? (
              <div>
                <p className="text-sm font-semibold text-ink-soft">
                  İlk duraktan planlı kalkış
                </p>
                <p className="mt-1 text-5xl leading-none font-extrabold tracking-tight text-brand-600 tabular-nums">
                  {nextScheduled.departureTime}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-2xl leading-tight font-extrabold tracking-tight text-ink-soft">
                  Süre güncel değil
                </p>
                <p className="mt-1 text-sm font-medium text-ink-soft">
                  Bağlantı yenilendiğinde canlı geri sayım devam edecek
                </p>
              </div>
            )}

            <p className="mt-2.5 text-xs font-medium text-ink-soft">
              Şu an yolda aktif ring yok; araç ilk duraktan çıktığında canlı
              süre başlayacak.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-card border border-zinc-100 bg-surface/70 p-5">
        <p className="text-xs font-bold tracking-wider text-ink-soft uppercase">
          Sıradaki Ring
        </p>
        <p className="mt-2 text-lg font-bold text-ink">
          Şu an yaklaşan veya planlı ring yok
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          Yeni bir sefer başladığında otomatik olarak burada görünecek.
        </p>
      </div>
    );
  }

  // 2. Yolda aktif ring var: canlı kalan saniyeyi hesapla.
  const remainingSeconds =
    bus.etaSeconds !== null && receivedAtMs !== null && nowMs !== null
      ? getRemainingSeconds(bus.etaSeconds, receivedAtMs, nowMs)
      : bus.etaSeconds;

  const arrivingSoon =
    remainingSeconds !== null && isArriving(remainingSeconds);
  const showSeconds =
    remainingSeconds !== null && shouldShowSecondsCountdown(remainingSeconds);
  const countdownClock =
    showSeconds && remainingSeconds !== null
      ? splitSecondsToClock(remainingSeconds)
      : null;
  const etaMinutes =
    remainingSeconds !== null ? toEtaMinutes(remainingSeconds) : null;

  // Tahmini varış saati (örn. "~16:42 civarı durakta").
  const arrivalClockText =
    remainingSeconds !== null && nowMs !== null
      ? formatClockTime(nowMs + remainingSeconds * 1000)
      : null;

  const vehicleLabel = formatVehicleType(bus.vehicleType);
  const locationLabel = formatBusLocation(bus.currentStopOrder, bus.stopsAway);

  const hasMetaChips =
    vehicleLabel !== null || locationLabel !== null || bus.isAccessible;
  const hasStatusBadges =
    bus.traffic !== null || (FEATURES.showOccupancy && bus.occupancy !== null);

  return (
    <div
      className={`rounded-card border p-5 ${
        isStale
          ? "border-zinc-200 bg-surface/80"
          : "border-brand-200/90 bg-linear-to-br from-brand-100/80 via-brand-50/90 to-white shadow-card ring-1 ring-brand-500/10"
      }`}
    >
      {/* Üst satır: Haritadaki 1. sıradaki mavi ring ile birebir eşleşen nokta + araç kapı numarası */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase ${
            isStale ? "text-ink-soft" : "text-brand-700"
          }`}
        >
          {!isStale && (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-brand-600 ring-2 ring-brand-200"
            />
          )}
          <span>Sıradaki Ring</span>
        </span>
        <span className="text-xs font-medium text-ink-soft tabular-nums">
          Araç {bus.busId}
        </span>
      </div>

      {/* Ana geri sayım alanı: 1 saniyelik bakışta okunacak dev süre veya "Gelmek üzere" */}
      <div className="mt-2">
        {isStale ? (
          <div>
            <p className="text-2xl leading-tight font-extrabold tracking-tight text-ink-soft">
              Süre güncel değil
            </p>
            <p className="mt-1 text-sm font-medium text-ink-soft">
              Bağlantı yenilendiğinde canlı geri sayım devam edecek
            </p>
          </div>
        ) : arrivingSoon ? (
          <div>
            <div className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-500" />
              </span>
              <p className="text-3xl leading-tight font-extrabold tracking-tight text-brand-600">
                Gelmek üzere
              </p>
            </div>
            <p className="mt-1 text-sm font-medium text-ink-soft">
              Ring durağa yanaşıyor
            </p>
          </div>
        ) : countdownClock !== null ? (
          <div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              {countdownClock.minutes > 0 && (
                <>
                  <span className="text-5xl leading-none font-extrabold tracking-tight text-brand-600">
                    {countdownClock.minutes}
                  </span>
                  <span className="mr-1.5 text-xl font-bold text-brand-500">
                    dk
                  </span>
                </>
              )}
              <span className="text-5xl leading-none font-extrabold tracking-tight text-brand-600">
                {countdownClock.minutes > 0
                  ? String(countdownClock.seconds).padStart(2, "0")
                  : countdownClock.seconds}
              </span>
              <span className="text-xl font-bold text-brand-500">sn</span>
            </div>
            <p className="mt-1.5 h-5 text-sm font-medium text-ink-soft tabular-nums">
              {arrivalClockText !== null
                ? `~${arrivalClockText} civarı durakta`
                : "\u00A0"}
            </p>
          </div>
        ) : etaMinutes !== null ? (
          <div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-6xl leading-none font-extrabold tracking-tight text-brand-600 transition-colors duration-300">
                {etaMinutes}
              </span>
              <span className="text-2xl font-bold text-brand-500">dk</span>
            </div>
            <p className="mt-1.5 h-5 text-sm font-medium text-ink-soft tabular-nums">
              {arrivalClockText !== null
                ? `~${arrivalClockText} civarı durakta`
                : "\u00A0"}
            </p>
          </div>
        ) : (
          <p className="py-2 text-lg font-bold text-ink">
            Varış süresi hesaplanıyor
          </p>
        )}
      </div>

      {/* Araç boyutu (Büyük/Küçük), bulunduğu kampüs durağı ve engelli erişimi çipleri */}
      {hasMetaChips && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {vehicleLabel !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink ring-1 ring-brand-200/80">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-3.5 w-3.5 text-brand-600"
              >
                <path d="M4 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-1 1.732V16a1 1 0 1 1-2 0v-1H7v1a1 1 0 1 1-2 0v-1.268A2 2 0 0 1 4 13V4Zm2 1v4h8V5H6Zm.5 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm7 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
              </svg>
              <span>{vehicleLabel}</span>
            </span>
          )}

          {locationLabel !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink ring-1 ring-zinc-200/90">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-3.5 w-3.5 text-brand-500"
              >
                <path
                  fillRule="evenodd"
                  d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 0 0 .281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 1 0 3 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 0 0 2.273 1.765 11.842 11.842 0 0 0 .976.544l.062.029.018.008.006.003ZM10 11.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z"
                  clipRule="evenodd"
                />
              </svg>
              <span>{locationLabel}</span>
            </span>
          )}

          {bus.isAccessible && (
            <span
              title="Engelli erişimine uygun"
              aria-label="Engelli erişimine uygun"
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-ink-soft ring-1 ring-zinc-200/90"
            >
              <span aria-hidden="true">♿</span>
              <span>Engelli uygun</span>
            </span>
          )}
        </div>
      )}

      {/* Trafik yoğunluğu/gecikme ve saha testi için izole doluluk rozeti */}
      {hasStatusBadges && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <TrafficBadge traffic={bus.traffic} />
          <OccupancyBadge occupancy={bus.occupancy} />
        </div>
      )}
    </div>
  );
}
