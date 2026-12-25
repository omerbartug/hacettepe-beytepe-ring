// OpenFreeMap vektör stilini Uber / Martı tarzı ultra-sade palete dönüştürür:
// - Saf beyaz zemin (#ffffff)
// - Net orta/koyu gri yollar (yalnızca yollar öne çıkar)
// - Çok hafif bina silüetleri
// - Tüm gereksiz harita yazıları ve POI ikonları tamamen gizli
//
// Stil yüklenmeden önce dönüştürüldüğü için harita ilk kareden itibaren bu temayla çizilir
// (renkli/kalabalık haritanın anlık parlaması yaşanmaz).

import type { StyleSpecification } from "maplibre-gl";
import type { RouteStop } from "@/lib/map/routeData";
import type { Coordinates } from "@/types/ring";

const ROUTE_SOURCE_ID = "line-130-route";
const ROUTE_CASING_LAYER_ID = "line-130-route-casing";
const ROUTE_LINE_LAYER_ID = "line-130-route-line";
const STOPS_SOURCE_ID = "line-130-stops";
const STOPS_DOT_LAYER_ID = "line-130-stops-dot";
const STOPS_LABEL_LAYER_ID = "line-130-stops-label";

/** Tek bir vektör katmanına Uber/Martı minimalist renk paletini uygular. */
function styleMinimalLayer(
  layer: StyleSpecification["layers"][number],
): StyleSpecification["layers"][number] {
  // 1. Tüm harita yazılarını ve POI etiketlerini kapat (kendi 130 duraklarımız için tertemiz tuval).
  if (layer.type === "symbol") {
    return {
      ...layer,
      layout: {
        ...layer.layout,
        visibility: "none",
      },
    };
  }

  // 2. Zemin: saf beyaz.
  if (layer.type === "background") {
    return {
      ...layer,
      paint: {
        ...layer.paint,
        "background-color": "#ffffff",
      },
    };
  }

  // 3. Dolgu katmanları: binalar çok zarif açık gri, diğer alanlar neredeyse görünmez nötr.
  if (layer.type === "fill") {
    if (layer.id === "building") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "fill-color": "#eef1f6",
          "fill-outline-color": "#e2e7ef",
        },
      };
    }

    if (layer.id === "water") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "fill-color": "#e8edf3",
        },
      };
    }

    if (layer.id === "park" || layer.id === "landcover_wood") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "fill-color": "#f6f8fa",
        },
      };
    }

    return {
      ...layer,
      paint: {
        ...layer.paint,
        "fill-color": "#fafafa",
      },
    };
  }

  // 4. Çizgi katmanları: sınırlar ve gereksiz çizgiler gizli, yollar net koyu/orta gri.
  if (layer.type === "line") {
    if (
      layer.id.startsWith("boundary") ||
      layer.id.startsWith("railway") ||
      layer.id.startsWith("aeroway")
    ) {
      return {
        ...layer,
        layout: {
          ...layer.layout,
          visibility: "none",
        },
      };
    }

    // Otoyol / ana bulvar iç dolgu (Eskişehir Yolu vb.) -> belirgin koyu gri
    if (
      layer.id === "highway_motorway_inner" ||
      layer.id === "highway_motorway_bridge_inner" ||
      layer.id === "tunnel_motorway_inner" ||
      layer.id === "highway_motorway_subtle"
    ) {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#7b8798",
        },
      };
    }

    // Ana yollar (kampüs ana arteri vb.) -> net koyu-orta gri
    if (
      layer.id === "highway_major_inner" ||
      layer.id === "highway_major_subtle"
    ) {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#8e99aa",
        },
      };
    }

    // Yol kenarlıkları (casing) -> temiz ince kontur
    if (layer.id.endsWith("_casing")) {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#cbd5e1",
        },
      };
    }

    // Ara sokaklar -> net orta gri
    if (layer.id === "highway_minor") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#adb7c6",
        },
      };
    }

    // Yaya yolları / patikalar -> çok hafif ince gri
    if (layer.id === "highway_path") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#d8dfe8",
        },
      };
    }

    if (layer.id === "waterway") {
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "line-color": "#e2e8f0",
        },
      };
    }
  }

  return layer;
}

/**
 * OpenFreeMap stil JSON'unu çeker, Uber/Martı tarzı minimalist gri-beyaz temaya çevirir
 * ve 130 güzergah çizgisi ile ara durak etiketlerini doğrudan stilin en üstüne ekler.
 * Tarayıcı HTTP önbelleğini kullanır; tekrarlı açılışlarda anında gelir.
 */
export async function fetchMinimalVectorStyle(
  styleUrl: string,
  routePoints: readonly Coordinates[],
  routeStops: readonly RouteStop[],
  signal?: AbortSignal,
): Promise<StyleSpecification> {
  const response = await fetch(styleUrl, { signal });
  if (!response.ok) {
    throw new Error(`Harita stili alınamadı: HTTP ${response.status}`);
  }

  const rawStyle = (await response.json()) as StyleSpecification;
  const styledLayers = rawStyle.layers.map(styleMinimalLayer);

  const routeGeoJson: GeoJSON.Feature<GeoJSON.LineString> = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "LineString",
      coordinates: routePoints.map((point) => [point.lng, point.lat]),
    },
  };

  const stopsGeoJson: GeoJSON.FeatureCollection<
    GeoJSON.Point,
    { label: string; order: number }
  > = {
    type: "FeatureCollection",
    features: routeStops.map((stop) => ({
      type: "Feature",
      properties: {
        label: stop.label,
        order: stop.order,
      },
      geometry: {
        type: "Point",
        coordinates: [stop.coordinates.lng, stop.coordinates.lat],
      },
    })),
  };

  return {
    ...rawStyle,
    sources: {
      ...rawStyle.sources,
      [ROUTE_SOURCE_ID]: {
        type: "geojson",
        data: routeGeoJson,
      },
      [STOPS_SOURCE_ID]: {
        type: "geojson",
        data: stopsGeoJson,
      },
    },
    layers: [
      ...styledLayers,
      // Koyu gri yolların üstünde net ayrışması için ince beyaz dış çerçeve (casing)
      {
        id: ROUTE_CASING_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#ffffff",
          "line-width": 7,
          "line-opacity": 0.9,
        },
      },
      // 130 güzergah çizgisi: gri yollardan açıkça ayrılan yumuşak gri-mavi ton
      {
        id: ROUTE_LINE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#5b84c4",
          "line-width": 4.5,
          "line-opacity": 0.88,
        },
      },
      // 130 ara durak noktaları (güzergah üstünde sade beyaz nokta + gri-mavi kenarlık)
      {
        id: STOPS_DOT_LAYER_ID,
        type: "circle",
        source: STOPS_SOURCE_ID,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3, 15, 4.5],
          "circle-color": "#ffffff",
          "circle-stroke-color": "#4a70ad",
          "circle-stroke-width": 2,
        },
      },
      // 130 ara durak etiketleri: sol tarafa hizalı (sağ taraftaki otobüs dk haplarıyla çakışmaz)
      {
        id: STOPS_LABEL_LAYER_ID,
        type: "symbol",
        source: STOPS_SOURCE_ID,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 12, 10, 15, 12],
          "text-anchor": "right",
          "text-offset": [-0.85, 0],
          "text-allow-overlap": false,
          "text-padding": 3,
        },
        paint: {
          "text-color": "#334155",
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.8,
        },
      },
    ],
  };
}
