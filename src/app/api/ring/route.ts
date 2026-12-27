// `/api/ring` uç noktası: Tarayıcı ile EGO sunucusu arasındaki ince HTTP ve önbellek katmanı.
// NOT: Next.js 16'da `cacheComponents: true` açık olduğu için `export const runtime = "nodejs"`
// yazılmaz (zaten varsayılan olarak Node.js runtime'ında çalışır ve bu export build hatası verir).

import { connection } from "next/server";
import { CACHE_TTL_SECONDS } from "@/lib/config";
import { fetchRawEgoData } from "@/lib/ego/client";
import { parseEgoResponse } from "@/lib/ego/parser";
import type { RingApiError, RingResponse } from "@/types/ring";

/** Sunucu belleğinde tutulan tekil önbellek kaydının yapısı. */
interface MemoryCacheEntry {
  data: RingResponse;
  createdAt: number;
  expiresAt: number;
}

/** Aynı sunucu instance'ı için geçerli olan basit bellek içi (in-memory) önbellek. */
let memoryCache: MemoryCacheEntry | null = null;

/**
 * Eşzamanlı istekleri (cache stampede) tek bir EGO isteğinde birleştiren ortak Promise.
 * Önbellek dolduğu saniye 30 öğrenci aynı anda gelse bile EGO'ya yalnızca 1 istek gider.
 */
let inFlightRequest: Promise<MemoryCacheEntry> | null = null;

/**
 * Önbellekte süresi dolmamış veri varsa EGO'ya gitmeden onu döner;
 * yoksa (tekilleştirilmiş) EGO isteğiyle taze veriyi çekip belleğe yazar ve döner.
 * Hata durumunda `fetchRawEgoData` hata fırlatacağı için bozuk yanıt asla önbelleğe yazılmaz.
 */
async function getRingCacheEntry(): Promise<MemoryCacheEntry> {
  const now = Date.now();

  if (memoryCache !== null && now < memoryCache.expiresAt) {
    return memoryCache;
  }

  if (inFlightRequest === null) {
    inFlightRequest = (async () => {
      const rawData = await fetchRawEgoData();
      const finishedAt = Date.now();
      const cleanData = parseEgoResponse(
        rawData,
        new Date(finishedAt).toISOString(),
      );

      const entry: MemoryCacheEntry = {
        data: cleanData,
        createdAt: finishedAt,
        expiresAt: finishedAt + CACHE_TTL_SECONDS * 1000,
      };
      memoryCache = entry;
      return entry;
    })().finally(() => {
      inFlightRequest = null;
    });
  }

  return inFlightRequest;
}

/**
 * `GET /api/ring` uç noktası.
 * Bellek önbelleğinin kalan ömrünü `s-maxage` ve `Age` başlıklarına yansıtarak
 * bellek + Vercel CDN çift önbellek bayatlamasını önler.
 */
export async function GET(): Promise<Response> {
  // Next.js 16 (Cache Components): Bu rotanın build sırasında statik üretilip
  // eski veriyi dondurmasını engeller. `connection()` dahili bir hata fırlatarak
  // prerender'ı iptal ettiği için kesinlikle `try/catch` bloğunun DIŞINDA çağrılır.
  await connection();

  try {
    const entry = await getRingCacheEntry();
    const now = Date.now();
    const ageSeconds = Math.max(0, Math.floor((now - entry.createdAt) / 1000));
    const remainingSeconds = Math.max(
      1,
      Math.ceil((entry.expiresAt - now) / 1000),
    );

    return Response.json(entry.data, {
      status: 200,
      headers: {
        "Cache-Control": `public, max-age=0, s-maxage=${remainingSeconds}, stale-while-revalidate=4`,
        Age: String(ageSeconds),
      },
    });
  } catch (error) {
    console.error("[/api/ring] EGO verisi alınamadı:", error);

    const body: RingApiError = {
      error: "EGO sunucusuna şu an ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    };

    return Response.json(body, {
      status: 502,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  }
}
