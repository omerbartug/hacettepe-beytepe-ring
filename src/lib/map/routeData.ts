// 130 numaralı Hacettepe Beytepe Ring hattının Teknokent -> Beytepe Metro (10620)
// yönündeki doğrulanmış güzergah çizgisi (OpenStreetMap Relation #16026119, ~4.95 km,
// 2.5m toleranslı Douglas-Peucker ile 39 noktaya sadeleştirilmiş kesintisiz polyline).
//
// Değişikliğe duyarlılık: Kampüs içi güzergah değişirse veya başka bir hat eklenirse
// harita ya da hareket motoru koduna dokunmadan yalnızca bu veri güncellenir.

import type { Coordinates } from "@/types/ring";

export const LINE_130_ROUTE: readonly Coordinates[] = [
  { lat: 39.861163, lng: 32.733451 },
  { lat: 39.861229, lng: 32.733389 },
  { lat: 39.862217, lng: 32.733356 },
  { lat: 39.862556, lng: 32.733405 },
  { lat: 39.862637, lng: 32.73346 },
  { lat: 39.863068, lng: 32.733353 },
  { lat: 39.863754, lng: 32.733348 },
  { lat: 39.86448, lng: 32.733437 },
  { lat: 39.865001, lng: 32.733367 },
  { lat: 39.867607, lng: 32.733273 },
  { lat: 39.867819, lng: 32.73322 },
  { lat: 39.870011, lng: 32.733196 },
  { lat: 39.871769, lng: 32.733112 },
  { lat: 39.872075, lng: 32.733201 },
  { lat: 39.872283, lng: 32.733327 },
  { lat: 39.872647, lng: 32.733767 },
  { lat: 39.872693, lng: 32.733913 },
  { lat: 39.872891, lng: 32.734034 },
  { lat: 39.87312, lng: 32.734043 },
  { lat: 39.873397, lng: 32.733892 },
  { lat: 39.873722, lng: 32.733797 },
  { lat: 39.87387, lng: 32.733807 },
  { lat: 39.875649, lng: 32.734489 },
  { lat: 39.877691, lng: 32.735068 },
  { lat: 39.878921, lng: 32.735293 },
  { lat: 39.880292, lng: 32.735449 },
  { lat: 39.881854, lng: 32.735457 },
  { lat: 39.882939, lng: 32.735427 },
  { lat: 39.896014, lng: 32.733903 },
  { lat: 39.896393, lng: 32.733872 },
  { lat: 39.896473, lng: 32.733894 },
  { lat: 39.896557, lng: 32.734004 },
  { lat: 39.896678, lng: 32.734043 },
  { lat: 39.896962, lng: 32.733884 },
  { lat: 39.897226, lng: 32.73383 },
  { lat: 39.900399, lng: 32.733477 },
  { lat: 39.900782, lng: 32.733356 },
  { lat: 39.903664, lng: 32.733006 },
  { lat: 39.905039, lng: 32.732893 },
];

/** Haritada 130 güzergahı üzerinde gösterilen bir ara durak kaydı. */
export interface RouteStop {
  /** EGO durak sıra numarası (`durak_sira_no`). */
  order: number;
  /** Haritada gösterilecek sade öğrenci dili durak adı. */
  label: string;
  coordinates: Coordinates;
}

/**
 * 130 hattının kampüs içi durak noktaları (OSM Relation #16026119 platform koordinatları).
 * 8. durak olan Beytepe Metro (`10620`) zaten özel hedef piniyle çizildiği için buraya eklenmez.
 * İsim veya konum ince ayarı gerekirse yalnızca bu dizi güncellenir.
 */
export const LINE_130_STOPS: readonly RouteStop[] = [
  { order: 1, label: "Teknokent", coordinates: { lat: 39.861714, lng: 32.733472 } },
  { order: 2, label: "Hukuk", coordinates: { lat: 39.864058, lng: 32.733469 } },
  { order: 3, label: "Gün Hastanesi", coordinates: { lat: 39.867312, lng: 32.733371 } },
  { order: 4, label: "ATM / Main", coordinates: { lat: 39.871249, lng: 32.733239 } },
  { order: 5, label: "Emine Şerife", coordinates: { lat: 39.886208, lng: 32.735125 } },
  { order: 6, label: "Nizamiye", coordinates: { lat: 39.895539, lng: 32.734035 } },
];
