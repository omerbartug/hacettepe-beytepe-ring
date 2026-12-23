// Saha gözlemi için tamamen izole edilmiş araç içi doluluk rozeti.
// `config.ts` içindeki `FEATURES.showOccupancy` değeri `false` yapıldığında veya
// araçta doluluk sensörü yoksa (`occupancy === null`) hiçbir şey render etmez.
// EGO'dan gelen metin (`occupancy.level`) yapay olarak değiştirilmeden olduğu gibi gösterilir.

import { FEATURES } from "@/lib/config";
import { getOccupancyTone, type Tone } from "@/lib/format";
import type { BusOccupancy } from "@/types/ring";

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

export interface OccupancyBadgeProps {
  occupancy: BusOccupancy | null;
}

export function OccupancyBadge({ occupancy }: OccupancyBadgeProps) {
  if (!FEATURES.showOccupancy || occupancy === null) {
    return null;
  }

  const tone = getOccupancyTone(occupancy.level);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${PILL_STYLES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[tone]}`}
      />
      <span>Doluluk: {occupancy.level}</span>
    </span>
  );
}
