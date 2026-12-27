"use client";

// Harita Sahnesi (Kutu 5 — MapLibre GL JS Vektör Adaptörü + Kutu 3 — 60 FPS Animasyon).
// MapLibre bağımlılığı yalnızca `src/components/map/` içinde yaşar;
// uygulamanın geri kalanı (hareket motoru, veri akışı, kartlar) harita kütüphanesini bilmez.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BUS_ANIMATION, FEATURES, MAP_STYLE } from "@/lib/config";
import { buildVisibleMapBuses, type MapBusRole } from "@/lib/map/buses";
import {
  createInitialMotionSegment,
  createMotionSegment,
  createRouteTrack,
  evaluateMotionSegment,
  projectOntoRoute,
  type MotionSegment,
  type RoutePredictionOptions,
} from "@/lib/map/motion";
import { LINE_130_ROUTE, LINE_130_STOPS } from "@/lib/map/routeData";
import type { Coordinates } from "@/types/ring";
import {
  applyBusElementHeading,
  buildBusTitle,
  createBusMarkerElement,
  updateBusMarkerElement,
} from "./busIcon";
import type { RingMapProps } from "./RingMap";
import { createStopMarkerElement } from "./stopIcon";
import { fetchMinimalVectorStyle } from "./vectorStyle";

// MapLibre v6, Next.js/Turbopack chunk yolundan kendi worker dosyasını otomatik bulamaz.
// Hazır worker dosyasını `public/maplibre-gl-worker.mjs` üzerinden sabit adresle veriyoruz.
setWorkerUrl("/maplibre-gl-worker.mjs");

/**
 * Haritanın üstündeki minimal başlık ve alttaki sürüklenebilir `BottomSheet` payını
 * o anki görünür sheet yüksekliğine göre dinamik hesaplar.
 * Böylece ilk açılışta hat üst yarıya, sheet aşağı çekilip "Hatta dön" denince ise
 * genişlemiş tam alana milimetrik oturur.
 */
function getCameraPadding(container: HTMLElement | null) {
  const containerHeight = container?.clientHeight ?? 760;
  let visibleSheetHeight = Math.round(containerHeight * 0.56);

  if (container) {
    const rawCssVal = getComputedStyle(container)
      .getPropertyValue("--sheet-visible-h")
      .trim();
    const parsed = Number.parseFloat(rawCssVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      visibleSheetHeight = parsed;
    }
  }

  // MapLibre padding toplamı konteyner yüksekliğini aşmamalı (güvenli üst sınır).
  const safeBottom = Math.min(
    Math.round(visibleSheetHeight) + 20,
    Math.max(40, containerHeight - 180),
  );

  return {
    top: 30,
    bottom: safeBottom,
    left: 20,
    right: 20,
  };
}

interface ManagedBus {
  marker: MapLibreMarker;
  element: HTMLDivElement;
  segment: MotionSegment;
  lastTargetCoords: Coordinates;
  lastTargetHeading: number | null;
  lastTargetSpeedKmh: number | null;
  /** Kalkan 2 (Trafik Hız Kalkanı): son gerçek GPS noktasının güzergah mesafesi ve zamanı. */
  lastRealRouteDistMeters: number | null;
  lastRealSamplePerfMs: number;
  measuredSpeedMps: number | null;
  lastRole: MapBusRole;
  lastEtaLabel: string | null;
  lastTitle: string;
}

/** `Coordinates` -> MapLibre `[lng, lat]` çifti (enlem/boylam sırası tek yerde yönetilir). */
function toLngLat(coord: Coordinates): [number, number] {
  return [coord.lng, coord.lat];
}

function toLngLatBounds(
  routeBounds: readonly [Coordinates, Coordinates],
): [[number, number], [number, number]] {
  const [southWest, northEast] = routeBounds;
  return [toLngLat(southWest), toLngLat(northEast)];
}

function isSameCoords(a: Coordinates, b: Coordinates): boolean {
  return a.lat === b.lat && a.lng === b.lng;
}

export function RingMapView({
  stopCoordinates,
  stopName,
  stopId,
  routeBounds,
  incoming,
  passed,
  passedFirstSeenMap,
  receivedAtMs,
  nowMs,
  isStale,
}: RingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const stopMarkerRef = useRef<MapLibreMarker | null>(null);
  const managedBusesRef = useRef<Map<string, ManagedBus>>(new Map());
  const rafIdRef = useRef<number | null>(null);

  const [isMapReady, setIsMapReady] = useState(false);
  const [isCameraDetached, setIsCameraDetached] = useState(false);

  // İlk açılış sınırları ref'te tutulur; harita kurulumu prop referansı değişse bile yeniden başlamaz.
  const initialBoundsRef = useRef(routeBounds);

  // Güzergah indeksi ve hedef durağın (10620) güzergah üzerindeki üst sınırı bir kez hesaplanır.
  const routeTrack = useMemo(() => createRouteTrack(LINE_130_ROUTE), []);
  const stopClampMeters = useMemo(() => {
    if (routeTrack === null) {
      return 0;
    }
    return projectOntoRoute(routeTrack, stopCoordinates).distanceAlongMeters;
  }, [routeTrack, stopCoordinates]);

  const visibleBuses = useMemo(
    () =>
      buildVisibleMapBuses({
        incoming,
        passed,
        passedFirstSeenMap,
        receivedAtMs,
        nowMs,
        isStale,
      }),
    [incoming, passed, passedFirstSeenMap, receivedAtMs, nowMs, isStale],
  );

  /** Tek merkezi 60 FPS animasyon döngüsünü yalnızca aktif hareket varken çalıştırır. */
  const runAnimationTick = useCallback(function tick(nowPerfMs: number) {
    rafIdRef.current = null;
    let hasActiveMotion = false;

    for (const entry of managedBusesRef.current.values()) {
      const pose = evaluateMotionSegment(entry.segment, nowPerfMs);
      entry.marker.setLngLat(toLngLat(pose.coordinates));
      applyBusElementHeading(entry.element, pose.heading);

      if (!pose.isComplete) {
        hasActiveMotion = true;
      }
    }

    if (hasActiveMotion && document.visibilityState === "visible") {
      rafIdRef.current = requestAnimationFrame(tick);
    }
  }, []);

  const ensureAnimationLoop = useCallback(() => {
    if (
      rafIdRef.current === null &&
      document.visibilityState === "visible"
    ) {
      rafIdRef.current = requestAnimationFrame(runAnimationTick);
    }
  }, [runAnimationTick]);

  // 1. MapLibre vektör haritasını kur, Uber/Martı stilini ve 130 güzergah çizgisini ekle.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const abortController = new AbortController();
    const managedBuses = managedBusesRef.current;

    const stopAnimationLoop = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopAnimationLoop();
      } else {
        stopAnimationLoop();
        runAnimationTick(performance.now());
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    let mapInstance: MapLibreMap | null = null;

    void fetchMinimalVectorStyle(
      MAP_STYLE.url,
      LINE_130_ROUTE,
      LINE_130_STOPS,
      abortController.signal,
    )
      .then((minimalStyle) => {
        if (abortController.signal.aborted) {
          return;
        }

        const map = new MapLibreMap({
          container,
          style: minimalStyle,
          bounds: toLngLatBounds(initialBoundsRef.current),
          fitBoundsOptions: {
            padding: getCameraPadding(container),
            maxZoom: 15,
          },
          minZoom: MAP_STYLE.minZoom,
          maxZoom: MAP_STYLE.maxZoom,
          // Düz 2D kuzey-yukarı harita: yanlışlıkla 3D eğme/döndürme olmasın.
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          // Bilgisayar ve mobilde yağ gibi kayma ivmesi (yavaş/ağır sürüklemeyi ortadan kaldırır).
          dragPan: {
            linearity: 0.2,
            deceleration: 1800,
            maxSpeed: 2400,
          },
          attributionControl: false,
        });

        // Fare tekeri ve trackpad yakınlaştırmasını akıcı hâle getir.
        map.scrollZoom.setWheelZoomRate(1 / 250);
        map.addControl(
          new AttributionControl({ compact: true }),
          "bottom-right",
        );

        // Yalnızca gerçek kullanıcı hareketinde (`originalEvent` varken) "Hatta dön" butonunu aç.
        map.on("movestart", (event) => {
          if (event.originalEvent) {
            setIsCameraDetached(true);
          }
        });

        mapInstance = map;
        mapRef.current = map;
        setIsMapReady(true);
      })
      .catch((error: unknown) => {
        if (!abortController.signal.aborted) {
          console.error("[RingMapView] Vektör harita stili yüklenemedi:", error);
        }
      });

    return () => {
      abortController.abort();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopAnimationLoop();

      stopMarkerRef.current?.remove();
      stopMarkerRef.current = null;

      for (const entry of managedBuses.values()) {
        entry.marker.remove();
      }
      managedBuses.clear();

      mapInstance?.remove();
      mapRef.current = null;
      setIsMapReady(false);
    };
  }, [runAnimationTick]);

  // 2. Sabit hedef durak pini (Beytepe Metro 10620).
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) {
      return;
    }

    stopMarkerRef.current?.remove();

    const stopEl = createStopMarkerElement(stopName, stopId);
    const marker = new MapLibreMarker({
      element: stopEl,
      anchor: "center",
    })
      .setLngLat(toLngLat(stopCoordinates))
      .addTo(map);

    stopMarkerRef.current = marker;

    return () => {
      marker.remove();
      if (stopMarkerRef.current === marker) {
        stopMarkerRef.current = null;
      }
    };
  }, [isMapReady, stopCoordinates, stopName, stopId]);

  // 3. Canlı + (20 sn soluk) geçmiş otobüsleri eşitle ve 60 FPS hareket döngüsünü yönet.
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) {
      return;
    }

    const managedBuses = managedBusesRef.current;
    const nowPerfMs = performance.now();
    const activeIds = new Set<string>();
    let needsAnimation = false;

    // `receivedAtMs` HTTP `Age` düşülmüş olarak gelir; aradaki CDN/sunucu ek gecikmesini hesapla.
    const cacheAndPollLagSec =
      receivedAtMs !== null
        ? Math.max(0, Math.min(20, (Date.now() - receivedAtMs) / 1000))
        : 0;

    for (const bus of visibleBuses) {
      activeIds.add(bus.busId);
      const existing = managedBuses.get(bus.busId);
      const nextTitle = buildBusTitle(bus);

      // Güzergah üzerindeki gerçek GPS izdüşümü (Kalkan 2 ortalama hız hesabı için).
      const realRouteProj =
        routeTrack !== null ? projectOntoRoute(routeTrack, bus.coordinates) : null;
      const realRouteDist =
        realRouteProj !== null &&
        realRouteProj.lateralOffsetMeters <= BUS_ANIMATION.maxSnapDistanceMeters
          ? realRouteProj.distanceAlongMeters
          : null;

      // Tahminli mod yalnızca aktif (incoming) araçlarda ve bayat olmayan veride devreye girer.
      const buildPredictionOptions = (
        measuredSpeedMps: number | null,
      ): RoutePredictionOptions | undefined => {
        if (!FEATURES.useRoutePrediction || bus.role === "passed" || isStale) {
          return undefined;
        }
        return {
          enabled: true,
          speedKmh: bus.speedKmh,
          measuredSpeedMps,
          totalAgeSeconds: (bus.gpsAgeSeconds ?? 0) + cacheAndPollLagSec,
          stopClampMeters,
        };
      };

      if (!existing) {
        const initialSegment = createInitialMotionSegment(
          { coordinates: bus.coordinates, heading: bus.heading },
          routeTrack,
          nowPerfMs,
          buildPredictionOptions(null),
        );
        const initialPose = evaluateMotionSegment(initialSegment, nowPerfMs);

        const element = createBusMarkerElement(
          bus.role,
          initialPose.heading,
          bus.etaLabel,
          nextTitle,
        );
        const marker = new MapLibreMarker({
          element,
          anchor: "center",
        })
          .setLngLat(toLngLat(initialPose.coordinates))
          .addTo(map);

        managedBuses.set(bus.busId, {
          marker,
          element,
          segment: initialSegment,
          lastTargetCoords: bus.coordinates,
          lastTargetHeading: bus.heading,
          lastTargetSpeedKmh: bus.speedKmh,
          lastRealRouteDistMeters: realRouteDist,
          lastRealSamplePerfMs: nowPerfMs,
          measuredSpeedMps: null,
          lastRole: bus.role,
          lastEtaLabel: bus.etaLabel,
          lastTitle: nextTitle,
        });

        if (!initialPose.isComplete) {
          needsAnimation = true;
        }
        continue;
      }

      // Ekranda tam o milisaniyedeki çizili konumdan devam et (sıfır zıplama).
      const currentPose = evaluateMotionSegment(existing.segment, nowPerfMs);
      const coordsChanged = !isSameCoords(existing.lastTargetCoords, bus.coordinates);
      const headingChanged = existing.lastTargetHeading !== bus.heading;
      const stoppedNow =
        existing.lastTargetSpeedKmh !== bus.speedKmh &&
        bus.speedKmh !== null &&
        bus.speedKmh < BUS_ANIMATION.minMovingSpeedKmh;

      if (coordsChanged) {
        // Kalkan 2: İki gerçek GPS örneği arasındaki ortalama güzergah hızını ölç.
        if (
          realRouteDist !== null &&
          existing.lastRealRouteDistMeters !== null
        ) {
          const dtSec = (nowPerfMs - existing.lastRealSamplePerfMs) / 1000;
          if (dtSec >= 2 && dtSec <= 90) {
            const deltaDist = realRouteDist - existing.lastRealRouteDistMeters;
            existing.measuredSpeedMps = Math.max(0, deltaDist / dtSec);
          }
        }
        existing.lastRealRouteDistMeters = realRouteDist;
        existing.lastRealSamplePerfMs = nowPerfMs;

        existing.segment = createMotionSegment(
          { coordinates: currentPose.coordinates, heading: currentPose.heading },
          { coordinates: bus.coordinates, heading: bus.heading },
          routeTrack,
          nowPerfMs,
          BUS_ANIMATION.safeCatchupDurationMs,
          buildPredictionOptions(existing.measuredSpeedMps),
        );
        existing.lastTargetCoords = bus.coordinates;
        existing.lastTargetHeading = bus.heading;
        existing.lastTargetSpeedKmh = bus.speedKmh;

        const nextPose = evaluateMotionSegment(existing.segment, nowPerfMs);
        existing.marker.setLngLat(toLngLat(nextPose.coordinates));
        applyBusElementHeading(existing.element, nextPose.heading);
        if (!nextPose.isComplete) {
          needsAnimation = true;
        }
      } else if (stoppedNow && existing.segment.mode === "route-predict") {
        // Araç yeni turda kırmızı ışıkta/durakta durdu (<5 km/s): süzülmeyi hemen nazikçe durdur.
        existing.lastTargetSpeedKmh = bus.speedKmh;
        existing.segment = {
          mode: "instant",
          target: {
            coordinates: currentPose.coordinates,
            heading: bus.heading ?? currentPose.heading,
          },
          startedAtMs: nowPerfMs,
          durationMs: 0,
        };
        applyBusElementHeading(
          existing.element,
          bus.heading ?? currentPose.heading,
        );
      } else {
        existing.lastTargetSpeedKmh = bus.speedKmh;

        if (headingChanged) {
          existing.lastTargetHeading = bus.heading;
          if (currentPose.isComplete) {
            existing.segment = {
              mode: "instant",
              target: { coordinates: currentPose.coordinates, heading: bus.heading },
              startedAtMs: nowPerfMs,
              durationMs: 0,
            };
            applyBusElementHeading(existing.element, bus.heading);
          } else if (
            existing.segment.mode === "route" ||
            existing.segment.mode === "route-predict"
          ) {
            existing.segment.toHeading = bus.heading;
          } else if (existing.segment.mode === "linear") {
            existing.segment.to.heading = bus.heading;
          }
        }

        if (!currentPose.isComplete) {
          needsAnimation = true;
        }
      }

      // Rol veya ufak dakika etiketi değiştiyse mevcut marker DOM'unu yerinde güncelle.
      const visualsChanged =
        existing.lastRole !== bus.role ||
        existing.lastEtaLabel !== bus.etaLabel ||
        existing.lastTitle !== nextTitle;
      if (visualsChanged) {
        const displayHeading = evaluateMotionSegment(
          existing.segment,
          nowPerfMs,
        ).heading;
        updateBusMarkerElement(
          existing.element,
          bus.role,
          displayHeading,
          bus.etaLabel,
          nextTitle,
        );
        existing.lastRole = bus.role;
        existing.lastEtaLabel = bus.etaLabel;
        existing.lastTitle = nextTitle;
      }
    }

    // Listeden çıkan araçları (20 sn dolan `passed` veya sefer bitiren) haritadan kaldır.
    for (const [busId, entry] of managedBuses.entries()) {
      if (!activeIds.has(busId)) {
        entry.marker.remove();
        managedBuses.delete(busId);
      }
    }

    if (needsAnimation) {
      ensureAnimationLoop();
    }
  }, [
    isMapReady,
    visibleBuses,
    routeTrack,
    stopClampMeters,
    receivedAtMs,
    isStale,
    ensureAnimationLoop,
  ]);

  // Sol alt köşedeki "Hatta dön" butonuna basılınca 650 ms akıcı GPU uçuşuyla hatta dön.
  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    setIsCameraDetached(false);
    map.fitBounds(toLngLatBounds(routeBounds), {
      padding: getCameraPadding(containerRef.current),
      maxZoom: 15,
      duration: 650,
      essential: true,
    });
  }, [routeBounds]);

  return (
    <div className="relative h-full w-full bg-white">
      <div ref={containerRef} className="h-full w-full" />

      {/* Sol alt köşede ufak "Hatta dön" butonu: sheet üst kenarıyla birlikte akıcı kayar */}
      <button
        type="button"
        onClick={handleRecenter}
        aria-label="Hatta odaklan"
        title="Hatta odaklan"
        aria-hidden={!isCameraDetached}
        tabIndex={isCameraDetached ? 0 : -1}
        className={`map-recenter-btn absolute left-3 z-40 flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 text-ink shadow-card ring-1 ring-black/8 backdrop-blur-md active:scale-95 ${
          isCameraDetached
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-2 opacity-0"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4.5 w-4.5 text-brand-600"
        >
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
        </svg>
      </button>
    </div>
  );
}
