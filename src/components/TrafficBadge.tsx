// Güzergah trafik yoğunluğunu ve varsa anlamlı pozitif gecikmeyi gösteren çip.
// EGO'nun hatalı `trafik.label` alanı parser'da elendiği için yalnızca temiz `traffic.level` kullanılır.

import {
  formatDelay,
  formatTrafficLevel,
  getTrafficTone,
  type Tone,
} from "@/lib/format";
import type { BusTraffic } from "@/types/ring";

const PILL_STYLES: Record<Tone, string> = {
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-200/80",
  warn: "bg-amber-50 text-amber-800 ring-amber-200/80",
  danger: "bg-rose-50 text-rose-800 ring-rose-200/80",
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200/80",
};

const DOT_STYLES: Record<Tone, string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  danger: "bg-rose-500",
  neutral: "bg-zinc-400",
};

export interface TrafficBadgeProps {
  traffic: BusTraffic | null;
}

export function TrafficBadge({ traffic }: TrafficBadgeProps) {
  if (traffic === null) {
    return null;
  }

  const tone = getTrafficTone(traffic.level);
  const label = formatTrafficLevel(traffic.level);
  const delayText = formatDelay(traffic.delayMinutes);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 tabular-nums ${PILL_STYLES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[tone]}`}
      />
      <span>{label}</span>
      {delayText !== null && (
        <>
          <span aria-hidden="true" className="opacity-50">
            •
          </span>
          <span className="font-bold">{delayText}</span>
        </>
      )}
    </span>
  );
}
