"use client";

// Saniyede bir güncellenen "şu an" değeri.
// Geri sayım ve "X sn önce" metinleri bu değerle hesaplanır.
// Veri çekme (10 sn) ile zaman akışı (1 sn) farklı ritimde çalıştığı için ayrı bir hook'tur.

import { useEffect, useState } from "react";

/**
 * `intervalMs` aralıklarla güncellenen zaman damgasını (ms) döner.
 * Başlangıç değeri kasıtlı olarak `null`: sunucuda ve ilk render'da saat okunmaz.
 * Böylece Next.js 16 prerender kuralı (render içinde `Date.now()` yasağı) çiğnenmez ve
 * sunucu HTML'i ile tarayıcının ilk render'ı birebir aynı olur (hydration hatası çıkmaz).
 */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());

    // İlk değeri bir saniye beklemeden hemen doldur, sonra düzenli aralıklarla güncelle.
    tick();
    const intervalId = setInterval(tick, intervalMs);

    // Bileşen ekrandan kalkınca zamanlayıcıyı temizle (bellek sızıntısını önler).
    return () => clearInterval(intervalId);
  }, [intervalMs]);

  return now;
}
