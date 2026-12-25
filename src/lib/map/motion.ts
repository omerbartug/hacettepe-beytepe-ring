// Saf (pure) geometri ve akıcı hareket (interpolation) motoru (Kutu 2).
// React veya Leaflet'e hiçbir bağımlılığı yoktur: harita kütüphanesi değişse bile
// tek satır değişmeden çalışır ve Node.js ile doğrudan test edilebilir.
//
// Strateji:
// 1. İleri tahmin (extrapolation) YAPILMAZ; yalnızca iki gerçek GPS noktası arasında kaydırılır.
// 2. Araç 130 güzergah çizgisine yakınsa (<= maxSnapDistanceMeters) ve ileri ilerliyorsa
//    yol kıvrımlarını takip ederek kayar ("route" modu).
// 3. Araç güzergah dışındaysa veya güzergah verilmediyse güvenli yedek olarak iki GPS noktası
//    arasında düz çizgide kayar ("linear" modu).
// 4. Dev GPS sıçramalarında (> maxJumpMeters) uçmak yerine doğrudan yeni noktaya yerleşir ("instant").

import { BUS_ANIMATION } from "@/lib/config";
import type { Coordinates } from "@/types/ring";

const METERS_PER_DEGREE_LAT = 111_320;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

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

    const ax = 0;
    const ay = 0;
    const bx = (b.lng - a.lng) * lngScale;
    const by = (b.lat - a.lat) * METERS_PER_DEGREE_LAT;
    const px = (point.lng - a.lng) * lngScale;
    const py = (point.lat - a.lat) * METERS_PER_DEGREE_LAT;

    const segLenSq = bx * bx + by * by;
    const t =
      segLenSq > 0
        ? Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / segLenSq))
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
      const t = segLen > 0 ? Math.max(0, Math.min(1, (clamped - segStart) / segLen)) : 0;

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
    };

/**
 * İki gerçek konum arasında en güvenli ve akıcı geçiş stratejisini seçer:
 * - Küçük GPS titreşimi veya dev sıçrama -> "instant"
 * - Her iki nokta güzergaha yakın ve ileri yöndeyse -> "route" (yol kıvrımlarını takip eder)
 * - Diğer durumlarda -> "linear" (iki gerçek GPS arasında yumuşak düz çizgi)
 */
export function createMotionSegment(
  from: MotionPose,
  to: MotionPose,
  routeTrack: RouteTrack | null,
  startedAtMs: number,
  durationMs: number = BUS_ANIMATION.durationMs,
): MotionSegment {
  const directDistance = distanceMeters(from.coordinates, to.coordinates);

  // Çok küçük titreşim veya dev sıçramada gereksiz/uçan animasyon yapma.
  if (
    directDistance < BUS_ANIMATION.minMoveMeters ||
    directDistance > BUS_ANIMATION.maxJumpMeters ||
    durationMs <= 0
  ) {
    return {
      mode: "instant",
      target: to,
      startedAtMs,
      durationMs: 0,
    };
  }

  // Güzergah takibi mümkün mü? Her iki nokta da 130 yoluna yakınsa ve araç ileri gidiyorsa kullan.
  if (routeTrack !== null) {
    const fromProj = projectOntoRoute(routeTrack, from.coordinates);
    const toProj = projectOntoRoute(routeTrack, to.coordinates);
    const routeDelta = toProj.distanceAlongMeters - fromProj.distanceAlongMeters;

    const bothNearRoute =
      fromProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters &&
      toProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters;
    const isPlausibleForwardMove =
      routeDelta >= -5 && routeDelta <= BUS_ANIMATION.maxJumpMeters;

    if (bothNearRoute && isPlausibleForwardMove) {
      return {
        mode: "route",
        track: routeTrack,
        fromDistanceMeters: fromProj.distanceAlongMeters,
        toDistanceMeters: Math.max(
          fromProj.distanceAlongMeters,
          toProj.distanceAlongMeters,
        ),
        fromHeading: from.heading ?? fromProj.heading,
        toHeading: to.heading ?? toProj.heading,
        startedAtMs,
        durationMs,
      };
    }
  }

  // Güvenli yedek: iki gerçek GPS noktası arasında düz çizgide kaydır.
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

/**
 * Verilen `nowMs` anında aracın ekranda olması gereken konumunu ve açısını hesaplar.
 * Lineer zaman akışı (`t`) kullanılır: 10 sn polling aralıklarında dur-kalk hissi oluşmaz.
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

  const rawProgress =
    segment.durationMs > 0 ? (nowMs - segment.startedAtMs) / segment.durationMs : 1;
  const t = Math.max(0, Math.min(1, rawProgress));
  const isComplete = t >= 1;

  if (segment.mode === "route") {
    const distance =
      segment.fromDistanceMeters +
      (segment.toDistanceMeters - segment.fromDistanceMeters) * t;
    const sampled = sampleRouteAtDistance(segment.track, distance);

    // Hareket halindeyken yolun teğet açısı en doğal kıvrım dönüşünü verir;
    // hareket tamamlanınca EGO'nun son bildirdiği gerçek açıya yumuşakça oturur.
    const heading = isComplete
      ? segment.toHeading ?? sampled.heading
      : sampled.heading ?? interpolateAngle(segment.fromHeading, segment.toHeading, t);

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
