# ROADMAP — Beytepe Ring Takip (Hacettepe 130 - Durak 10620)

Bu dosya hem projenin teknik spesifikasyonunu hem de aşamalı görev takibini içerir. Çalışma kuralları için `AGENTS.md` dosyasına uyulur.

---

## 1. Proje Amacı

Hacettepe Beytepe Metro durağında (**Durak No: `10620`**) **130** numaralı kampüs ringini bekleyen öğrencilerin, durağa asılı bir QR kodu okutarak **sıfır sürtünme ile (üyelik yok, giriş yok, hat/durak seçimi yok)**:
- Sıradaki ringin kaç dakika sonra geleceğini,
- Araç tipini (**Körüklü** / **Solo**),
- Araç doluluk bilgisini,
- Güzergah trafik durumunu,
- Harita üzerindeki canlı konumunu ve yönünü

anında görebileceği **mobil öncelikli (mobile-first)** bir web uygulaması geliştirmek.

---

## 2. Teknoloji Yığını (Sıfır Maliyetli Stack)

- **Çalışma Ortamı:** Node.js 24 LTS (`package.json` → `engines: 24.x`, Vercel de aynı sürümü kullanır)
- **Framework:** Next.js 16 (App Router, Turbopack, Cache Components açık) + TypeScript (strict)
- **Stil:** Tailwind CSS v4
- **Harita:** MapLibre GL JS (`maplibre-gl`) ve ücretsiz **OpenFreeMap** vektör harita altlığı (API anahtarı gerektirmez; Uber/Martı tarzı saf beyaz zemin + koyu gri yollar)
- **Hedef Yayınlama Platformu:** Vercel (ücretsiz katman)

---

## 3. Veri Kaynağı ve Ham Veri Yapısı

Veri doğrudan EGO Cepte mobil uygulamasının kullandığı JSON uç noktasından çekilir.

- **Endpoint:** `https://egocptsrvand.ego.gov.tr/mblSrv14/service.asp?FNC=Otobus&VER=3.1.0&LAN=tr&HAT=130&DURAK=10620`
- **Zorunlu Header:** `User-Agent: EGO Cepte/8 CFNetwork/1568.300.101 Darwin/24.0.0`

### Gerçek Ham JSON Yanıt Örneği

```json
{
  "table": [
    {
      "arac_no": "-",
      "sure": "Sonraki Hareket Saati İlk Duraktan\n16:30 / 3 dk Sonra",
      "detay": "",
      "hat_no": "130"
    },
    {
      "arac_no": "22-117",
      "plaka_no": "06 CYR 369",
      "lat": "39.862041",
      "lng": "32.733456",
      "hiz": "8",
      "durak_no": "13139",
      "durak_sira_no": "1",
      "secili_durak_sira_no": "8",
      "aci": "359",
      "doluluk": { "densityLevel": "boş", "snapshotTime": "2026-12-20T13:24:42.671Z" },
      "detay": "Körüklü‚ Engelli",
      "trafik": { "label": "Normal", "trafficLevel": "yogun", "avgDelayMinutes": -3.6, "avgDelayText": "-3.6", "reason": null },
      "saniye": "482",
      "sure": "9 dk",
      "durum": "",
      "konum_tarihi": "20.12.2026 16:26:37"
    },
    {
      "arac_no": "12-124",
      "plaka_no": "06 DV 5755",
      "lat": "39.861618",
      "lng": "32.733349",
      "durak_sira_no": "14",
      "secili_durak_sira_no": "8",
      "aci": "178",
      "doluluk": { "message": "no data" },
      "detay": "Körüklü‚ Engelli",
      "trafik": { "label": "Normal", "trafficLevel": "cok_yogun", "avgDelayMinutes": 1.7, "avgDelayText": "1.7", "reason": null },
      "saniye": "999999",
      "sure": "Geçti",
      "durum": "gecti"
    }
  ],
  "message": "",
  "status": "TRUE"
}
```

### Veri Ayrıştırma (Parsing) Kuralları

1. **`nextScheduled` (Planlı Kalkış):**
   - `arac_no === "-"` olan satırdır.
   - Henüz yola çıkmamış, ilk duraktan kalkacak bir sonraki sefer bilgisini (`sure`) verir.
   - Ham metin (örn. `"Sonraki Hareket Saati İlk Duraktan\n16:30 / 3 dk Sonra"`) parser içinde ayrıştırılır: kalkış saati (`16:30`) ve kalkışa kalan dakika (`3`) ayrı alanlara çıkarılır. Ham metin arayüze sızmaz.
2. **`incoming` (Durağa Gelen Canlı Ringler):**
   - `arac_no !== "-"` **VE** henüz seçili durağa ulaşmamış (`durak_sira_no < secili_durak_sira_no`) **VE** `durum` değeri `gecti` / `gidiyor` / `geldi` olmayan **VE** `Number(saniye) < 999999` koşullarını sağlayan araçlardır.
   - `saniye` değerine göre **küçükten büyüğe** (durağa en yakın araç ilk sırada olacak şekilde) sıralanmalıdır.
3. **`passed` (Durağa Ulaşmış / Geçmiş Ringler):**
   - `durak_sira_no >= secili_durak_sira_no` (örn. `8/8` "Metroda" — EGO'nun `gecti` bilgisi 10–15 sn geç geldiği ve metro bekleme cebinde mola veren araçlar `durum: "geldi"` olarak uzun süre takılı kaldığı için doğrudan `passed` alınır; haritada 20 sn gri/soluk gösterilip kaybolur) **VEYA** `durum` değeri `gecti` / `gidiyor` / `geldi` **VEYA** `saniye === "999999"` olan araçlardır.

---

## 4. Bilinen Teknik Tuzaklar ve Zorunlu Çözümler

1. **CORS & Rate Limit (Backend Proxy + 10 Saniye Cache):**
   - Tarayıcı (istemci) **asla** doğrudan EGO sunucusuna istek atmamalıdır. Tüm trafik Next.js içindeki `/api/ring` route handler'ı üzerinden geçmelidir.
   - Durakta aynı anda onlarca öğrenci QR okuttuğunda EGO sunucusunu yormamak için 10 saniyelik önbellekleme uygulanmalıdır:
     - HTTP Header: `Cache-Control: public, s-maxage=10, stale-while-revalidate=5`
     - Geliştirme ortamı ve aynı sunucu instance'ı için: 10 saniyelik basit **in-memory cache**.

2. **EGO SSL Sertifika Zinciri Sorunu:**
   - EGO sunucusunun SSL zinciri standart Node `fetch` çağrılarında sertifika doğrulama hatası verebilmektedir (`curl -k` ile sorunsuz çalışır).
   - Bu nedenle istek Node.js'in yerleşik `https` modülüyle (`rejectUnauthorized: false` ve **5 saniye timeout** ile) yapılmalıdır. Bu ayar **yalnızca bu tek istek için** geçerli olmalı, global olarak (`NODE_TLS_REJECT_UNAUTHORIZED`) asla kapatılmamalıdır.
   - **Next.js 16 güncellemesi:** Projede Cache Components açık olduğu için `export const runtime = 'nodejs'` satırı **yazılmaz**; resmi dokümana göre bu export Cache Components ile desteklenmiyor ve build'i bozuyor. Cache Components zaten yalnızca Node.js runtime'ında çalıştığı için `https` modülüne erişim garanti altındadır.
   - Route handler'ın build sırasında önceden çalıştırılıp (prerender) EGO verisini "donmuş" hâlde saklamasını engellemek için handler'ın başında `await connection()` (`next/server`) çağrılmalıdır. Böylece rota her zaman istek anında çalışır.

3. **Doluluk Verisi (`doluluk`) ve Saha Doğrulaması:**
   - Eski araçlarda `{ "message": "no data" }`, yeni araçlarda ise `densityLevel` alanı döner. Geçerli bir `densityLevel` yoksa boş rozet gösterilmemeli, bileşen tamamen gizlenmelidir.
   - Doluluk verisinin gerçek hayattaki doğruluğu durakta saha gözlemiyle test edileceği için bu rozet **basit bir feature flag ile kolayca açılıp kapatılabilen izole bir bileşen** olmalıdır. Veri yapay olarak değiştirilmemeli, EGO'dan geldiği gibi gösterilmelidir.

4. **Trafik Verisi (`trafik`) Hatası:**
   - EGO backend'i `trafficLevel` alanı `"cok_yogun"` olsa bile `label` alanında `"Normal"` dönebilmektedir. **`trafik.label` alanı kesinlikle kullanılmamalıdır.**
   - Doğrudan `trafficLevel` (`normal`, `yogun`, `cok_yogun` veya `null`) değeri kendi Türkçe etiketlerimize dönüştürülmelidir.
   - `avgDelayMinutes` değeri yalnızca pozitif ve anlamlıysa (örneğin `> 0.5` ise yuvarlanarak `"+2 dk gecikme"`) gösterilmeli; negatif veya `null` ise gecikme metni gizlenmelidir.

5. **Tutarsız Metinler ve Hata Senaryoları (Defensive Parsing):**
   - `detay` alanında standart virgül (`,`) yerine özel alt virgül karakteri (`‚` - U+201A) gelebilmektedir (`"Körüklü‚ Engelli"`). Virgülle bölme yerine metnin `"Körüklü"` veya `"Solo"` içerip içermediği güvenli şekilde kontrol edilmelidir.
   - Gece saatlerinde sefer bittiğinde EGO art arda iki `arac_no: "-"` satırı gönderebilmektedir: `"Hattın Bugün İçin Başka Servisi Yok"` ve `"Bugün İçin Son Hareket Saati\n01:25"`. İkinci satırdaki geçmiş saat (`"Son Hareket"`) kesinlikle gelecekteki bir `nextScheduled` (`"Sonraki Hareket"`) olarak yorumlanmamalı; `isServiceEnded` olarak işaretlenip arayüzde sade şekilde *"Hattın bugün için başka servisi yok"* gösterilmelidir.
   - EGO sunucusu yanıt vermezse veya zaman aşımına uğrarsa beyaz ekran yerine şık bir hata / yeniden deneme (retry) kartı gösterilmelidir.

6. **Next.js + Leaflet SSR Çakışması:**
   - Leaflet doğrudan `window` nesnesine ihtiyaç duyduğu için sunucu tarafında (SSR) render edilemez. Harita bileşeni kesinlikle `next/dynamic` ile `{ ssr: false }` ayarlanarak yüklenmelidir.
   - `next/dynamic` + `ssr: false` çağrısı yalnızca bir **Client Component** (`"use client"`) içinden yapılabilir.

7. **Next.js 16 Prerender Kuralı (Zaman Okuma):**
   - Ana sayfa build sırasında statik kabuk olarak üretilir. Bu yüzden bileşenlerin render gövdesinde `Date.now()` / `new Date()` **çağrılmaz** (build hatası verir). "X sn önce" ve geri sayım hesapları `useEffect` veya interval içinde, state üzerinden yapılmalıdır.

8. **Geri Sayım Sıçraması (ETA Titremesi) ve CDN Önbellek Yaşı (`Age`):**
   - **Küçük yukarı sıçramaları sönümleme (< 30 sn):** İstemci 10 saniyelik yoklamalar arasında süreyi yerel olarak aşağı sayar. Yeni gelen EGO tahmini o an ekranda gösterilen süreden **30 saniyeden daha az** yüksekse (ör. EGO kendi sayacını henüz yenilemediği için) ekrandaki değer geri yükseltilmez; fark 30 saniyeyi aşarsa gerçek gecikme kabul edilip yeni değere geçilir.
   - **Olası Vercel CDN önbellek gecikmesi (izlenecek):** Geri sayım, verinin tarayıcıya ulaştığı ana (`receivedAtMs`) göre hesaplanır. Vercel CDN'den (`s-maxage=10`, `stale-while-revalidate=5`) önbellekte beklemiş bir yanıt geldiğinde geri sayım birkaç saniye iyimser kalabilir. Şu an ek karmaşıklık eklenmez; sahada anlamlı bir sapma görülürse `useRingData` içinde HTTP `Age` başlığı okunarak `receivedAtMs` değerinden düşülür (2–3 satırlık düzeltme).

---

## 5. Mimari

### Klasör Yapısı

Bu ağaç projenin **hedef** mimarisidir; dosyaların bir kısmı henüz yoktur.

- ✅ = Dosya oluşturuldu ve kullanımda.
- ⏳ Faz N = Dosya **henüz yok**; belirtilen fazda oluşturulacak.

> **Ajanlar için kurallar:**
> - Sadece aktif fazın dosyalarını oluştur. Gelecek fazların dosyalarını, boş klasörlerini veya yer tutucularını önceden açma.
> - Bir dosyayı oluşturduğunda bu ağaçtaki işaretini ⏳ → ✅ olarak güncelle.
> - Ağaçta olmayan yeni bir dosya gerekiyorsa önce kullanıcıya gerekçesini sor, onay gelirse ağaca ekle.

```
src/
├── app/
│   ├── layout.tsx            ✅ HTML iskeleti (lang="tr", metadata, viewport)
│   ├── page.tsx              ✅ Statik kabuk (Server Component)
│   ├── globals.css           ✅ Tailwind giriş noktası + tasarım token'ları (@theme)
│   └── api/ring/route.ts     ✅ İnce HTTP katmanı: cache + header
├── lib/
│   ├── config.ts             ✅ Tüm sabitler + feature flag'ler (tek doğruluk kaynağı)
│   ├── format.ts             ✅ Saf UI yardımcıları (Türkçe etiketler, renk tonları, süre metinleri)
│   ├── map/                  ✅ Saf harita/hareket mantığı (React/Leaflet bağımsız)
│   │   ├── routeData.ts      ✅ 130 doğrulanmış güzergah polyline'ı (Teknokent -> Beytepe Metro)
│   │   ├── buses.ts          ✅ Görünür araçlar, rol hiyerarşisi ve 20 sn passed ömrü
│   │   └── motion.ts         ✅ Saf geometri, en kısa açı dönüşü ve güzergah/düz-çizgi interpolasyonu
│   └── ego/                  ✅ EGO'ya özgü her şey (sadece sunucu)
│       ├── types.ts          ✅ Ham EGO tipleri (bu klasörün dışına çıkmaz)
│       ├── client.ts         ✅ `https` isteği (SSL + timeout + User-Agent + runtime doğrulama)
│       └── parser.ts         ✅ Saf fonksiyon: ham veri → temiz veri
├── types/
│   └── ring.ts               ✅ API ile UI arasındaki tip sözleşmesi
├── hooks/                    ✅ İstemci tarafı state
│   ├── useRingData.ts        ✅ Polling + hata/yükleniyor durumu
│   └── useNow.ts             ✅ Saniyelik saat (geri sayım + "X sn önce")
└── components/               ✅ Sadece görüntüleme yapan bileşenler
    ├── RingDashboard.tsx     ✅ Tek client girişi: hook + tam boy harita/sheet düzeni
    ├── BottomSheet.tsx       ✅ İki duraklı, akıcı GPU sürüklenebilir alt kart çekmecesi
    ├── StopHeader.tsx        ✅ Hat rozeti + durak adı + canlılık
    ├── LiveIndicator.tsx     ✅ "Canlı • X sn önce"
    ├── NextRingCard.tsx      ✅ Büyük geri sayım kartı
    ├── TrafficBadge.tsx      ✅ Trafik + gecikme çipi
    ├── OccupancyBadge.tsx    ✅ İzole doluluk rozeti (feature flag)
    ├── UpcomingList.tsx      ✅ Sonraki 2 ring + planlı kalkış
    └── map/                  ✅ Faz 4 — MapLibre GL JS (ssr: false)
        ├── RingMap.tsx       ✅ SSR koruma kapısı (next/dynamic, ssr: false)
        ├── vectorStyle.ts    ✅ OpenFreeMap -> Uber/Martı beyaz+gri vektör stil dönüştürücü
        ├── RingMapView.tsx   ✅ MapLibre sahnesi (130 çizgisi, 60 FPS RAF hareket, akıcı odakla)
        ├── stopIcon.ts       ✅ Beytepe Metro (10620) sabit DOM durak pini
        └── busIcon.ts        ✅ Yönü dönen özel SVG otobüs DOM fabrikası
```

### Veri Akışı

```
Tarayıcı ──10 sn polling──▶ Vercel CDN (s-maxage=10) ──▶ /api/ring ──▶ in-memory cache ──▶ EGO
   ▲                                                         │
   └──────────── temiz JSON (types/ring.ts) ◀── parser.ts ◀──┘
```

### Mimari Prensipler

1. **Kirli veri sınırı:** EGO'nun string sayıları, Türkçe anahtarları, `"999999"` gibi sihirli değerleri ve hatalı `label` alanı **sadece `lib/ego/` içinde** yaşar. Dışarıya yalnızca `types/ring.ts`'deki temiz, İngilizce ve doğru tiplenmiş veri çıkar.
2. **Sorumlulukların ayrılması:** `client.ts` (ağ) → `parser.ts` (dönüştürme, saf fonksiyon) → `route.ts` (HTTP + cache). Her dosyanın değişmek için tek bir sebebi vardır.
3. **Uçtan uca tip güvenliği:** `route.ts` ve `useRingData.ts` aynı `types/ring.ts` sözleşmesini import eder; API'nin şekli değişirse TypeScript arayüzdeki kırılmayı derleme anında yakalar.
4. **Statik kabuk + istemci verisi:** Sayfa build'de statik üretilip CDN'den anında gelir; canlı veri tarayıcıda çekilir. EGO yavaşlasa bile kullanıcı beyaz ekran görmez.
5. **Tek doğruluk kaynağı:** Hat, durak, süreler ve feature flag'ler yalnızca `lib/config.ts`'te tanımlanır.
6. **Tek state sahibi:** Veri state'i yalnızca `useRingData` hook'unda tutulur; bileşenler sadece prop alıp gösterir. Ekstra state/veri kütüphanesi (Redux, SWR, React Query) kullanılmaz.

---

## 6. Aşamalı Geliştirme Planı ve Görev Takibi

Proje aşamalı olarak aşağıdaki fazlar sırasıyla takip edilerek geliştirilecektir. Her faz tamamlandığında kod incelemesi (code review) yapılır ve onay sonrası bir sonraki faza geçilir.

### Faz 0 — Proje Dokümantasyonu ve Repo Hazırlığı
- [x] Çalışma kurallarını içeren sade `AGENTS.md` dosyasının oluşturulması
- [x] Proje detaylarını, veri yapısını, teknik kısıtları ve görev listesini içeren `ROADMAP.md` dosyasının oluşturulması
- [x] Dokümantasyonun incelenmesi ve ilk Git commit/push işleminin yapılması

### Faz 1 — Proje İskeleti
- [x] Next.js (App Router, TypeScript, Tailwind CSS) kurulumunun yapılması
- [x] Temiz ve anlaşılır klasör mimarisinin oluşturulması
- [x] Varsayılan şablon (boilerplate) kodların temizlenmesi ve uygulamanın ayağa kaldırılması

### Faz 2 — Backend & Veri Temizleme (`/api/ring`)
> Oluşturulacak dosyalar: `src/types/ring.ts`, `src/lib/ego/types.ts`, `src/lib/ego/client.ts`, `src/lib/ego/parser.ts`, `src/app/api/ring/route.ts`

- [x] Ham EGO yanıtı ve temizlenmiş API çıktısı için TypeScript arayüzlerinin (`interface`) tanımlanması
- [x] Yerleşik `https` modülü ile (`rejectUnauthorized: false`, 5 sn timeout, zorunlu `User-Agent`) EGO istemcisinin yazılması ve route'un `await connection()` ile istek anında çalışmasının garanti edilmesi
- [x] 10 saniyelik önbellekleme (in-memory cache + `Cache-Control: public, s-maxage=10, stale-while-revalidate=5`) mekanizmasının kurulması
- [x] Defansif ayrıştırma mantığının yazılması (`incoming`, `nextScheduled`, `passed`, `fetchedAt`, özel virgüllü `detay`, `trafficLevel` dönüşümü, `doluluk` kontrolü)
- [x] `localhost:3000/api/ring` üzerinden canlı veri testinin yapılması

### Faz 3 — Mobil Öncelikli Ana Arayüz (Haritasız)
> Oluşturulacak dosyalar: `src/hooks/useRingData.ts`, `src/hooks/useNow.ts`, `src/lib/format.ts`, `src/components/*` (pano, durak başlığı, geri sayım kartı, trafik ve doluluk rozetleri, ring listesi, canlılık göstergesi). Güncellenecek: `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/lib/ego/parser.ts`, `src/types/ring.ts` (`nextScheduled` yapılandırması)
>
> Tasarım: Martı tarzı (üst alan + alttan binen beyaz sheet, yuvarlak kartlar, büyük tipografi), vurgu rengi tatlı bir mavi tonu. Üst alan Faz 4'te haritaya dönüşecek şekilde kurulur.

- [x] En üstte sıradaki ring için büyük geri sayım kartının, araç boyutu (Büyük/Küçük), aracın bulunduğu kampüs durağı (`durak_sira_no` 1–8 → *Teknokent, Hukuk Fakültesi, Gün Hastanesi, ATM / Main Durak, Emine Şerife, Nizamiye, Metroya doğru yolda, Metroda*) ve trafik durumu bilgilerinin oluşturulması
- [x] Saha gözlemi için feature flag ile kolayca açılıp kapatılabilen izole doluluk rozeti bileşeninin eklenmesi
- [x] Alt bölümde bir sonraki ve ondan sonraki ringin (`incoming[1]`, `incoming[2]`) listelenmesi; henüz yola çıkmamış bir sıra varsa o satırın `nextScheduled` ile doldurulması (örn. *"İlk duraktan kalkmasına: 7 dk"*), yolda hiç araç yokken ise `nextScheduled` bilgisinin doğrudan ana kartta gösterilmesi
- [x] 10 saniyede bir otomatik yenileme (polling) ve *"Canlı • X sn önce"* göstergesinin eklenmesi

### Faz 4 — Canlı Harita Entegrasyonu
> Oluşturulacak dosyalar: `src/lib/map/*` (güzergah verisi, görünürlük ve saf hareket motoru), `src/components/map/*` (MapLibre GL JS vektör sahnesi, Uber/Martı stil dönüştürücüsü, 60 FPS imperatif hareket + `ssr: false` sarmalayıcı)

- [x] `maplibre-gl` kurulumunun yapılması, `next/dynamic` (`{ ssr: false }`) ile SSR çakışmasının önlenmesi
- [x] Ücretsiz OpenFreeMap vektör harita altlığının (API anahtarsız, Uber/Martı tarzı saf beyaz zemin + koyu gri yollar, gereksiz yazılar kapalı) entegre edilmesi
- [x] Beytepe Metro durağı (`10620`) sabit konum pininin haritaya yerleştirilmesi
- [x] Halihazırda yolda olan **tüm** ringlerin (yaklaşan `incoming` + durağı geçmiş `passed`) canlı konumlarının ve `aci` değerine göre yönü dönen özel otobüs ikonlarının eklenmesi (durağı geçmiş ringler 20 sn gri/soluk gösterilip kaybolur)
- [x] 10 saniyelik konum güncellemelerinde ikonun zıplamaması için akıcı hareket (interpolation) mantığının kurulması: ileri tahmin (extrapolation) yerine iki gerçek GPS noktası arasında yumuşak kaydırma; 130 ring güzergahı sabit olduğu için sabit güzergah çizgisi (polyline) üzerinden yol kıvrımlarını takip ederek ilerletme (güzergah dışı durumlarda otomatik düz-çizgi yedeği ile)

### Faz 5 — Hata/Boş Durum Cilası ve Vercel Hazırlığı
> Güncellenecek dosyalar: mevcut bileşenler, `src/app/favicon.ico` (özel ikon)

- [ ] Gece saatleri / aktif sefer bulunmayan durumlar için boş durum (empty state) ekranının tamamlanması
- [ ] EGO sunucu hatası, timeout ve bağlantı kopması senaryoları için hata / yeniden deneme kartının eklenmesi
- [ ] Mobil deneyim iyileştirmeleri ve son arayüz dokunuşlarının yapılması
- [ ] Production build (`next build`) testinin alınması ve Vercel yayınına hazır hale getirilmesi
