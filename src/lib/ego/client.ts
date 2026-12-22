// EGO Cepte sunucusuna HTTPS isteği atan sunucu tarafı istemci.
// Bu dosya `node:https` kullandığı için yalnızca sunucuda çalışır (tarayıcıda import edilmez).

import https from "node:https";
import { LINE_NUMBER, STOP_ID } from "@/lib/config";
import type { RawEgoResponse } from "./types";

/** EGO Cepte mobil servisinin temel adresi. */
const EGO_ENDPOINT = "https://egocptsrvand.ego.gov.tr/mblSrv14/service.asp";

/** EGO sunucusunun isteği kabul etmesi için zorunlu mobil uygulama başlığı. */
const EGO_USER_AGENT = "EGO Cepte/8 CFNetwork/1568.300.101 Darwin/24.0.0";

/** EGO sunucusundan yanıt beklemek için üst süre sınırı (5 saniye). */
const EGO_TIMEOUT_MS = 5_000;

/**
 * Verilen hat ve durak numarasına göre EGO Cepte sorgu URL'sini oluşturur.
 * Varsayılan değerleri `config.ts`'teki tek doğruluk kaynağından alır.
 */
export function buildEgoUrl(
  lineNumber: string = LINE_NUMBER,
  stopId: string = STOP_ID,
): URL {
  const url = new URL(EGO_ENDPOINT);

  // Query parametrelerini string birleştirme yerine URLSearchParams ile ekliyoruz
  // (özel karakterler otomatik güvenli şekilde encode edilir).
  url.searchParams.set("FNC", "Otobus");
  url.searchParams.set("VER", "3.1.0");
  url.searchParams.set("LAN", "tr");
  url.searchParams.set("HAT", lineNumber);
  url.searchParams.set("DURAK", stopId);

  return url;
}

/**
 * Bilinmeyen bir JSON değerinin beklediğimiz EGO yanıt yapısına uyup uymadığını
 * çalışma zamanında (runtime) doğrular.
 * `value is RawEgoResponse` dönüş tipi (type predicate), bu fonksiyon `true` döndüğünde
 * TypeScript'in `value` değişkenini `as` kullanmadan güvenli şekilde `RawEgoResponse` saymasını sağlar.
 */
function isRawEgoResponse(value: unknown): value is RawEgoResponse {
  // 1. En dış yapı `null` olmayan bir düz obje olmalı (dizi, string, sayı veya null olamaz).
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  // 2. `table` alanı hiç gelmemiş veya null olabilir (sefer dışı durumlar);
  // ama geldiyse kesinlikle bir dizi olmalı.
  if (record.table !== undefined && record.table !== null) {
    if (!Array.isArray(record.table)) {
      return false;
    }

    // 3. `table` içindeki her satır da `null` olmayan bir düz obje olmalı.
    const allRowsAreObjects = record.table.every(
      (row) => typeof row === "object" && row !== null && !Array.isArray(row),
    );
    if (!allRowsAreObjects) {
      return false;
    }
  }

  return true;
}

/**
 * EGO Cepte sunucusundan ham JSON yanıtını çeker.
 * EGO'nun eksik SSL sertifika zinciri nedeniyle standart `fetch` yerine
 * Node.js'in yerleşik `https` modülü kullanılır ve `rejectUnauthorized: false`
 * ayarı yalnızca bu tek istek için uygulanır.
 */
export function fetchRawEgoData(
  lineNumber: string = LINE_NUMBER,
  stopId: string = STOP_ID,
): Promise<RawEgoResponse> {
  const url = buildEgoUrl(lineNumber, stopId);

  // `node:https` callback/event tabanlı olduğu için dışarıda `async/await` ile
  // temiz kullanabilmek adına Promise ile sarmalıyoruz.
  return new Promise<RawEgoResponse>((resolve, reject) => {
    const request = https.get(
      url,
      {
        // Yalnızca bu tek isteğe özel SSL ayarı (global NODE_TLS_REJECT_UNAUTHORIZED asla kapatılmaz).
        rejectUnauthorized: false,
        timeout: EGO_TIMEOUT_MS,
        headers: {
          "User-Agent": EGO_USER_AGENT,
          Accept: "application/json",
        },
      },
      (response) => {
        const statusCode = response.statusCode ?? 0;

        // 2xx dışındaki HTTP durumlarında gövdeyi tüketip (bellek sızıntısını önlemek için) hata dönüyoruz.
        if (statusCode < 200 || statusCode >= 300) {
          response.resume();
          reject(new Error(`EGO sunucusu beklenmeyen HTTP kodu döndü: ${statusCode}`));
          return;
        }

        // Yanıt parçalarını string yerine Buffer olarak biriktiriyoruz;
        // böylece çok baytlı Türkçe karakterler (ğ, ş, ü, ‚) parça sınırında bölünse bile bozulmaz.
        const chunks: Buffer[] = [];

        response.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });

        response.on("end", () => {
          const rawBody = Buffer.concat(chunks).toString("utf8");

          try {
            const parsed: unknown = JSON.parse(rawBody);

            // Sadece geçerli JSON olması yetmez; beklediğimiz EGO yapısına uyduğunu da doğruluyoruz.
            if (!isRawEgoResponse(parsed)) {
              reject(new Error("EGO sunucusundan beklenmeyen formatta veri alındı."));
              return;
            }

            resolve(parsed);
          } catch {
            reject(new Error("EGO sunucusundan geçersiz JSON yanıtı alındı."));
          }
        });

        response.on("error", (error) => {
          reject(new Error(`EGO yanıtı okunurken hata oluştu: ${error.message}`));
        });
      },
    );

    // `timeout` seçeneği isteği otomatik iptal etmez, sadece "timeout" olayı fırlatır;
    // soketi kapatmak için `destroy` çağırıyoruz (bu da aşağıdaki "error" dinleyicisini tetikler).
    request.on("timeout", () => {
      request.destroy(new Error(`EGO sunucusu ${EGO_TIMEOUT_MS} ms içinde yanıt vermedi.`));
    });

    request.on("error", (error) => {
      reject(new Error(`EGO bağlantı hatası: ${error.message}`));
    });
  });
}
