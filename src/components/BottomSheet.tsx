"use client";

// İki duraklı, akıcı ve hafif alt kart çekmecesi (Martı / Uber tarzı bottom-sheet).
// Haritayı yeniden boyutlandırmadan yalnızca kendi `transform: translate3d(...)` değerini
// değiştirerek 60/120 FPS GPU akıcılığı sağlar; telefon (touch) ve bilgisayarda (mouse)
// aynı Pointer Events mantığıyla çalışır.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** Çekmece aşağı indirildiğinde altta görünür kalacak yükseklik (px): tutamaç + sıradaki ring özeti. */
const COLLAPSED_PEEK_PX = 148;

/** Tek tık (tap) ile sürükleme arasındaki hareket eşiği (px). */
const TAP_THRESHOLD_PX = 6;

/** Hızlı kaydırmada (flick) durağı değiştirmek için gereken hız eşiği (px/ms). */
const FLICK_VELOCITY_PX_PER_MS = 0.35;

/** Yavaş sürüklemede diğer durağa geçmek için gereken oran (%28). */
const SNAP_PROGRESS_RATIO = 0.28;

export interface BottomSheetProps {
  /** Görünür sheet yüksekliğini (`--sheet-visible-h`) paylaşacağı kapsayıcı (harita butonları senkron kayar). */
  hostRef: React.RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

export function BottomSheet({ hostRef, children }: BottomSheetProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const isCollapsedRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startOffset: number;
    sheetHeight: number;
    maxOffset: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    moved: boolean;
  } | null>(null);

  /**
   * Haritanın sol altındaki "Hatta dön" butonu ve sağ altındaki attribution'ı
   * sheet'in üst kenarıyla milimetrik senkronize tutan CSS değişkenini günceller.
   */
  const syncHostCssVar = useCallback(
    (sheetHeight: number, offsetPx: number, dragging: boolean) => {
      const host = hostRef.current;
      if (!host) {
        return;
      }
      const visibleHeight = Math.max(COLLAPSED_PEEK_PX, sheetHeight - offsetPx);
      host.style.setProperty("--sheet-visible-h", `${Math.round(visibleHeight)}px`);
      host.dataset.sheetDragging = dragging ? "true" : "false";
    },
    [hostRef],
  );

  // Sheet boyutu değiştiğinde (ilk yerleşim, ekran döndürme, pencere yeniden boyutlandırma) senkronla.
  useEffect(() => {
    const sheetEl = sheetRef.current;
    if (!sheetEl) {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (dragStateRef.current !== null) {
        return;
      }

      const sheetHeight = sheetEl.offsetHeight;
      const maxOffset = Math.max(120, sheetHeight - COLLAPSED_PEEK_PX);
      const nextOffset = isCollapsedRef.current ? maxOffset : 0;

      setDragOffsetPx(nextOffset);
      syncHostCssVar(sheetHeight, nextOffset, false);
    });

    observer.observe(sheetEl);
    return () => observer.disconnect();
  }, [syncHostCssVar]);

  const applySnap = useCallback(
    (nextCollapsed: boolean) => {
      const sheetHeight = sheetRef.current?.offsetHeight ?? 420;
      const maxOffset = Math.max(120, sheetHeight - COLLAPSED_PEEK_PX);
      const nextOffset = nextCollapsed ? maxOffset : 0;

      isCollapsedRef.current = nextCollapsed;
      setIsDragging(false);
      setIsCollapsed(nextCollapsed);
      setDragOffsetPx(nextOffset);
      syncHostCssVar(sheetHeight, nextOffset, false);
    },
    [syncHostCssVar],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }

    const sheetHeight = sheetRef.current?.offsetHeight ?? 420;
    const maxOffset = Math.max(120, sheetHeight - COLLAPSED_PEEK_PX);
    const startOffset = isCollapsedRef.current ? maxOffset : 0;
    const now = performance.now();

    dragStateRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startOffset,
      sheetHeight,
      maxOffset,
      lastY: event.clientY,
      lastTime: now,
      velocityY: 0,
      moved: false,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    syncHostCssVar(sheetHeight, startOffset, true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }

    const deltaY = event.clientY - state.startY;
    if (Math.abs(deltaY) > TAP_THRESHOLD_PX) {
      state.moved = true;
    }

    const now = performance.now();
    const dt = now - state.lastTime;
    if (dt > 0) {
      state.velocityY = (event.clientY - state.lastY) / dt;
    }
    state.lastY = event.clientY;
    state.lastTime = now;

    const clamped = Math.max(
      0,
      Math.min(state.maxOffset, state.startOffset + deltaY),
    );
    setDragOffsetPx(clamped);
    syncHostCssVar(state.sheetHeight, clamped, true);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }

    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    let nextCollapsed = isCollapsedRef.current;

    if (!state.moved) {
      // Sürükleme değil tek dokunuş: iki durak arasında akıcı geçiş yap.
      nextCollapsed = !isCollapsedRef.current;
    } else if (state.velocityY > FLICK_VELOCITY_PX_PER_MS) {
      nextCollapsed = true;
    } else if (state.velocityY < -FLICK_VELOCITY_PX_PER_MS) {
      nextCollapsed = false;
    } else {
      const currentOffset = Math.max(
        0,
        Math.min(
          state.maxOffset,
          state.startOffset + (event.clientY - state.startY),
        ),
      );
      const ratio = currentOffset / state.maxOffset;
      nextCollapsed = isCollapsedRef.current
        ? ratio > 1 - SNAP_PROGRESS_RATIO
        : ratio > SNAP_PROGRESS_RATIO;
    }

    applySnap(nextCollapsed);
  };

  return (
    <section
      ref={sheetRef}
      aria-label="Ring varış bilgileri"
      style={{
        transform: `translate3d(0, ${dragOffsetPx}px, 0)`,
      }}
      className={`absolute inset-x-0 bottom-0 z-20 flex h-[56dvh] min-h-88 max-h-[68dvh] flex-col rounded-t-sheet bg-white shadow-sheet will-change-transform ${
        isDragging
          ? "transition-none"
          : "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      }`}
    >
      {/* Sürüklenebilir üst tutamaç şeridi (tek tıkla veya aşağı/yukarı çekerek çalışır) */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!isCollapsed}
        aria-label={
          isCollapsed
            ? "Ring kartlarını yukarı aç"
            : "Haritayı genişletmek için aşağı indir"
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            applySnap(!isCollapsedRef.current);
          }
        }}
        className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-3 pb-4 select-none active:cursor-grabbing"
      >
        <div
          aria-hidden="true"
          className="h-1.5 w-11 rounded-full bg-zinc-300/90 transition-colors hover:bg-zinc-400"
        />
      </div>

      {/* Kaydırılabilir kart içeriği: sheet aşağıdayken taşma engellenir, açıkken rahatça kayar */}
      <div
        className={`flex-1 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${
          isCollapsed ? "overflow-hidden" : "overflow-y-auto overscroll-contain"
        }`}
      >
        {children}
      </div>
    </section>
  );
}
