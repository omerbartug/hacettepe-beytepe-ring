// Saf (pure) geometri ve akıcı hareket motoru (Kutu 2).
// React veya harita kütüphanesine hiçbir bağımlılığı yoktur; Node.js ile doğrudan test edilebilir.
//
// İki çalışma modu (`FEATURES.useRoutePrediction` ile tek satırda değiştirilebilir):
// 1. Tahminli Akıcı Mod (`useRoutePrediction = true`, 4 kalkanlı):
//    - Kalkan 1 (No-Moonwalk): Yeni GPS ekrandaki tahminin biraz gerisindeyse otobüs asla geri
//      vitesle kaymaz; olduğu yerde bekleyip gerçek aracın yetişmesini bekler.
//    - Kalkan 2 (Trafik Hız Kalkanı): `min(anlıkHız, ölçülenOrtalamaHız) * 0.75` kullanılır;
//      dur-kalk trafikte anlık hız fırlaması otomatik bastırılır, <5 km/s ise 0 m tahmin edilir.
//    - Kalkan 3 (Frenleyen Süzülme): En fazla 8 sn / 100 m tavanıyla parabolik yavaşlayarak durur.
//    - Kalkan 4 (Durak Freni): Hedef durağı (10620) asla kendi kendine geçmez.
// 2. Tahminsiz Güvenli Mod (`useRoutePrediction = false`):
//    - İki gerçek GPS noktası arasında 2.5 sn hızlı ve yumuşak kaydırma (yol kıvrımı veya düz çizgi).

import { BUS_ANIMATION, FEATURES } from "@/lib/config";
import type { Coordinates } from "@/types/ring";

const METERS_PER_DEGREE_LAT = 111_320;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Bozuk GPS hız verilerine (örn. 180 km/s) karşı fiziksel şehir içi ring tavanı (~50 km/s). */
const MAX_PLAUSIBLE_SPEED_MPS = 14;

/** Verilen enlemde 1 derece boylamın metre cinsinden karşılığı. */
function metersPerDegreeLng(lat: number): number {
  return METERS_PER_DEGREE_LAT * Math.cos(lat * DEG_TO_RAD);
}

/** İki coğrafi nokta arasındaki yaklaşık mesafeyi (metre) hızlı düzlem yaklaşımıyla döner. */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const avgLat = (a.lat + b.lat) / 2;
  const dy = (b.lat - a.lat) * METERS_PER_DEGREE_LAT;
  const dx = (b.lng - a.lng) * metersPerDegreeLng(avgLat);
  return Math.hypot(dx, dy);
}

/** `from` noktasından `to` noktasına pusula açısını (0-359°, 0 = Kuzey, saat yönü) döner. */
export function bearingDegrees(from: Coordinates, to: Coordinates): number | null {
  const avgLat = (from.lat + to.lat) / 2;
  const dy = (to.lat - from.lat) * METERS_PER_DEGREE_LAT;
  const dx = (to.lng - from.lng) * metersPerDegreeLng(avgLat);

  if (Math.hypot(dx, dy) < 1e-6) {
    return null;
  }

  return normalizeAngle(Math.atan2(dx, dy) * RAD_TO_DEG);
}

/** Herhangi bir derece değerini [0, 360) aralığına indirger. */
export function normalizeAngle(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * İki açı arasındaki en kısa dönüş farkını [-180, +180] aralığında döner.
 * Örn. 359° -> 2° geçişinde -357° yerine +3° döndürerek "topaç gibi ters dönme" hatasını önler.
 */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  const diff = (normalizeAngle(toDeg) - normalizeAngle(fromDeg) + 540) % 360;
  return diff - 180;
}

/** İki açı arasında en kısa yoldan yumuşak geçiş yapar (`t`: 0..1). */
export function interpolateAngle(
  fromDeg: number | null,
  toDeg: number | null,
  t: number,
): number | null {
  if (fromDeg === null && toDeg === null) {
    return null;
  }
  if (fromDeg === null) {
    return normalizeAngle(toDeg as number);
  }
  if (toDeg === null) {
    return normalizeAngle(fromDeg);
  }

  const clampedT = Math.max(0, Math.min(1, t));
  return normalizeAngle(fromDeg + shortestAngleDelta(fromDeg, toDeg) * clampedT);
}

/** Bir GPS noktasının güzergah çizgisi üzerindeki izdüşüm sonucu. */
export interface RouteProjection {
  /** Güzergah başlangıcından bu noktaya kadar olan mesafe (metre). */
  distanceAlongMeters: number;
  /** Noktanın güzergah çizgisine dik uzaklığı (metre). */
  lateralOffsetMeters: number;
  /** Çizgi üzerindeki en yakın koordinat. */
  coordinates: Coordinates;
  /** Bu segmentin ileri gidiş yönü (0-359°). */
  heading: number | null;
}

/** Önceden uzunlukları hesaplanmış güzergah indeksi (her frame sıfırdan mesafe hesaplamaz). */
export interface RouteTrack {
  readonly points: readonly Coordinates[];
  /** `cumulativeMeters[i]`: başlangıçtan `points[i]` noktasına toplam mesafe (metre). */
  readonly cumulativeMeters: readonly number[];
  readonly totalMeters: number;
}

/** Koordinat dizisinden hızlı projeksiyon ve örnekleme yapan `RouteTrack` oluşturur. */
export function createRouteTrack(
  points: readonly Coordinates[],
): RouteTrack | null {
  if (points.length < 2) {
    return null;
  }

  const cumulativeMeters: number[] = [0];
  let totalMeters = 0;

  for (let i = 1; i < points.length; i += 1) {
    totalMeters += distanceMeters(points[i - 1], points[i]);
    cumulativeMeters.push(totalMeters);
  }

  if (totalMeters <= 0) {
    return null;
  }

  return {
    points,
    cumulativeMeters,
    totalMeters,
  };
}

/** Bir GPS koordinatını güzergah çizgisinin en yakın noktasına izdüşürür. */
export function projectOntoRoute(
  track: RouteTrack,
  point: Coordinates,
): RouteProjection {
  let bestDistanceSq = Infinity;
  let bestDistanceAlong = 0;
  let bestCoord = track.points[0];
  let bestHeading: number | null = null;

  for (let i = 0; i < track.points.length - 1; i += 1) {
    const a = track.points[i];
    const b = track.points[i + 1];
    const avgLat = (a.lat + b.lat) / 2;
    const lngScale = metersPerDegreeLng(avgLat);

    const bx = (b.lng - a.lng) * lngScale;
    const by = (b.lat - a.lat) * METERS_PER_DEGREE_LAT;
    const px = (point.lng - a.lng) * lngScale;
    const py = (point.lat - a.lat) * METERS_PER_DEGREE_LAT;

    const segLenSq = bx * bx + by * by;
    const t =
      segLenSq > 0
        ? Math.max(0, Math.min(1, (px * bx + py * by) / segLenSq))
        : 0;

    const projX = bx * t;
    const projY = by * t;
    const dx = px - projX;
    const dy = py - projY;
    const distSq = dx * dx + dy * dy;

    if (distSq < bestDistanceSq) {
      bestDistanceSq = distSq;
      const segLen = Math.sqrt(segLenSq);
      bestDistanceAlong = track.cumulativeMeters[i] + segLen * t;
      bestCoord = {
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
      };
      bestHeading = bearingDegrees(a, b);
    }
  }

  return {
    distanceAlongMeters: bestDistanceAlong,
    lateralOffsetMeters: Math.sqrt(bestDistanceSq),
    coordinates: bestCoord,
    heading: bestHeading,
  };
}

/** Güzergah başından `distanceAlongMeters` metre ilerideki tam konum ve yol yönünü döner. */
export function sampleRouteAtDistance(
  track: RouteTrack,
  distanceAlongMeters: number,
): { coordinates: Coordinates; heading: number | null } {
  const clamped = Math.max(0, Math.min(track.totalMeters, distanceAlongMeters));

  for (let i = 0; i < track.points.length - 1; i += 1) {
    const segStart = track.cumulativeMeters[i];
    const segEnd = track.cumulativeMeters[i + 1];

    if (clamped <= segEnd || i === track.points.length - 2) {
      const a = track.points[i];
      const b = track.points[i + 1];
      const segLen = segEnd - segStart;
      const t =
        segLen > 0 ? Math.max(0, Math.min(1, (clamped - segStart) / segLen)) : 0;

      return {
        coordinates: {
          lat: a.lat + (b.lat - a.lat) * t,
          lng: a.lng + (b.lng - a.lng) * t,
        },
        heading: bearingDegrees(a, b),
      };
    }
  }

  const lastIndex = track.points.length - 1;
  return {
    coordinates: track.points[lastIndex],
    heading: bearingDegrees(track.points[lastIndex - 1], track.points[lastIndex]),
  };
}

export interface MotionPose {
  coordinates: Coordinates;
  heading: number | null;
}

/** 4 kalkanlı güzergah ileri akışı için opsiyonel bağlam. */
export interface RoutePredictionOptions {
  /** Tahminli mod açık mı (`FEATURES.useRoutePrediction`). */
  enabled?: boolean;
  /** EGO anlık hızı (km/s). */
  speedKmh: number | null;
  /** Son iki gerçek GPS örneğinden ölçülen ortalama güzergah hızı (m/sn). */
  measuredSpeedMps: number | null;
  /** GPS verisinin toplam yaşı (EGO konum yaşı + CDN/önbellek yaşı, saniye). */
  totalAgeSeconds: number;
  /** Hedef durağın (Beytepe Metro 10620) güzergah üzerindeki üst sınırı (metre). */
  stopClampMeters: number;
}

export type MotionSegment =
  | {
      mode: "instant";
      target: MotionPose;
      startedAtMs: number;
      durationMs: number;
    }
  | {
      mode: "linear";
      from: MotionPose;
      to: MotionPose;
      startedAtMs: number;
      durationMs: number;
    }
  | {
      mode: "route";
      track: RouteTrack;
      fromDistanceMeters: number;
      toDistanceMeters: number;
      fromHeading: number | null;
      toHeading: number | null;
      startedAtMs: number;
      durationMs: number;
    }
  | {
      mode: "route-predict";
      track: RouteTrack;
      /** Ekrandaki mevcut başlangıç mesafesi (metre). */
      startDistanceMeters: number;
      /** GPS yaşı telafisi sonrası yetişilecek temel mesafe (metre). */
      targetDistanceMeters: number;
      /** Başlangıç frenleyen süzülme hızı (m/sn). */
      coastSpeedMps: number;
      /** İleri süzülmenin aşamayacağı ek mesafe tavanı (metre). */
      maxCoastMeters: number;
      /** Hedef durak üst sınırı (10620 durağını asla kendi kendine geçmez). */
      stopClampMeters: number;
      fromHeading: number | null;
      toHeading: number | null;
      startedAtMs: number;
      blendDurationMs: number;
      coastDurationMs: number;
    };

/**
 * Kalkan 2 (Trafik Hız Kalkanı):
 * - Araç duruyorsa (< minMovingSpeedKmh) 0 m/sn döner (kırmızı ışık/durak koruması).
 * - Ölçülen ortalama hız varsa `min(anlıkHız, ortalamaHız) * 0.75` alır; böylece dur-kalk
 *   trafikte anlık 30 km/s fırlaması otomatik bastırılır.
 * - İlk örnekte (ölçülen hız henüz yoksa) daha temkinli (%55) hız kullanır.
 */
export function computeSafePredictionSpeedMps(
  speedKmh: number | null,
  measuredSpeedMps: number | null,
): number {
  if (
    speedKmh === null ||
    !Number.isFinite(speedKmh) ||
    speedKmh < BUS_ANIMATION.minMovingSpeedKmh
  ) {
    return 0;
  }

  const instantMps = Math.min(MAX_PLAUSIBLE_SPEED_MPS, speedKmh / 3.6);

  if (measuredSpeedMps !== null && Number.isFinite(measuredSpeedMps)) {
    const safeMeasured = Math.max(0, Math.min(MAX_PLAUSIBLE_SPEED_MPS, measuredSpeedMps));
    return Math.min(instantMps, safeMeasured) * BUS_ANIMATION.predictionSpeedFactor;
  }

  return instantMps * 0.55;
}

/**
 * Haritada ilk kez görülen bir yaklaşan araç için başlangıç segmenti üretir.
 * Tahminli mod açıksa araç ilk saniyede bile GPS yaşı telafili konumdan yumuşakça süzülmeye başlar;
 * kapalıysa veya araç güzergah dışındaysa tam gerçek GPS noktasında durur.
 */
export function createInitialMotionSegment(
  pose: MotionPose,
  routeTrack: RouteTrack | null,
  startedAtMs: number,
  prediction?: RoutePredictionOptions,
): MotionSegment {
  const predictionEnabled = prediction?.enabled ?? FEATURES.useRoutePrediction;

  if (predictionEnabled && prediction && routeTrack !== null) {
    const proj = projectOntoRoute(routeTrack, pose.coordinates);
    if (proj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters) {
      const safeSpeedMps = computeSafePredictionSpeedMps(
        prediction.speedKmh,
        prediction.measuredSpeedMps,
      );
      const clampedAgeSec = Math.max(
        0,
        Math.min(BUS_ANIMATION.maxGpsAgeCompensateSec, prediction.totalAgeSeconds),
      );
      const ageLeadMeters = Math.min(
        BUS_ANIMATION.maxPredictionMeters * 0.65,
        safeSpeedMps * clampedAgeSec,
      );
      const startDist = Math.min(
        prediction.stopClampMeters,
        proj.distanceAlongMeters + ageLeadMeters,
      );
      const remainingHeadroom = Math.max(
        0,
        BUS_ANIMATION.maxPredictionMeters - ageLeadMeters,
      );

      return {
        mode: "route-predict",
        track: routeTrack,
        startDistanceMeters: startDist,
        targetDistanceMeters: startDist,
        coastSpeedMps: safeSpeedMps,
        maxCoastMeters: remainingHeadroom,
        stopClampMeters: prediction.stopClampMeters,
        fromHeading: pose.heading ?? proj.heading,
        toHeading: pose.heading ?? proj.heading,
        startedAtMs,
        blendDurationMs: 0,
        coastDurationMs:
          safeSpeedMps > 0 ? BUS_ANIMATION.maxCoastDurationSec * 1000 : 0,
      };
    }
  }

  return {
    mode: "instant",
    target: pose,
    startedAtMs,
    durationMs: 0,
  };
}

/**
 * İki konum arasında en güvenli ve akıcı geçiş stratejisini seçer:
 * - `useRoutePrediction = true` + araç 130 çizgisinde -> 4 kalkanlı `route-predict`
 * - `useRoutePrediction = false` (tahminsiz safe mod) -> 2.5 sn hızlı gerçek GPS yakalama (`route` / `linear`)
 * - Dev sıçrama (> maxJumpMeters) -> uçmadan doğrudan otur (`instant`)
 */
export function createMotionSegment(
  from: MotionPose,
  to: MotionPose,
  routeTrack: RouteTrack | null,
  startedAtMs: number,
  durationMs: number = BUS_ANIMATION.safeCatchupDurationMs,
  prediction?: RoutePredictionOptions,
): MotionSegment {
  const directDistance = distanceMeters(from.coordinates, to.coordinates);

  // Dev sıçramada (örn. sekme dakikalarca kapalı kaldı) haritada uçmak yerine doğrudan otur.
  if (directDistance > BUS_ANIMATION.maxJumpMeters) {
    return createInitialMotionSegment(to, routeTrack, startedAtMs, prediction);
  }

  const predictionEnabled = prediction?.enabled ?? FEATURES.useRoutePrediction;

  // 1. 4 kalkanlı güzergah tahmin modu (yalnızca aktif araçlar ve güzergah üzerindeyken).
  if (predictionEnabled && prediction && routeTrack !== null) {
    const fromProj = projectOntoRoute(routeTrack, from.coordinates);
    const toProj = projectOntoRoute(routeTrack, to.coordinates);

    const bothNearRoute =
      fromProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters &&
      toProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters;

    if (bothNearRoute) {
      const safeSpeedMps = computeSafePredictionSpeedMps(
        prediction.speedKmh,
        prediction.measuredSpeedMps,
      );
      const clampedAgeSec = Math.max(
        0,
        Math.min(BUS_ANIMATION.maxGpsAgeCompensateSec, prediction.totalAgeSeconds),
      );
      const ageLeadMeters = Math.min(
        BUS_ANIMATION.maxPredictionMeters * 0.65,
        safeSpeedMps * clampedAgeSec,
      );
      const compensatedTarget = Math.min(
        prediction.stopClampMeters,
        toProj.distanceAlongMeters + ageLeadMeters,
      );

      const currentDist = Math.min(
        prediction.stopClampMeters,
        fromProj.distanceAlongMeters,
      );
      const backtrack = currentDist - compensatedTarget;

      // Kalkan 1 (No-Moonwalk): Yeni gerçek GPS ekrandaki tahminin biraz gerisindeyse
      // otobüsü geriye çekme; olduğu yerde bekleyip gerçek otobüsün yetişmesini bekle.
      if (
        backtrack > 0 &&
        backtrack <= BUS_ANIMATION.noMoonwalkMaxBacktrackMeters
      ) {
        return {
          mode: "route-predict",
          track: routeTrack,
          startDistanceMeters: currentDist,
          targetDistanceMeters: currentDist,
          coastSpeedMps: 0,
          maxCoastMeters: 0,
          stopClampMeters: prediction.stopClampMeters,
          fromHeading: from.heading ?? fromProj.heading,
          toHeading: to.heading ?? toProj.heading,
          startedAtMs,
          blendDurationMs: 0,
          coastDurationMs: 0,
        };
      }

      const remainingHeadroom = Math.max(
        0,
        BUS_ANIMATION.maxPredictionMeters - ageLeadMeters,
      );
      const catchupDistance = Math.abs(compensatedTarget - currentDist);
      const blendMs =
        catchupDistance >= BUS_ANIMATION.minMoveMeters
          ? BUS_ANIMATION.blendDurationMs
          : 0;

      return {
        mode: "route-predict",
        track: routeTrack,
        startDistanceMeters: currentDist,
        targetDistanceMeters: compensatedTarget,
        coastSpeedMps: safeSpeedMps,
        maxCoastMeters: remainingHeadroom,
        stopClampMeters: prediction.stopClampMeters,
        fromHeading: from.heading ?? fromProj.heading,
        toHeading: to.heading ?? toProj.heading,
        startedAtMs,
        blendDurationMs: blendMs,
        coastDurationMs:
          safeSpeedMps > 0 ? BUS_ANIMATION.maxCoastDurationSec * 1000 : 0,
      };
    }
  }

  // 2. Tahminsiz güvenli mod (veya güzergah dışı / `passed` araçlar):
  if (directDistance < BUS_ANIMATION.minMoveMeters || durationMs <= 0) {
    return {
      mode: "instant",
      target: to,
      startedAtMs,
      durationMs: 0,
    };
  }

  if (routeTrack !== null) {
    const fromProj = projectOntoRoute(routeTrack, from.coordinates);
    const toProj = projectOntoRoute(routeTrack, to.coordinates);
    const routeDelta = toProj.distanceAlongMeters - fromProj.distanceAlongMeters;

    const bothNearRoute =
      fromProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters &&
      toProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters;

    // Yalnızca anlamlı ileri ilerlemede yol kıvrımını takip et (yan yanaşmada donma önlenir).
    if (
      bothNearRoute &&
      routeDelta > BUS_ANIMATION.minMoveMeters &&
      routeDelta <= BUS_ANIMATION.maxJumpMeters
    ) {
      return {
        mode: "route",
        track: routeTrack,
        fromDistanceMeters: fromProj.distanceAlongMeters,
        toDistanceMeters: toProj.distanceAlongMeters,
        fromHeading: from.heading ?? fromProj.heading,
        toHeading: to.heading ?? toProj.heading,
        startedAtMs,
        durationMs,
      };
    }
  }

  const travelBearing = bearingDegrees(from.coordinates, to.coordinates);
  return {
    mode: "linear",
    from: {
      coordinates: from.coordinates,
      heading: from.heading ?? travelBearing,
    },
    to: {
      coordinates: to.coordinates,
      heading: to.heading ?? travelBearing,
    },
    startedAtMs,
    durationMs,
  };
}

/** Yumuşak yetişme için ease-out-cubic eğrisi (`t`: 0..1). */
function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Verilen `nowMs` anında aracın ekranda olması gereken konumunu ve açısını hesaplar.
 */
export function evaluateMotionSegment(
  segment: MotionSegment,
  nowMs: number,
): MotionPose & { isComplete: boolean } {
  if (segment.mode === "instant") {
    return {
      coordinates: segment.target.coordinates,
      heading: segment.target.heading,
      isComplete: true,
    };
  }

  if (segment.mode === "route-predict") {
    const elapsedMs = Math.max(0, nowMs - segment.startedAtMs);
    const totalDurationMs = Math.max(
      segment.blendDurationMs,
      segment.coastDurationMs,
    );
    const isComplete = totalDurationMs <= 0 || elapsedMs >= totalDurationMs;

    // Faz 1: Ekrandaki mevcut konumdan telafili hedefe yumuşak yetişme.
    const blendT =
      segment.blendDurationMs > 0
        ? Math.max(0, Math.min(1, elapsedMs / segment.blendDurationMs))
        : 1;
    const blendedDist =
      segment.startDistanceMeters +
      (segment.targetDistanceMeters - segment.startDistanceMeters) *
        easeOutCubic(blendT);

    // Faz 2 (Kalkan 3): Parabolik frenleyen süzülme — v(t) = v0 * (1 - t / T).
    let coastMeters = 0;
    if (segment.coastSpeedMps > 0 && segment.coastDurationMs > 0) {
      const coastDurationSec = segment.coastDurationMs / 1000;
      const coastElapsedSec = Math.min(coastDurationSec, elapsedMs / 1000);
      const rawCoast =
        segment.coastSpeedMps *
        coastElapsedSec *
        (1 - coastElapsedSec / (2 * coastDurationSec));
      coastMeters = Math.min(segment.maxCoastMeters, Math.max(0, rawCoast));
    }

    // Kalkan 4 (Durak Freni): Hedef durağı (10620) asla kendi kendine geçme.
    const finalDist = Math.min(
      segment.stopClampMeters,
      blendedDist + coastMeters,
    );
    const sampled = sampleRouteAtDistance(segment.track, finalDist);

    const heading =
      sampled.heading ??
      interpolateAngle(segment.fromHeading, segment.toHeading, blendT);

    return {
      coordinates: sampled.coordinates,
      heading,
      isComplete,
    };
  }

  const rawProgress =
    segment.durationMs > 0 ? (nowMs - segment.startedAtMs) / segment.durationMs : 1;
  const t = Math.max(0, Math.min(1, rawProgress));
  const isComplete = t >= 1;

  if (segment.mode === "route") {
    const distance =
      segment.fromDistanceMeters +
      (segment.toDistanceMeters - segment.fromDistanceMeters) * t;
    const sampled = sampleRouteAtDistance(segment.track, distance);

    // Son %20'de yol teğetinden EGO'nun gerçek açısına yumuşak geçiş (ani açı sekmesi olmaz).
    let heading =
      sampled.heading ?? interpolateAngle(segment.fromHeading, segment.toHeading, t);
    if (sampled.heading !== null && segment.toHeading !== null && t >= 0.8) {
      const tailT = (t - 0.8) / 0.2;
      heading = interpolateAngle(sampled.heading, segment.toHeading, tailT);
    }

    return {
      coordinates: sampled.coordinates,
      heading,
      isComplete,
    };
  }

  return {
    coordinates: {
      lat:
        segment.from.coordinates.lat +
        (segment.to.coordinates.lat - segment.from.coordinates.lat) * t,
      lng:
        segment.from.coordinates.lng +
        (segment.to.coordinates.lng - segment.from.coordinates.lng) * t,
    },
    heading: interpolateAngle(segment.from.heading, segment.to.heading, t),
    isComplete,
  };
}
