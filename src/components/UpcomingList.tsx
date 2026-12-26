// Ana kartın altındaki "Sonraki Ringler" bölümü (2. ve 3. ring sıraları).
// Yolda 2. veya 3. ring varsa canlı konum ve varış sürelerini listeler;
// bu iki sıradan biri henüz yola çıkmadıysa ve `nextScheduled` varsa o boş sırayı
// "İlk duraktan kalkmasına: X dk" satırıyla doldurur.

import {
  formatClockTime,
  formatVehicleType,
  getBusLocationInfo,
  getRemainingScheduledMinutes,
  getRemainingSeconds,
  isArriving,
  splitMinutesToDuration,
  toEtaMinutes,
} from "@/lib/format";
import type { RingBus, ScheduledDeparture } from "@/types/ring";

/** Alt listede gösterilecek maksimum sıra sayısı (2. ve 3. ring). */
const MAX_UPCOMING_SLOTS = 2;

export interface UpcomingListProps {
  /** İlk ringden sonraki yaklaşan aktif ringler (`incoming.slice(1)`). */
  buses: RingBus[];
  /** İlk duraktan henüz kalkmamış planlı sefer (boş sıra varsa kullanılır). */
  nextScheduled: ScheduledDeparture | null;
  /** Günün son seferi yoldayken arkadan başka servis gelmeyeceğini belirtmek için `true`. */
  isServiceEnded?: boolean;
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). */
  nowMs: number | null;
  /** Veri bayatladıysa (`> STALE_AFTER_SECONDS`) canlı geri sayım yerine bayat durum gösterilir. */
  isStale?: boolean;
}

/** İlk açılış yüklemesinde alt liste için sade iskelet. */
export function UpcomingListSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="h-3.5 w-28 animate-pulse rounded-md bg-zinc-200" />
      <div className="mt-2.5 flex flex-col gap-2.5">
        <div className="h-16 animate-pulse rounded-2xl bg-surface/80" />
        <div className="h-16 animate-pulse rounded-2xl bg-surface/80" />
      </div>
    </div>
  );
}

interface LiveBusRowProps {
  bus: RingBus;
  receivedAtMs: number | null;
  nowMs: number | null;
  isStale: boolean;
}

/** Halihazırda yolda olan 2. veya 3. ring satırı. */
function LiveBusRow({ bus, receivedAtMs, nowMs, isStale }: LiveBusRowProps) {
  const remainingSeconds = isStale
    ? null
    : bus.etaSeconds !== null && receivedAtMs !== null && nowMs !== null
      ? getRemainingSeconds(bus.etaSeconds, receivedAtMs, nowMs)
      : bus.etaSeconds;

  const arrivingSoon =
    remainingSeconds !== null && isArriving(remainingSeconds);
  const etaMinutes =
    remainingSeconds !== null ? toEtaMinutes(remainingSeconds) : null;

  const arrivalClockText =
    remainingSeconds !== null && nowMs !== null
      ? formatClockTime(nowMs + remainingSeconds * 1000)
      : null;

  const locationInfo = getBusLocationInfo(bus.currentStopOrder, bus.stopsAway);
  const vehicleLabel = formatVehicleType(bus.vehicleType);

  const subtitleParts = [vehicleLabel, `Araç ${bus.busId}`].filter(
    (part): part is string => part !== null,
  );

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-zinc-100 bg-surface/70 px-4 py-3.5">
      {/* Sol ikon: Canlı yoldaki ring */}
      <div
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-zinc-200/80"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
          <path d="M4 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-1 1.732V16a1 1 0 1 1-2 0v-1H7v1a1 1 0 1 1-2 0v-1.268A2 2 0 0 1 4 13V4Zm2 1v4h8V5H6Zm.5 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm7 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
        </svg>
      </div>

      {/* Orta: Son geçilen kampüs durağı (veya "Metroya doğru yolda") + araç boyutu/kapı no */}
      <div className="min-w-0 flex-1">
        {locationInfo?.isLastPassedStop && (
          <p className="text-[10px] leading-none font-semibold tracking-wide text-ink-soft uppercase">
            Son geçilen durak
          </p>
        )}
        <p
          className={`truncate text-sm font-bold text-ink ${
            locationInfo?.isLastPassedStop ? "mt-0.5" : ""
          }`}
        >
          {locationInfo?.label ?? `Araç ${bus.busId}`}
        </p>
        <p className="mt-0.5 truncate text-xs font-medium text-ink-soft">
          {subtitleParts.join(" • ")}
        </p>
      </div>

      {/* Sağ: Kalan dakika + tahmini varış saati */}
      <div className="shrink-0 text-right tabular-nums">
        {arrivingSoon ? (
          <span className="text-sm font-extrabold text-brand-600">
            Gelmek üzere
          </span>
        ) : etaMinutes !== null ? (
          <>
            <p className="text-lg leading-tight font-extrabold text-ink">
              {etaMinutes}{" "}
              <span className="text-xs font-bold text-ink-soft">dk</span>
            </p>
            {arrivalClockText !== null && (
              <p className="text-[11px] font-medium text-ink-soft">
                ~{arrivalClockText}
              </p>
            )}
          </>
        ) : (
          <span className="text-xs font-medium text-ink-soft">—</span>
        )}
      </div>
    </li>
  );
}

interface ScheduledRowProps {
  scheduled: ScheduledDeparture;
  receivedAtMs: number | null;
  nowMs: number | null;
  isStale: boolean;
}

/** Henüz yola çıkmamış, ilk duraktan kalkacak planlı ring satırı. */
function ScheduledRow({
  scheduled,
  receivedAtMs,
  nowMs,
  isStale,
}: ScheduledRowProps) {
  const remainingMinutes = isStale
    ? null
    : getRemainingScheduledMinutes(
        scheduled.minutesUntilDeparture,
        receivedAtMs,
        nowMs,
      );
  const duration =
    remainingMinutes !== null ? splitMinutesToDuration(remainingMinutes) : null;

  const hasRemainingMinutes = remainingMinutes !== null;
  const title = hasRemainingMinutes
    ? "İlk duraktan kalkmasına"
    : "İlk duraktan planlı kalkış";

  const subtitle =
    hasRemainingMinutes && scheduled.departureTime !== null
      ? `Planlı saat: ${scheduled.departureTime} • Henüz yola çıkmadı`
      : "Henüz ilk duraktan yola çıkmadı";

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-dashed border-brand-200 bg-brand-50/35 px-4 py-3.5">
      {/* Sol ikon: Saat / Planlı kalkış */}
      <div
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-100"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
          <path
            fillRule="evenodd"
            d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-13a.75.75 0 0 0-1.5 0v5c0 .414.336.75.75.75h3.5a.75.75 0 0 0 0-1.5h-2.75V5Z"
            clipRule="evenodd"
          />
        </svg>
      </div>

      {/* Orta: "İlk duraktan kalkmasına" açıklaması */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">{title}</p>
        <p className="mt-0.5 truncate text-xs font-medium text-ink-soft tabular-nums">
          {subtitle}
        </p>
      </div>

      {/* Sağ: Kalkışa kalan dakika veya kalkış saati */}
      <div className="shrink-0 text-right tabular-nums">
        {hasRemainingMinutes ? (
          remainingMinutes === 0 ? (
            <span className="text-sm font-extrabold text-brand-600">
              Kalkmak üzere
            </span>
          ) : (
            <p className="text-lg leading-tight font-extrabold text-brand-600">
              {duration !== null && duration.hours > 0 && (
                <>
                  {duration.hours}{" "}
                  <span className="text-xs font-bold text-brand-500">sa</span>
                  {duration.minutes > 0 ? " " : ""}
                </>
              )}
              {duration !== null && duration.minutes > 0 && (
                <>
                  {duration.minutes}{" "}
                  <span className="text-xs font-bold text-brand-500">dk</span>
                </>
              )}
            </p>
          )
        ) : (
          <p className="text-lg leading-tight font-extrabold text-brand-600">
            {scheduled.departureTime ?? "—"}
          </p>
        )}
      </div>
    </li>
  );
}

export function UpcomingList({
  buses,
  nextScheduled,
  isServiceEnded = false,
  receivedAtMs,
  nowMs,
  isStale = false,
}: UpcomingListProps) {
  const upcomingBuses = buses.slice(0, MAX_UPCOMING_SLOTS);
  const hasOpenSlot = upcomingBuses.length < MAX_UPCOMING_SLOTS;
  const showScheduledSlot =
    hasOpenSlot && !isServiceEnded && nextScheduled !== null;
  const showServiceEndedSlot = hasOpenSlot && isServiceEnded;

  // Gösterilecek hiçbir satır yoksa bölümü tamamen gizle.
  if (
    upcomingBuses.length === 0 &&
    !showScheduledSlot &&
    !showServiceEndedSlot
  ) {
    return null;
  }

  return (
    <div>
      <h2 className="px-1 text-xs font-bold tracking-wider text-ink-soft uppercase">
        Sonraki Ringler
      </h2>

      <ul className="mt-2.5 flex flex-col gap-2.5">
        {upcomingBuses.map((bus) => (
          <LiveBusRow
            key={bus.busId}
            bus={bus}
            receivedAtMs={receivedAtMs}
            nowMs={nowMs}
            isStale={isStale}
          />
        ))}

        {showScheduledSlot && nextScheduled !== null && (
          <ScheduledRow
            scheduled={nextScheduled}
            receivedAtMs={receivedAtMs}
            nowMs={nowMs}
            isStale={isStale}
          />
        )}

        {showServiceEndedSlot && (
          <li className="rounded-2xl border border-zinc-100 bg-surface/60 px-4 py-3.5 text-sm font-medium text-ink-soft">
            Hattın bugün için başka servisi yok
          </li>
        )}
      </ul>
    </div>
  );
}
