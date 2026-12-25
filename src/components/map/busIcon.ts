// Harita üzerindeki otobüs işaretçileri için saf HTML DOM elementi fabrikası.
// Harita kütüphanesine bağlı değildir: MapLibre `Marker({ element })` doğrudan bu DOM'u kullanır.
// Yön okuna `data-bus-arrow="true"` niteliği verilir; 60 FPS animasyon döngüsü DOM'u yeniden
// kurmadan sadece okun `transform: rotate(...)` değerini günceller.

import type { MapBus, MapBusRole } from "@/lib/map/buses";
import { normalizeAngle } from "@/lib/map/motion";

export interface BusRoleStyle {
  size: number;
  fill: string;
  arrowFill: string;
  halo: string | null;
  opacity: number;
  zIndex: number;
  etaBg: string;
  etaBorder: string;
  etaText: string;
}

export const BUS_ROLE_STYLES: Record<MapBusRole, BusRoleStyle> = {
  // 1. sıradaki ring: alttaki NextRingCard ile birebir eşleşen canlı marka mavisi.
  primary: {
    size: 28,
    fill: "#2563eb",
    arrowFill: "#1d4ed8",
    halo: "rgba(37, 99, 235, 0.24)",
    opacity: 1,
    zIndex: 30,
    etaBg: "rgba(255, 255, 255, 0.96)",
    etaBorder: "rgba(37, 99, 235, 0.35)",
    etaText: "#1d4ed8",
  },
  // Arkadaki diğer yaklaşan ringler: 1. ringin önüne geçmeyen sade koyu ton.
  secondary: {
    size: 24,
    fill: "#334155",
    arrowFill: "#334155",
    halo: null,
    opacity: 0.95,
    zIndex: 20,
    etaBg: "rgba(255, 255, 255, 0.94)",
    etaBorder: "rgba(15, 23, 42, 0.14)",
    etaText: "#334155",
  },
  // Durağı geçmiş ring: 20 sn boyunca gri/kararmış soluk gösterilir.
  passed: {
    size: 22,
    fill: "#94a3b8",
    arrowFill: "#94a3b8",
    halo: null,
    opacity: 0.55,
    zIndex: 10,
    etaBg: "transparent",
    etaBorder: "transparent",
    etaText: "transparent",
  },
};

/** HTML içine güvenli metin yerleştirmek için özel karakterleri kaçırır. */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Otobüs marker'ının iç HTML'ini üretir (GPS merkezi tam 0,0 noktasındadır). */
function renderBusInnerHtml(
  role: MapBusRole,
  heading: number | null,
  etaLabel: string | null,
): string {
  const style = BUS_ROLE_STYLES[role];
  const half = style.size / 2;
  const haloSize = style.size + 12;
  const haloHalf = haloSize / 2;
  const arrowBoxSize = style.size + 16;
  const arrowBoxHalf = arrowBoxSize / 2;

  const hasHeading = heading !== null && Number.isFinite(heading);
  const initialRotation = hasHeading ? normalizeAngle(heading) : 0;

  const haloHtml = style.halo
    ? `<span style="
        position:absolute;
        left:${-haloHalf}px;
        top:${-haloHalf}px;
        width:${haloSize}px;
        height:${haloSize}px;
        border-radius:9999px;
        background:${style.halo};
      "></span>`
    : "";

  const headingArrowHtml = `<div data-bus-arrow="true" style="
      position:absolute;
      left:${-arrowBoxHalf}px;
      top:${-arrowBoxHalf}px;
      width:${arrowBoxSize}px;
      height:${arrowBoxSize}px;
      transform:rotate(${initialRotation}deg);
      display:${hasHeading ? "block" : "none"};
      pointer-events:none;
    ">
      <svg width="${arrowBoxSize}" height="${arrowBoxSize}" viewBox="0 0 44 44" style="display:block;overflow:visible;">
        <path d="M22 0 L27 9 L17 9 Z" fill="${style.arrowFill}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" />
      </svg>
    </div>`;

  const etaPillHtml =
    etaLabel !== null
      ? `<span style="
          position:absolute;
          left:${half + 5}px;
          top:0;
          transform:translateY(-50%);
          padding:1px 5px;
          border-radius:9999px;
          background:${style.etaBg};
          border:1px solid ${style.etaBorder};
          color:${style.etaText};
          font-size:10px;
          font-weight:700;
          line-height:1.25;
          white-space:nowrap;
          box-shadow:0 1px 4px rgba(11,13,18,0.14);
          font-variant-numeric:tabular-nums;
          pointer-events:none;
        ">${escapeHtml(etaLabel)}</span>`
      : "";

  const iconSvgSize = Math.round(style.size * 0.56);

  return `
    <div style="position:relative;width:0;height:0;opacity:${style.opacity};">
      ${haloHtml}
      ${headingArrowHtml}
      <div style="
        position:absolute;
        left:${-half}px;
        top:${-half}px;
        width:${style.size}px;
        height:${style.size}px;
        border-radius:9999px;
        background:${style.fill};
        border:2.5px solid #ffffff;
        box-shadow:0 2px 8px rgba(11,13,18,0.28);
        display:flex;
        align-items:center;
        justify-content:center;
      ">
        <svg width="${iconSvgSize}" height="${iconSvgSize}" viewBox="0 0 20 20" fill="#ffffff" aria-hidden="true">
          <path d="M4 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-1 1.732V16a1 1 0 1 1-2 0v-1H7v1a1 1 0 1 1-2 0v-1.268A2 2 0 0 1 4 13V4Zm2 1v4h8V5H6Zm.5 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm7 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
        </svg>
      </div>
      ${etaPillHtml}
    </div>
  `;
}

/** Yeni bir otobüs marker DOM elementi oluşturur. */
export function createBusMarkerElement(
  role: MapBusRole,
  heading: number | null,
  etaLabel: string | null,
  title: string,
): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "0";
  el.style.height = "0";
  el.style.zIndex = String(BUS_ROLE_STYLES[role].zIndex);
  el.title = title;
  el.innerHTML = renderBusInnerHtml(role, heading, etaLabel);
  return el;
}

/** Rol veya ufak dakika etiketi değiştiğinde mevcut marker DOM'unu yerinde günceller. */
export function updateBusMarkerElement(
  el: HTMLElement,
  role: MapBusRole,
  heading: number | null,
  etaLabel: string | null,
  title: string,
): void {
  el.style.zIndex = String(BUS_ROLE_STYLES[role].zIndex);
  el.title = title;
  el.innerHTML = renderBusInnerHtml(role, heading, etaLabel);
}

/** 60 FPS animasyon döngüsünde DOM'u yeniden kurmadan sadece yön okunu döndürür. */
export function applyBusElementHeading(
  el: HTMLElement,
  heading: number | null,
): void {
  const arrowEl = el.querySelector<HTMLElement>('[data-bus-arrow="true"]');
  if (!arrowEl) {
    return;
  }

  if (heading === null || !Number.isFinite(heading)) {
    arrowEl.style.display = "none";
    return;
  }

  arrowEl.style.display = "block";
  arrowEl.style.transform = `rotate(${normalizeAngle(heading).toFixed(1)}deg)`;
}

/** Marker üzerine gelindiğinde veya ekran okuyucuda gösterilecek kısa özet. */
export function buildBusTitle(bus: MapBus): string {
  const parts = [`Araç ${bus.busId}`];
  if (bus.role === "passed") {
    parts.push("Durağı geçti");
  } else if (bus.etaLabel !== null) {
    parts.push(bus.etaLabel);
  }
  if (bus.vehicleLabel !== null) {
    parts.push(bus.vehicleLabel);
  }
  if (bus.locationLabel !== null) {
    parts.push(bus.locationLabel);
  }
  return parts.join(" • ");
}
