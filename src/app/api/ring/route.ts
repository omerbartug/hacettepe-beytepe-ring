// `/api/ring` uç noktası: Tarayıcı ile EGO sunucusu arasındaki ince HTTP ve önbellek katmanı.
// NOT: Next.js 16'da `cacheComponents: true` açık olduğu için `export const runtime = "nodejs"`
// yazılmaz (zaten varsayılan olarak Node.js runtime'ında çalışır ve bu export build hatası verir).

import { connection } from "next/server";
import { CACHE_TTL_SECONDS } from "@/lib/config";
import { fetchRawEgoData } from "@/lib/ego/client";
import { parseEgoResponse } from "@/lib/ego/parser";
import type { RingApiError, RingResponse } from "@/types/ring";

/** CDN (Vercel) önbellek başlığı: 10 sn taze servis et, sonraki 5 sn arka planda yenile. */
const CACHE_CONTROL_HEADER = `public, s-maxage=${CACHE_TTL_SECONDS}, stale-while-revalidate=5`;

/** Sunucu belleğinde tutulan tekil önbellek kaydının yapısı. */
interface MemoryCacheEntry {
  data: RingResponse;
  expiresAt: number;
}

/** Aynı sunucu instance'ı için geçerli olan basit bellek içi (in-memory) önbellek. */
let memoryCache: MemoryCacheEntry | null = null;

/**
 * Önbellekte süresi dolmamış veri varsa EGO'ya gitmeden onu döner;
 * yoksa EGO'dan taze veriyi çekip temizler, 10 saniyeliğine belleğe yazar ve döner.
 * Hata durumunda `fetchRawEgoData` hata fırlatacağı için bozuk yanıt asla önbelleğe yazılmaz.
 */
async function getRingDataWithCache(): Promise<RingResponse> {
  const now = Date.now();

  // 1. Önbellekte veri varsa ve süresi henüz dolmadıysa doğrudan bellekteki veriyi dön.
  if (memoryCache !== null && now < memoryCache.expiresAt) {
    return memoryCache.data;
  }

  // 2. Önbellek boşsa veya bayatladıysa EGO'dan ham veriyi çek ve temiz formata dönüştür.
  const rawData = await fetchRawEgoData();
  const cleanData = parseEgoResponse(rawData);

  // 3. Yalnızca başarılı ve temizlenmiş yanıtı `CACHE_TTL_SECONDS` (10 sn) boyunca sakla.
  memoryCache = {
    data: cleanData,
    expiresAt: now + CACHE_TTL_SECONDS * 1000,
  };

  return cleanData;
}

/**
 * `GET /api/ring` uç noktası.
 * İstemciden gelen istekleri 10 saniyelik bellek + CDN önbelleği üzerinden EGO'ya proxy'ler.
 */
export async function GET(): Promise<Response> {
  // Next.js 16 (Cache Components): Bu rotanın build sırasında statik üretilip
  // eski veriyi dondurmasını engeller. `connection()` dahili bir hata fırlatarak
  // prerender'ı iptal ettiği için kesinlikle `try/catch` bloğunun DIŞINDA çağrılır.
  await connection();

  try {
    const data = await getRingDataWithCache();

    return Response.json(data, {
      status: 200,
      headers: {
        "Cache-Control": CACHE_CONTROL_HEADER,
      },
    });
  } catch (error) {
    // Hatanın teknik detayı sunucu loguna yazılır; istemciye sade ve güvenli Türkçe mesaj dönülür.
    console.error("[/api/ring] EGO verisi alınamadı:", error);

    const body: RingApiError = {
      error: "EGO sunucusuna şu an ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    };

    return Response.json(body, {
      status: 502,
      headers: {
        // Hata yanıtı CDN veya tarayıcı tarafından kesinlikle önbelleklenmemeli.
        "Cache-Control": "no-store",
      },
    });
  }
}
