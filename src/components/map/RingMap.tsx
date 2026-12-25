"use client";

// SSR Koruma Kapısı (Kutu 4).
// Leaflet tarayıcıdaki `window` nesnesine ihtiyaç duyduğu için sunucuda (SSR) render edilemez.
// Next.js 16 kuralı gereği `next/dynamic(..., { ssr: false })` yalnızca bir Client Component
// içinden çağrılabilir; bu dosya o sınırı tek yerde izole eder.

import dynamic from "next/dynamic";
import type { Coordinates, RingBus } from "@/types/ring";

export interface RingMapProps {
  /** Hedef durağın harita koordinatı. */
  stopCoordinates: Coordinates;
  /** Durak adı (haritadaki pin etiketi için). */
  stopName: string;
  /** Durak kodu (erişilebilirlik ve etiket için). */
  stopId: string;
  /** Haritanın ilk açılışta kadraja alacağı [güneybatı, kuzeydoğu] hat sınırları. */
  routeBounds: readonly [Coordinates, Coordinates];
  /** Durağa yaklaşan canlı ringler (ilk sırada en yakın araç). */
  incoming: readonly RingBus[];
  /** Durağı geçmiş ringler (haritada 20 sn gri/soluk görünür, sonra kaybolur). */
  passed: readonly RingBus[];
  /** Durağı geçmiş araçların ilk görülme anları (`busId -> ms`). */
  passedFirstSeenMap: ReadonlyMap<string, number>;
  /** Son başarılı verinin tarayıcıya ulaştığı an (ms). */
  receivedAtMs: number | null;
  /** Saniyelik güncellenen şu anki zaman (ms). */
  nowMs: number | null;
  /** Veri bayatladıysa haritadaki dakika etiketleri gizlenir. */
  isStale: boolean;
}

/**
 * Harita JS paketi tarayıcıya inene kadar gösterilen sabit boyutlu yükleme yüzeyi.
 * Kapsayıcıyla aynı alanı doldurduğu için harita açıldığında sayfa kaymaz (CLS = 0).
 */
function MapLoadingSkeleton() {
  return (
    <div
      aria-label="Harita yükleniyor"
      className="relative h-full w-full overflow-hidden bg-surface"
    >
      <div className="h-full w-full animate-pulse bg-linear-to-b from-zinc-100 via-surface to-zinc-100" />
    </div>
  );
}

const DynamicRingMapView = dynamic<RingMapProps>(
  () => import("./RingMapView").then((module) => module.RingMapView),
  {
    ssr: false,
    loading: () => <MapLoadingSkeleton />,
  },
);

export function RingMap(props: RingMapProps) {
  return <DynamicRingMapView {...props} />;
}
