# Faz 5 — Kapsamlı Denetim, Problem Analizi ve Çözüm Rehberi

Bu doküman, Faz 5 (Hata/Boş Durum Cilası, Mobil Deneyim ve Vercel Yayını) öncesinde 4 farklı bakış açısıyla (Edge-Case, Mobil UX, Vercel/Performans ve Şüpheci Mimari) yapılan denetimin ortak çıktısıdır.

**Bu dosya iki amaçla yazıldı:**
1. **Geliştirici (sen) için:** Her problemin *neden* oluştuğunu, çözülmezse gerçek hayatta *hangi sıkıntıya* yol açacağını ve çözümün *arkasındaki mantığı* sade bir Türkçe ile anlatmak.
2. **Uygulayacak Agent için:** Sen hangi maddeye onay verirsen, agent'ın o maddeyi kırmadan ve over-engineering yapmadan doğrudan uygulayabileceği kısa, net teknik reçeteyi sunmak.

> **Öncelik Rehberi:**
> - **P0 (Kritik / Zorunlu):** Canlıya çıkmadan veya durağa QR yapıştırmadan önce kesinlikle çözülmeli.
> - **P1 (Yüksek Değerli Cila):** Az kodla mobil deneyim, güneş ışığı okunabilirliği ve 4G hızında büyük fark yaratır.
> - **OPT (Karar Bekleyen):** Üç opsiyonel fikir — inceleyip "evet / hayır" diyeceksin.

---

## Bölüm 1 — P0: Sunucu, EGO ve Vercel Üretim Riskleri

### [ ] P0-1: Vercel Function Bölgesinin Varsayılan ABD (`iad1`) Olması
- **İlgili dosya:** `vercel.json` (henüz yok)
- **Sorun nedir ve neden oluyor?**
  Vercel ücretsiz (Hobby) katmanda bölge belirtmezsen sunucu fonksiyonları varsayılan olarak **ABD Doğu (`iad1`)** veri merkezinde çalışır. Yani Ankara'daki öğrenci telefonundan istek attığında veri önce ABD'ye gider, ABD'den Ankara'daki `ego.gov.tr`'ye döner, tekrar ABD'ye gidip öğrencinin telefonuna ulaşır.
- **Çözülmezse ne olur?**
  1. Her EGO sorgusuna boş yere **+180–250 ms** okyanus aşırı gecikme eklenir.
  2. Türkiye'deki `.gov.tr` sunucuları zaman zaman ABD bulut IP'lerini güvenlik duvarında engelleyebiliyor veya yavaşlatabiliyor. Lokal bilgisayarında kusursuz çalışan uygulama Vercel'de %100 `502` hatası verebilir.
- **Agent için çözüm:**
  Proje köküne `vercel.json` ekle ve tek bölge olarak `"regions": ["fra1"]` (Frankfurt) yaz. `route.ts` içine `export const preferredRegion` **yazma** (Next.js 16.5'te deprecated). Deploy sonrası `curl -i https://<vercel-url>/api/ring` ile `fra1` → EGO erişimini doğrula.
- **Çözümün mantığı:**
  Vercel Hobby yalnızca 1 bölgeye izin verir; Türkiye'ye en yakın Avrupa bölgesi `fra1` (Frankfurt)'tur. Gecikme minimuma iner ve Avrupa IP'lerinde engellenme olasılığı çok daha düşüktür.

---

### [ ] P0-2: Vercel Build Cache'inde `maplibre-gl-worker.mjs` Kaybolma Riski
- **İlgili dosya:** `package.json` (`scripts`)
- **Sorun nedir ve neden oluyor?**
  MapLibre v6'nın Web Worker dosyasını `public/maplibre-gl-worker.mjs` konumuna kopyalayan komut şu an yalnızca `postinstall` içinde. Vercel sonraki deploy'larda `package-lock.json` değişmediyse `node_modules`'u önbellekten geri yükler ve `postinstall`'ı çalıştırmayabilir.
- **Çözülmezse ne olur?**
  İleride `public/maplibre-gl-worker.mjs` git'ten çıkarılırsa veya `maplibre-gl` sürümü güncellenirse, üretimde worker dosyası **404** verir veya eski sürümde kalıp haritayı tamamen patlatır.
- **Agent için çözüm:**
  `package.json` içine ortak bir `"copy:worker"` script'i ekleyip hem `"postinstall"` (yerel `next dev` için) hem `"prebuild"` (her `next build` / Vercel deploy'unda garanti çalışması için) içine bağla.
- **Çözümün mantığı:**
  `prebuild` her derlemede garanti çalışır; böylece `maplibre-gl` ana paketi ile `public/maplibre-gl-worker.mjs` sürümleri asla birbirinden kopmaz.

---

### [ ] P0-3: `/api/ring` Cache Stampede (Aynı Anda 30 Paralel EGO İsteği)
- **İlgili dosya:** `src/app/api/ring/route.ts` (satır 21–47)
- **Sorun nedir ve neden oluyor?**
  10 saniyelik `memoryCache` süresi dolduğu saniyede durakta 25 öğrenci aynı anda `/api/ring`'e istek atarsa, ilk istek henüz EGO'dan dönmediği için diğer 24 istek de cache'i "boş" görür ve hepsi aynı anda `fetchRawEgoData()` çağırır.
- **Çözülmezse ne olur?**
  Pik saatte (ders çıkışı 17:30'da) EGO sunucusuna saniyede onlarca paralel istek gider; EGO IP'mizi geçici olarak yavaşlatabilir veya engelleyebilir. Ayrıca `expiresAt` şu an fetch başlamadan önceki `now` ile hesaplandığı için EGO 4 sn yavaş yanıt verirse önbellek 10 sn değil 6 sn yaşar.
- **Agent için çözüm:**
  Modül seviyesinde `let inFlightRequest: Promise<RingResponse> | null = null` tanımla (single-flight / coalescing). Devam eden istek varsa gelen tüm istekler aynı Promise'i beklesin; `.finally()` içinde `inFlightRequest = null` yapılsın. `expiresAt`'i ise yanıt *geldikten sonraki* `Date.now()` ile hesapla.
- **Çözümün mantığı:**
  Vercel Fluid Compute'ta tek Node.js süreci aynı anda onlarca isteği paralel işler. Hepsini tek bir ortak Promise üzerinde toplamak 5 satır kodla EGO trafiğini ~25x azaltır.

---

### [ ] P0-4: Çift Önbellek Bayatlaması (24 Saniyeye Varan Gizli Gecikme)
- **İlgili dosya:** `src/app/api/ring/route.ts` (satır 12, 32–44, 65)
- **Sorun nedir ve neden oluyor?**
  İki katmanlı önbelleğimiz var: sunucu içi `memoryCache` (10 sn) ve Vercel CDN (`s-maxage=10, stale-while-revalidate=5`). Şu an `memoryCache` içindeki veri 9 saniye beklemiş olsa bile `route.ts` yanıtı hâlâ tam `s-maxage=10` başlığıyla gönderiyor.
- **Çözülmezse ne olur?**
  Vercel CDN bu 9 saniyelik veriyi "yepyeni (0 sn)" sanıp üzerine 10 sn + 5 sn (`stale-while-revalidate`) daha bekletir. Öğrenciye aslında **24 saniye önceki** veri gelir, ama ekran *"Canlı • az önce"* yazar — ring kapıya gelmişken ekranda hâlâ 1 dk görünür.
- **Agent için çözüm:**
  `memoryCache` yapısında `createdAt` (veya `expiresAt`) tut; cache hit olduğunda kalan saniyeyi hesapla (`remainingSec = Math.max(1, Math.ceil((expiresAt - now) / 1000))`) ve `Cache-Control` başlığını dinamik bas: `public, max-age=0, s-maxage=${remainingSec}, stale-while-revalidate=5`.
- **Çözümün mantığı:**
  CDN'e verinin gerçek kalan ömrünü bildirerek toplam sunucu+CDN yaşını her zaman ~10–15 sn bandında tutarız. `max-age=0` eklemek de tarayıcı davranışını netleştirir.

---

### [ ] P0-5: Anlık EGO Kesintisinde Eldeki Sağlam Veriyi Atıp `502` Dönmek (Stale-if-Error Eksikliği)
- **İlgili dosya:** `src/app/api/ring/route.ts` (satır 68–83)
- **Sorun nedir ve neden oluyor?**
  EGO sunucusu zaman zaman tek bir istekte 2 saniyelik anlık takılma veya timeout verebiliyor. Şu an cache 11. saniyede dolup yeni EGO isteği hata verdiğinde, sunucunun belleğinde 11 saniye öncesinin sapasağlam verisi duruyor olmasına rağmen doğrudan `502 Bad Gateway` dönüyoruz.
- **Çözülmezse ne olur?**
  Tam o 2 saniyede QR okutan yeni öğrenci elimizde 11 saniyelik gerçek veri varken boş hata ekranıyla karşılaşır.
- **Agent için çözüm:**
  `catch` bloğunda, eğer `memoryCache` mevcutsa ve yaşı 60 saniyeden azsa `502` dönmek yerine son geçerli `memoryCache.data`'yı `Cache-Control: no-store` ve gerçek yaşını bildiren `Age: ${ageSec}` başlığıyla `200` dön. (60 sn'den eskiyse veya hiç cache yoksa yine `502` dön.)
- **Çözümün mantığı:**
  Kısa EGO öksürüklerini kullanıcıya hiç hissettirmeden emer; `Cache-Control: no-store` sayesinde bayat veri CDN'e kilitlenmez ve `Age` başlığı sayesinde istemci gerçek yaşı bilir.

---

### [ ] P0-6: EGO `status: "FALSE"` Hatasının "Şu An Ring Yok" Diye Önbelleklenmesi
- **İlgili dosya:** `src/lib/ego/client.ts` (satır 44–69, 118–130), `src/lib/ego/parser.ts` (satır 289–384)
- **Sorun nedir ve neden oluyor?**
  `isRawEgoResponse` şu an içinde `table` olmayan herhangi bir düz JSON nesnesini (`{}` veya `{ "status": "FALSE", "message": "Sistem bakımda" }`) geçerli sayıyor. Ne `client.ts` ne `parser.ts` `raw.status` alanına bakıyor.
- **Çözülmezse ne olur?**
  EGO sunucusu hata döndüğünde (`status: "FALSE"`) bizim uygulama bunu *"Hata oldu, tekrar dene"* demek yerine **200 OK** yapıp 10 saniye önbellekliyor ve öğrenciye yanlışlıkla **"Şu an yaklaşan veya planlı ring yok"** yazıyor! Öğrenci sefer yok sanıp duraktan yürüyüp gidebilir.
- **Agent için çözüm:**
  `isRawEgoResponse` içinde `typeof record.status === "string" || Array.isArray(record.table)` zorunlu kıl. `raw.status` değeri (büyük/küçük harf duyarsız) `"true"` değilse — ve `raw.message` içinde gün sonu servis bitti metni yoksa — `fetchRawEgoData` içinde hata fırlat (böylece önbelleğe yazılmaz, `502` veya stale fallback devreye girer).
- **Çözümün mantığı:**
  "Sefer yok" (gerçek bilgi) ile "EGO servisi hata verdi" (arıza) birbirinden kesin olarak ayrılmalıdır; arıza asla başarılı boş veri gibi maskelenmemelidir.

---

### [ ] P0-7: `node:https` Idle Timeout Tuzağı, Kopan Yanıt ve Boyut Koruması
- **İlgili dosya:** `src/lib/ego/client.ts` (satır 86–148)
- **Sorun nedir ve neden oluyor?**
  `https.get(..., { timeout: 5000 })` toplam istek süresini değil, yalnızca soketin *hareketsiz kalma (idle)* süresini ölçer. Ayrıca veri akarken bağlantı yarıda koparsa (`close` ama `!response.complete`) veya beklenmedik dev bir HTML hata sayfası gelirse boyut sınırı yok.
- **Çözülmezse ne olur?**
  EGO yavaş damlayan bir yanıt gönderirse 5 saniyelik sınır çalışmaz, Vercel fonksiyonu gereksiz yere uzar ve öğrenci bekler; yarıda kopan bağlantı Promise'i askıda bırakabilir.
- **Agent için çözüm:**
  `AbortSignal.timeout(EGO_TIMEOUT_MS)` (veya harici `setTimeout`) ile sert toplam 5 sn sınırı koy; `settled` bayrağı + `response.on("close")` (`if (!response.complete)`) ile Promise'in her durumda sonlanmasını garantile; gövde biriktirirken ~512 KB üst sınırı koy.
- **Çözümün mantığı:**
  Dış bir devlet sunucusuna atılan her istekte sert toplam süre ve boyut tavanı olmalıdır; Vercel fonksiyonunun kilitlenmesini engeller.

---

### [ ] P0-8: Sınır Dışı GPS Koordinatı (MapLibre Crash) ve Çift `busId` Koruması
- **İlgili dosya:** `src/lib/ego/parser.ts` (satır 246–250, 300–372)
- **Sorun nedir ve neden oluyor?**
  `parser.ts` şu an sadece `(lat !== 0 || lng !== 0)` kontrolü yapıyor. Bozuk bir GPS paketi `lat: 398.62` (nokta kaymış!) gönderirse geçiyor. Ayrıca EGO aynı `busId`'yi tabloda iki kez gönderirse ikisi de diziye giriyor.
- **Çözülmezse ne olur?**
  MapLibre `Marker.setLngLat()` geçersiz enlemde (`> 90`) doğrudan exception fırlatıp tüm harita otobüs eşitleme döngüsünü kırar. Çift `busId` ise React'te duplicate key uyarısına ve haritada üst üste binen bozuk işaretçiye yol açar.
- **Agent için çözüm:**
  `parser.ts`'te `lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180` kontrolü ekle (sınır dışıysa `coordinates = null` yap). Döngüde bir `seenBusIds` `Set`'i ile aynı `busId`'nin ikinci kez eklenmesini engelle.
- **Çözümün mantığı:**
  "Kirli veri sınırı (`lib/ego/`)" prensibi gereği bozuk GPS ve tekrarlı kayıt daha arayüze ulaşmadan kapıda temizlenmelidir.

---

## Bölüm 2 — P0: İstemci Ağ, Harita ve Arayüz Gerçek Bug'ları

### [ ] P0-9: Metro Çıkışı "Zombi 4G" — İstemci `fetch` Timeout ve `online`/`offline` Eksikliği
- **İlgili dosya:** `src/hooks/useRingData.ts` (satır 141–205), `src/components/RingDashboard.tsx`
- **Sorun nedir ve neden oluyor?**
  Öğrenci Beytepe Metro merdivenlerinden yukarı çıkarken telefon yeraltı zayıf sinyalinden dışarıdaki 4G'ye geçer. Bu anda bağlantı "var" görünür ama paketler düşer (half-open TCP). `useRingData.ts` içindeki `fetch`'in timeout'u yok ve `window` `online`/`offline` olayları dinlenmiyor.
- **Çözülmezse ne olur?**
  1. İlk `fetch` 60–90 saniye boyunca asılı kalabilir; öğrenci ekranda sonsuz gri yükleme iskeleti görür.
  2. Telefon tamamen çevrimdışıyken bile EGO sunucusu bozukmuş gibi genel hata yazar; metrodan çıkıp internet geldiğinde ise anında yenilemek yerine 10 saniyeye kadar bekler.
- **Agent için çözüm:**
  `poll()` içinde 8 saniyelik bir timeout zamanlayıcısı ekle (timeout kaynaklı abort'u unmount/visibility abort'undan ayıran `timedOut` bayrağı ile; timeout olursa hata mesajı yaz ve `scheduleNext()` çağır). `useEffect` içinde `navigator.onLine` + `window` `"online"`/`"offline"` dinleyicisi ekle: `offline` olunca polling'i duraklatıp `isOffline: true` dön (*"İnternet bağlantısı yok"*); `online` olunca beklemeden anında `poll()` çalıştır. Ayrıca `response.json()` sonrası 3 satırlık runtime şekil kontrolü (`Array.isArray(raw?.incoming) && Array.isArray(raw?.passed)`) ekle.
- **Çözümün mantığı:**
  Metro istasyonu çıkışı bu uygulamanın en sık kullanılacağı andır. 8 sn sert sınır + anlık `online` tetiklemesi sayesinde öğrenci yürüyen merdivenden çıktığı saniyede canlı veriyi görür.

---

### [ ] P0-10: "Tekrar Dene / Yenile" Butonuna Çift Basınca Kendi İsteğini İptal Etmesi
- **İlgili dosya:** `src/hooks/useRingData.ts` (satır 141–145), `src/components/RingDashboard.tsx` (satır 81, 101)
- **Sorun nedir ve neden oluyor?**
  `poll()` her çağrıldığında en başta `cancelPending()` çağırıp devam eden isteği iptal ediyor (`abort`). Ekranda da "şu an yenileniyor" (`isRefreshing`) göstergesi yok.
- **Çözülmezse ne olur?**
  Bağlantı 2–3 saniye yavaşladığında tepki görmeyen öğrenci `"Yenile"` butonuna üst üste 3 kez basar; her basış bir önceki neredeyse bitmiş isteği çöpe atıp süreyi uzatır.
- **Agent için çözüm:**
  `useRingData`'ya `isRefreshing: boolean` state'i ekle. Manuel `refresh()` çağrıldığında halihazırda bir istek sürüyorsa yenisini başlatmadan çık. Butonları `disabled={isRefreshing}` yapıp `"Deneniyor..."` / dönen mini ikon göster.
- **Çözümün mantığı:**
  Kullanıcıya anında görsel geri bildirim vermek ve devam eden ağ isteğini korumak, zayıf şebekede yanıt süresini ciddi ölçüde iyileştirir.

---

### [ ] P0-11: OpenFreeMap Yüklenemezse Haritanın Sonsuza Dek Bembeyaz Kalması
- **İlgili dosya:** `src/components/map/RingMapView.tsx` (satır 189–245), `src/components/map/vectorStyle.ts` (satır 187–199)
- **Sorun nedir ve neden oluyor?**
  `fetchMinimalVectorStyle` içinde timeout yok; OpenFreeMap sunucusu geçici olarak erişilemez olursa veya metro çıkışında ilk istek düşerse `.catch()` yalnızca `console.error` basıyor. `isMapReady` sonsuza dek `false` kalıyor.
- **Çözülmezse ne olur?**
  Ekranın üst yarısı tamamen boş beyaz bir kutu olarak donar; 130 çizgisi, durak pini ve canlı otobüsler dahil hiçbir şey çizilmez ve internet geri gelse bile harita asla kendiliğinden geri gelmez.
- **Agent için çözüm:**
  `fetchMinimalVectorStyle` için ~7 sn timeout koy. Başarısız olursa: (a) Harita üzerinde sakin, küçük bir *"Harita yüklenemedi • Tekrar dene"* katmanı göster (veya en azından yerel 130 güzergah + otobüsleri gösteren minimal fallback stiliyle ayağa kaldır), (b) `"Tekrar dene"` butonu ve `window` `"online"` olayında otomatik yeniden yükleme ekle.
- **Çözümün mantığı:**
  Harita altlığı 3. parti bir dış servistir; o aksadığında uygulama yarı-bozuk beyaz ekranda kilitlenmemeli, kendini toparlayabilmelidir.

---

### [ ] P0-12: WebGL Yokluğu ve Mobil Ekran Kilitlenince `webglcontextlost` Donması
- **İlgili dosya:** `src/components/map/RingMapView.tsx` (satır 200–245)
- **Sorun nedir ve neden oluyor?**
  MapLibre çizim için GPU (WebGL) kullanır. iOS Safari ve Android Chrome'da telefon kilitlenip birkaç dakika sonra açıldığında işletim sistemi GPU belleğini geri alabilir (`webglcontextlost`). Eski veya kısıtlı tarayıcılarda ise `new MapLibreMap(...)` hata fırlatabilir. Şu an bunların hiçbiri dinlenmiyor.
- **Çözülmezse ne olur?**
  Öğrenci telefonu cebinden çıkarıp ekranı açtığında harita simsiyah/boş kalabilir (alt kartlar akmaya devam eder ama harita ölür).
- **Agent için çözüm:**
  `new MapLibreMap(...)` çağrısını `try/catch` ile sar; `map.getCanvas()` üzerinde `webglcontextlost` (`event.preventDefault()`) ve `webglcontextrestored` olaylarını dinle; `map.on("error", ...)` ekle. WebGL kurulamazsa üst alanda sakin bir metin (*"Harita bu tarayıcıda açılamadı; canlı süreler aşağıda güncel"*) göster.
- **Çözümün mantığı:**
  `event.preventDefault()` çağrısı tarayıcıya *"GPU geri geldiğinde WebGL bağlamını geri yükle"* sinyali verir; harita çoğu durumda kullanıcı hiçbir şey yapmadan kendi kendine canlanır.

---

### [ ] P0-13: İlk QR Açılışında Teknokent'e Geri Dönen Eski Hayalet Gri Otobüsler
- **İlgili dosya:** `src/lib/map/buses.ts` (satır 67–87, 130–150), `src/hooks/useRingData.ts` (satır 160)
- **Sorun nedir ve neden oluyor?**
  `passed` araçları ilk görüldükleri andan itibaren 20 sn gri gösteriyoruz. Ancak EGO, `passed` listesinde 5 dakika önce durağı geçmiş ve şu an Teknokent'e geri dönen `durak_sira_no: 12..14` araçlarını da gönderiyor. Sayfayı ilk kez açtığımızda `syncPassedFirstSeenMap` bu eski dönüş araçlarının hepsine `firstSeenAt = nowMs` atıyor.
- **Çözülmezse ne olur?**
  QR okutan her yeni öğrenci ilk 20 saniye boyunca haritada ters yöne (aşağıya) giden 2–4 tane eski gri otobüs görür, sonra bunlar bir anda yok olur. Kafa karıştırır ve haritayı kirletir.
- **Agent için çözüm:**
  `syncPassedFirstSeenMap` içinde ilk kez görülen bir `passed` aracı yalnızca **şu iki durumdan biri sağlanıyorsa** 20 sn görünürlüğe al: (1) Bir önceki turda `incoming` listesinde olan (yani gözümüzün önünde `incoming → passed` olan) bir araçsa, VEYA (2) `currentStopOrder === 8` (hâlâ tam Metro durağında / az önce varmış) ise. `durak_sira_no > 8` olan (çoktan uzaklaşıp kampüse dönen) eski araçlar ilk açılışta `firstSeenAt = 0` (gizli) olarak işlensin.
- **Çözümün mantığı:**
  Senin istediğin *"tam durağı geçince 20 sn gri kalıp kaybolsun"* deneyimini %100 korur, ama 5 dakika önce geçmiş alakasız dönüş otobüslerinin ilk açılışta haritada belirip kaybolmasını engeller.

---

### [ ] P0-14: `BottomSheet` Kısa Ekran Ezilmesi ve Mobil Dokunma Kenar Durumları
- **İlgili dosya:** `src/components/BottomSheet.tsx` (satır 57, 77, 91, 109, 157–242), `src/components/map/RingMapView.tsx` (satır 45–71)
- **Sorun nedir ve neden oluyor?**
  1. CSS'te `min-height`, `max-height`'ı ezer. `h-[56dvh] min-h-88 max-h-[68dvh]` sınıfındaki `min-h-88` (`352px`), küçük telefonlarda (iPhone SE / alt çubuklu Safari) veya yatay modda (`~375px`) `max-h-[68dvh]` sınırını ezip sheet'i neredeyse tüm ekrana yayıyor.
  2. `onPointerCancel={finishDrag}`: Telefon bildirimi geldiğinde veya OS dokunmayı kestiğinde `!state.moved` olduğu için sheet istemsizce açılıp kapanıyor.
  3. İçerik aşağı kaydırılıp sheet daraltıldığında `scrollTop` sıfırlanmıyor; altta kalan 148px alanda `NextRingCard` yerine kaydırılmış alt boşluk kalıyor.
  4. Kullanıcı parmağını bırakmadan 500ms sabit tutsa bile eski `velocityY` silinmediği için yanlış yöne fırlıyor; ikinci parmak tutamaca değince sürükleme state'i bozuluyor.
  5. `getCameraPadding` çok kısa ekranda `top + bottom > containerHeight` üretebilir.
- **Çözülmezse ne olur?**
  Küçük/yatay ekranlı telefonlarda harita daracık bir şeride sıkışır veya MapLibre `fitBounds` bozulur; daraltılmış sheet bazen boş beyaz görünür.
- **Agent için çözüm:**
  - `min-h-88` → `min-h-[min(22rem,60dvh)]`; `maxOffset = Math.max(0, sheetHeight - COLLAPSED_PEEK_PX)` (sıfır bölme korumalı).
  - `onPointerCancel` için ayrı `handlePointerCancel` yaz (sadece eski `isCollapsedRef.current` durağına geri snap etsin, toggle etmesin); `finishDrag`'de `event.clientY` yerine `state.lastY` kullan ve `performance.now() - state.lastTime > 100` ise hızı `0` say.
  - `handlePointerDown` başına `if (!event.isPrimary || dragStateRef.current !== null) return;` ekle.
  - Daraltırken (`nextCollapsed === true`) içerik `scrollContainerRef.current.scrollTop = 0` yap.
  - `getCameraPadding`'de `top + bottom <= Math.max(0, containerHeight - 80)` güvenlik tavanı koy.
- **Çözümün mantığı:**
  Her telefonda (iPhone SE'den Pro Max'e, dikeyden yataya) dokunma fiziğinin öngörülebilir ve kırılmaz olması gerekir.

---

### [ ] P0-15: Bayat (`isStale`) Durumda Geçmiş Planlı Saatin Mavi Görünmesi ve `0 dk` Metni
- **İlgili dosya:** `src/components/NextRingCard.tsx` (satır 75–164), `src/components/UpcomingList.tsx` (satır 152–226)
- **Sorun nedir ve neden oluyor?**
  Veri 30 sn'den fazla bayatladığında (`isStale === true`) `remainingMinutes` `null` yapılıyor; ama hemen altındaki `else if (nextScheduled.departureTime !== null)` bloğu çalışıp örneğin 40 dk önce geçmiş `"16:30"` saatini parlak mavi dev puntoyla göstermeye devam ediyor. Ayrıca `remainingMinutes === 0` iken *"İlk duraktan kalkmasına"* başlığı altında *"Kalkmak üzere"* yazıyor (Türkçe kopukluğu).
- **Çözülmezse ne olur?**
  İnterneti kopmuş telefonun ekranında 40 dakika önce geçmiş sefer saati hâlâ geçerliymiş gibi parlar.
- **Agent için çözüm:**
  `isStale === true` olduğunda planlı sefer kartı/satırı da aktif ring kartı gibi soluk gri tona geçip *"Süre güncel değil"* / `"—"` göstersin. `remainingMinutes === 0` iken başlık *"Teknokent'ten kalkış"* (veya *"İlk duraktan kalkış"*) olsun.
- **Çözümün mantığı:**
  Bayatlık politikası tüm kartlarda tutarlı olmalıdır: veri güvenilmezse geçmiş zaman asla "güncel" gibi parlatılmaz.

---

### [ ] P0-16: İlk Yükleme ve Hata Anında `StopHeader`'ın Sonsuz Gri Skeleton Göstermesi
- **İlgili dosya:** `src/components/RingDashboard.tsx` (satır 60–67), `src/components/StopHeader.tsx`
- **Sorun nedir ve neden oluyor?**
  `RingDashboard`, `RingMap`'e zaten `STOP_NAME` ve `STOP_ID` sabitlerini fallback olarak verirken, `StopHeader`'a `data?.lineNumber ?? null` ve `data?.stopName ?? null` geçiyor. İlk API isteği başarısız olursa `data === null` kaldığı için sağ üst rozette kırmızı *"Bağlantı yok"* yanında hat/durak adı yerine sonsuza dek yanıp sönen gri kutular kalıyor.
- **Çözülmezse ne olur?**
  İlk yüklemede gereksiz skeleton flaşı, ilk hata anında ise neye baktığı belirsiz bozuk bir üst rozet görünür; üstelik SSR statik HTML'inde gerçek `<h1>Beytepe Metro</h1>` oluşmaz.
- **Agent için çözüm:**
  `RingDashboard.tsx` içinde `StopHeader`'a doğrudan `data?.lineNumber ?? LINE_NUMBER`, `data?.stopName ?? STOP_NAME`, `data?.stopId ?? STOP_ID` geçir (ve `StopHeader`'daki artık kullanılmayan null skeleton dallarını temizle).
- **Çözümün mantığı:**
  Hat ve durak bilgisi zaten `config.ts`'te bilinen statik gerçekliktir; 0. milisaniyede görünmesi kullanıcıya anında doğru QR'ı okuttuğu güvenini verir.

---

### [ ] P0-17: Harita Animasyonu & Yön Oku İnce Bug'ları (`headingChanged`, Çift RAF, `motion.ts`)
- **İlgili dosya:** `src/components/map/RingMapView.tsx` (satır 157–174, 347–376, 415–432), `src/lib/map/motion.ts` (satır 284–301, 350–352)
- **Sorun nedir ve neden oluyor?**
  1. `RingMapView.tsx`'te `else if (headingChanged)` bloğu, araç hareket hâlindeyken yalnızca açı değiştiğinde aktif segmentin hedef açısını güncellemiyor ve `needsAnimation = true` dalını atlıyor → araç eski yöne takılı kalabiliyor.
  2. `tickOnResume` ve `step` birebir aynı 16 satırlık RAF döngüsünün iki kopyası.
  3. `motion.ts`'te `routeDelta >= -5` koşulu, araç durağa yan yanaşırken (`routeDelta = -3m`) `toDistanceMeters = fromDistanceMeters` üretip aracı 10 sn polylinede donduruyor; ayrıca `t = 1` anında teğet açısından EGO açısına yumuşatmasız zıplıyor.
- **Çözülmezse ne olur?**
  Otobüs virajda veya durakta bazen eski yöne bakıp donabilir ya da son karede yön oku aniden seker.
- **Agent için çözüm:**
  - `RingMapView.tsx`'te iki RAF döngüsünü tek bir `startAnimationLoop` yardımcı fonksiyonuna indir. `headingChanged` olduğunda hareket sürüyorsa aktif segmentin hedef açısını güncelle ve `if (!currentPose.isComplete) needsAnimation = true` kontrolünü `else if` zincirinden çıkar.
  - `motion.ts`'te `"route"` modu için `routeDelta > BUS_ANIMATION.minMoveMeters` şartı koy (geri/sıfır sapmada `"linear"` yedeğine düşsün) ve son %20'de (`t >= 0.8`) yol teğetinden `toHeading`'e yumuşak `interpolateAngle` geçişi yap.
- **Çözümün mantığı:**
  Küçük geometri ve döngü temizliği hem 60 FPS akıcılığı kusursuzlaştırır hem bakım maliyetini düşürür.

---

### [ ] P0-18: Uyku Sonrası `smoothEtaSeconds` Sapması, CDN `Age` Düşülmemesi ve `useNow` Pil Tüketimi
- **İlgili dosya:** `src/hooks/useRingData.ts` (satır 60–107, 157–168), `src/hooks/useNow.ts` (satır 15–30)
- **Sorun nedir ve neden oluyor?**
  1. Telefon 2 dakika kilitli kalıp uyandığında yeni gelen veri hâlâ dakikalar öncesinin `lastSnapshot` değeriyle kıyaslanıp 30 sn sönümlemeye takılabiliyor.
  2. Vercel CDN'den (veya stale-if-error'dan) 8 saniye önbellekte beklemiş bir yanıt geldiğinde HTTP `Age` başlığı düşülmediği için geri sayım 8 sn iyimser başlıyor.
  3. `useNow` sekme arka plandayken `visibilitychange` dinlemediği için interval dönmeye devam ediyor ve ekran açılınca 1 sn'ye kadar gecikmeli güncelleniyor.
- **Çözülmezse ne olur?**
  Telefon kilidini açan öğrencide geri sayım anlık hatalı kalır; CDN önbelleği yüzünden geri sayım gerçek otobüsten 5–10 sn geride/iyimser kalabilir; arka planda gereksiz pil harcanır.
- **Agent için çözüm:**
  - `smoothIncomingResponse` başında `nowMs - prevSnapshot.receivedAtMs > STALE_AFTER_SECONDS * 1000` ise sönümlemeyi atla.
  - `useRingData.ts`'te `response.headers.get("age")` değerini (sonlu, `>= 0` ve makul sınırda, örn. `<= 120` sn) okuyup `effectiveReceivedAtMs = nowMs - ageMs` hesapla; `rawJson.fetchedAt === lastSnapshot?.data.fetchedAt` ise zaman damgasını ileri sarma.
  - `useNow.ts`'e `visibilitychange` ekle: `hidden` iken `clearInterval`, `visible` olunca hemen `tick()` + `setInterval`.
- **Çözümün mantığı:**
  `ROADMAP.md` Madde 4.8'de zaten öngörülen 3 satırlık `Age` düzeltmesini şimdi eklemek, sahadaki canlı geri sayım doğruluğunu maksimuma çıkarır.

---

## Bölüm 3 — P1: Kullanıcı Deneyimi, Güneş Işığı ve 4G Hız İyileştirmeleri

### [ ] P1-1: 2 Saniyelik Bakış (`Büyük`/`Küçük` Hero Satırında) ve Ankara Güneş Işığı Kontrastı
- **İlgili dosya:** `src/components/NextRingCard.tsx`, `src/components/UpcomingList.tsx`, `src/components/LiveIndicator.tsx`
- **Sorun nedir ve neden oluyor?**
  `NextRingCard` şu an 5 dikey blok hâlinde yığılıyor; öğrencinin 2. en önemli sorusu olan **`Büyük` / `Küçük`** (körüklü mü solo mu?) 4. satıra itilmiş ve çekmece daraltıldığında görünmüyor. Ayrıca mavi kart zemini üstünde `text-brand-500` (`dk`/`sn`) kontrastı yalnızca ~3.1:1 ve bazı etiketler `10px` — açık havada Ankara güneşinde silikleşiyor.
- **Çözülmezse ne olur?**
  Öğrenci tek bakışta *"Bu ring büyük mü?"* sorusunu görmek için gözünü 4 satır aşağı kaydırmak zorunda kalır; 2. ve 3. ringler küçük ekranlarda aşağı itilir; güneş altında yazılar zor okunur.
- **Agent için çözüm:**
  - `Büyük` / `Küçük` rozetini `NextRingCard`'da dev geri sayımın hemen sağ tarafına (hero satırına) taşı (ve ölü `hasMetaChips` kontrolünü temizle). `UpcomingList`'te `Büyük` / `Küçük` yazısını `font-semibold text-ink` ile belirginleştir.
  - `NextRingCard` kart zeminini biraz daha aydınlık tut (`from-brand-50/90 via-white to-white`), ana rakamı `text-brand-700`, birimleri `text-brand-600` yap; `Gelmek üzere` durumuna yüksek kontrastlı aciliyet tonu (`text-emerald-700` veya güçlü vurgu) ver.
  - `text-[10px]` etiketleri `text-[11px]`, sabit `h-5` satırlarını `min-h-5` yap (sistem font büyütme / Dynamic Type güvenliği).
- **Çözümün mantığı:**
  Durakta tek el ve güneş altında okunabilirlik (WCAG AA kontrastı) + *"4 dk • Büyük"* bilgisini aynı satırda toplamak kartı ~40 px kısaltır ve 2 saniyelik bakış hedefini tam tutturur.

---

### [ ] P1-2: Planlı Kalkışta "Teknokent'ten Kalkmasına" Netliği ve Canlı Varıştan Ayrım
- **İlgili dosya:** `src/components/NextRingCard.tsx` (satır 75–164), `src/components/UpcomingList.tsx` (satır 155–220)
- **Sorun nedir ve neden oluyor?**
  Yolda aktif araç yokken `nextScheduled` kartı da canlı varış kartıyla aynı parlak mavi `text-5xl text-brand-600` stiliyle *"İlk duraktan kalkmasına: 3 dk"* yazıyor.
- **Çözülmezse ne olur?**
  Aceleyle 1 saniye bakan öğrenci *"3 dk sonra Beytepe Metro'da"* sanıp koşabilir; oysa ring 3 dk sonra **Teknokent'ten** kalkacak (metroya ulaşması ~10–12 dk).
- **Agent için çözüm:**
  Hem `NextRingCard` hem `UpcomingList` içinde `"İlk duraktan kalkmasına"` metnini öğrencinin kafasında anında canlanan **`"Teknokent'ten kalkmasına"`** yap. Planlı kalkış sayısını canlı mavi yerine sakin koyu mürekkep (`text-ink`) tonunda göstererek *"mavi = yolda canlı geliyor, kesikli çerçeve + koyu sayı = henüz kalkmadı"* ayrımını netleştir.
- **Çözümün mantığı:**
  Görsel kodlama farkı (renk + kesikli çerçeve + gerçek kalkış noktası adı) yanlış anlamayı sıfıra indirir.

---

### [ ] P1-3: Gece / Sefer Bitti (`isServiceEnded`) ve Boş Durum Ekranlarının Cilası
- **İlgili dosya:** `src/components/NextRingCard.tsx` (satır 65–73, 166–178), `src/components/LiveIndicator.tsx`
- **Sorun nedir ve neden oluyor?**
  Gece sefer bittiğinde kart sadece tek satırlık kuru bir metin gösteriyor; ne sefer yokken ne de gece saatinde öğrenciye *"uygulama çalışıyor, şu an kontrol edebilirsin"* hissi veren bir aksiyon/ikon var.
- **Çözülmezse ne olur?**
  Gece QR okutan öğrenci ekranın yarım yüklendiğini veya donduğunu sanabilir.
- **Agent için çözüm:**
  - `isServiceEnded` kartına sakin nötr ay ikonu + **"Hattın bugün için başka servisi yok"** başlığı + kısa yardımcı satır (*"İlk sefer başladığında canlı takip otomatik açılır."*) + düşük vurgulu `"Şimdi kontrol et"` (`refresh`) butonu ekle.
  - Gece `isServiceEnded === true` iken `LiveIndicator`'da `animate-ping` titreşimini durdurup sakin sabit yeşil nokta göster (verinin taze doğrulandığı belli olsun ama alarma geçmesin).
  - `bus === null && nextScheduled === null && !isServiceEnded` kartına da sade ikon + `"Şimdi kontrol et"` butonu ekle.
- **Çözümün mantığı:**
  Boş durumlar da uygulamanın doğal durumlarıdır; sakin ton + tek tık doğrulama güven verir.

---

### [ ] P1-4: Kademeli Arka Plan Hata Uyarısı ve `StopHeader`'dan Manuel Yenileme
- **İlgili dosya:** `src/hooks/useRingData.ts`, `src/components/RingDashboard.tsx`, `src/components/StopHeader.tsx`
- **Sorun nedir ve neden oluyor?**
  1. EGO tek bir turda anlık 502 verirse (ekrandaki veri henüz sadece 11 saniye eskiyken!) `RingDashboard` anında üstte ~70 px sarı uyarı banner'ı açıp tüm kartları aşağı zıplatıyor.
  2. Hata yokken kullanıcının kendi isteğiyle "bir tazeleyeyim" diyebileceği hiçbir dokunma noktası yok.
- **Çözülmezse ne olur?**
  Anlık küçük ağ dalgalanmalarında arayüz sürekli yukarı-aşağı zıplar; öğrenci 10 sn beklemek istemediğinde sayfayı komple yenilemek zorunda kalır (harita baştan yüklenir).
- **Agent için çözüm:**
  - `useRingData`'da `consecutiveErrors` sayacı tut. Veri varken (`data !== null`): ilk tekil hatada (`consecutiveErrors === 1 && !isStale && !isOffline`) banner AÇMA, sadece `StopHeader` rozetinde kehribar *"Yeniden deneniyor..."* göster. `isOffline || consecutiveErrors >= 2 || isStale` olunca kompakt uyarı şeridi + `"Yenile"` göster.
  - `StopHeader` rozetini tıklanabilir `<button>` yap (sağ ucuna zarif mini yenileme ikonu ekle; `isRefreshing` iken `animate-spin`).
- **Çözümün mantığı:**
  Sayfayı komple yenilemeden (haritayı öldürmeden) tek dokunuşla taze veri almayı sağlar, anlık ağ öksürüklerinde arayüz zıplamasını bitirir.

---

### [ ] P1-5: Mobil Tarayıcı Dokunma & iOS/Android Safari Cilaları
- **İlgili dosya:** `src/app/globals.css`, `src/app/layout.tsx`, `src/components/BottomSheet.tsx`, `src/components/map/RingMapView.tsx`, `src/components/LiveIndicator.tsx`
- **Sorun nedir ve neden oluyor?**
  1. Android Chrome'da haritayı veya çekmeceyi aşağı çekerken tarayıcının yerleşik **Pull-to-Refresh** özelliği tetiklenip sayfayı komple yenileyebiliyor.
  2. iOS Safari `"10620"` veya `"22-117"` gibi rakamları telefon numarası sanıp mavi tıklanabilir linke çevirebiliyor.
  3. Tutamaç (`34px`) ve `"Hatta odaklan"` butonu (`36px`) Apple/Google `44px` tek-el minimum dokunma hedefinin altında.
  4. Çekmece daraltılmışken (`isCollapsed`) altta kalan kart alanına dokunmak çekmeceyi geri açmıyor; sadece küçük tutamaca basmak gerekiyor.
- **Çözülmezse ne olur?**
  Soğuk havada tek elle kullanan öğrenci yanlışlıkla tüm sayfayı yeniler, küçük butonları ıskalar veya daraltılmış kartı açmakta zorlanır.
- **Agent için çözüm:**
  - `globals.css`: `html, body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }`.
  - `layout.tsx`: `formatDetection: { telephone: false, address: false, email: false }`, `viewport.themeColor: "#ffffff"`.
  - `BottomSheet.tsx`: Tutamacı `min-h-11` (`44px`) yap, `COLLAPSED_PEEK_PX`'i iPhone home-indicator'ı gözeterek `~164` yap, `isCollapsed === true` iken kart içeriğine tek dokunuşta geri açılsın.
  - `RingMapView.tsx`: `"Hatta odaklan"` butonunu `h-11 w-11` (`44px`) yap.
  - Tüm `animate-ping` kullanımlarını `motion-safe:animate-ping` yap.
- **Çözümün mantığı:**
  Her biri 1–3 satırlık dokunuşlar ama mobil web uygulamasının "ucuz web sitesi" değil "yerel uygulama (native app)" gibi hissettirmesini sağlar.

---

### [ ] P1-6: 4G Mobil İlk Açılış Hız Kazanımları (Bedava Performans)
- **İlgili dosya:** `src/components/RingDashboard.tsx`, `src/components/map/vectorStyle.ts`, `src/components/map/RingMapView.tsx`, `next.config.ts`
- **Sorun nedir ve neden oluyor?**
  1. OpenFreeMap (`https://tiles.openfreemap.org`) için HTML'de `preconnect` yok → 4G'de harita JS'i indikten sonra ek ~250 ms DNS+TLS bekleniyor.
  2. `vectorStyle.ts` tüm harita POI ikonlarını kapattığı hâlde `rawStyle.sprite` alanını silmiyor → MapLibre her soğuk açılışta **hiç kullanmadığı** yüzlerce KB'lık `ofm.json` + `ofm@2x.png` indiriyor! Ayrıca `minZoom: 11.5` olduğu hâlde `maxzoom: 6` olan `ne2_shaded` kaynağı da duruyor.
  3. `/maplibre-gl-worker.mjs` (145 KB gzip) için uzun süreli cache başlığı yok → öğrenci ertesi gün QR okutunca tekrar ağ doğrulaması yapıyor.
- **Çözülmezse ne olur?**
  Zayıf 4G'de harita 0.5–1 saniye daha geç belirir ve öğrenci kotasından boşa veri harcanır.
- **Agent için çözüm:**
  - `RingDashboard.tsx` içinde `react-dom`'dan `preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" })` ve `prefetchDNS("https://tiles.openfreemap.org")` çağır.
  - `vectorStyle.ts`'te `sprite` alanını ve kullanılmayan `ne2_shaded` kaynağını + `visibility: "none"` yapılan katmanları çıktı stilinden tamamen çıkar.
  - `RingMapView.tsx`'te `setWorkerUrl(\`/maplibre-gl-worker.mjs?v=${getVersion()}\`)` kullan ve `next.config.ts` → `headers()` içinde yalnızca `?v=` sorgusu varken `Cache-Control: public, max-age=31536000, immutable` ver.
- **Çözümün mantığı:**
  `?v=${getVersion()}` sayesinde paket güncellendiğinde cache otomatik kırılır (sıfır çökme riski), aynı sürümde ise 145 KB worker diskten 0 ms'de yüklenir. Kullanılmayan sprite'ı silmek saf israfı keser.

---

### [ ] P1-7: Güvenlik Başlıkları, Bot Koruması (`robots.ts`) ve Teknik Borç Temizliği
- **İlgili dosya:** `next.config.ts`, `src/app/robots.ts` (yeni), `src/components/LiveIndicator.tsx`, `src/components/map/RingMap.tsx`, `src/lib/map/*`, `src/lib/config.ts`, `ROADMAP.md`
- **Sorun nedir ve neden oluyor?**
  1. Arama motoru ve tarayıcı botları `/api/ring`'i tarayıp Vercel invocation ve EGO kotamızı boşuna tüketebilir (`robots.ts` yok).
  2. `next.config.ts`'te tek sayfalık uygulamada gereksiz `partialPrefetching: true` açık ve temel güvenlik başlıkları eksik.
  3. `LiveIndicator.tsx`'te `compact = false` dalları hiç kullanılmayan ölü kod; birkaç dosyada hâlâ eski "Leaflet / zoomSnap / Faz 4" yorumları kalmış; `busIcon.ts` mavisi (`#2563eb`) ile `globals.css` marka mavisi (`#3b82f6` / `#2b6fe0`) arasında hafif ton farkı var.
- **Çözülmezse ne olur?**
  Bot trafiği ücretsiz Vercel limitini tüketebilir; bayat yorumlar ileride bakımı zorlaştırır.
- **Agent için çözüm:**
  - `src/app/robots.ts` ekle (`allow: "/"`, `disallow: "/api/"`).
  - `next.config.ts`: `poweredByHeader: false`, gereksiz `partialPrefetching: true` kaldır, hafif güvenlik başlıkları (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`) ekle. *(Katı CSP ekleme — MapLibre WebGL/Worker ile kırılgan.)*
  - `LiveIndicator.tsx` ölü dalları temizle, eski Leaflet/Faz 4 yorumlarını güncelle, `busIcon.ts` renklerini `globals.css` paletiyle eşitle.
- **Çözümün mantığı:**
  Üretim hijyeni ve temiz kod tabanı uzun vadeli bakımı kolaylaştırır.

---

### [ ] P1-8: Özel `130` Uygulama İkonu ve WhatsApp Paylaşım Önizlemesi
- **İlgili dosya:** `src/app/favicon.ico` (silinecek), `src/app/icon.tsx` (yeni), `src/app/apple-icon.tsx` (yeni), `src/app/opengraph-image.tsx` (yeni), `src/app/layout.tsx`
- **Sorun nedir ve neden oluyor?**
  `src/app/favicon.ico` hâlâ varsayılan Next.js üçgen logosu. Öğrenciler linki WhatsApp gruplarında paylaştığında boş/düz metin link olarak gidiyor.
- **Çözülmezse ne olur?**
  Tarayıcı sekmesinde ve WhatsApp paylaşımlarında bitmemiş/şablon proje izlenimi verir.
- **Agent için çözüm:**
  - Varsayılan `src/app/favicon.ico`'yu kaldır.
  - Next.js 16 App Router kurallarına uygun (`cacheComponents: true` uyumlu, runtime export'suz, build'de statik prerender edilen):
    - `src/app/icon.tsx` (`generateImageMetadata` ile `48×48`, `192×192`, `512×512` PNG — Next.js 16'da `id` parametresi `Promise<string>` olarak `await` edilir!)
    - `src/app/apple-icon.tsx` (`180×180` tam dolu arka planlı PNG — iOS şeffaf köşeyi siyah yapar!)
    - `src/app/opengraph-image.tsx` (`1200×630` PNG, `"130 Ring • Beytepe Metro"` temiz marka kartı)
  - `layout.tsx`'e `metadataBase` (`VERCEL_PROJECT_PRODUCTION_URL` → `VERCEL_URL` → `localhost:3000`), `openGraph` (`images` alanı elle verilmeden), `twitter`, `appleWebApp` ekle.
- **Çözümün mantığı:**
  Build sırasında statik üretildiği için 0 ms çalışma maliyetiyle profesyonel ürün kimliği ve WhatsApp'ta yüksek tıklanma oranı sağlar.

---

## Bölüm 4 — Karar Bekleyen 3 Opsiyonel Madde (OPT)

Bu üç konuda uzman ajanlar arasında farklı görüşler oluştu; inceleyip hangilerini istediğini seçeceksin:

### [ ] OPT-1: Service Worker'sız `src/app/manifest.ts` ("Ana Ekrana Ekle" Desteği)
- **Ne işe yarar?**
  Bir öğrenci her gün QR okutmak yerine kendi isteğiyle *"Ana Ekrana Ekle"* dediğinde uygulama tarayıcı çubukları olmadan (`display: "standalone"`) ve şık **`130 Ring`** ikonuyla yerel uygulama gibi açılır.
- **Riski var mı?**
  **Sıfır.** Service Worker veya offline önbellek kurmuyoruz, ekranda rahatsız edici pop-up banner da çıkarmıyoruz. Sadece ~15 satırlık statik JSON metadata dosyası.
- **Agent için çözüm (onaylarsan):**
  `src/app/manifest.ts` ekle (`name`, `short_name: "130 Ring"`, `start_url: "/"`, `display: "standalone"`, `theme_color: "#ffffff"`, `background_color: "#ffffff"`, `icons`: `/icon/192` ve `/icon/512`).

---

### [ ] OPT-2: Haritada Otobüs İkonuna Dokununca Mini Özet Hapı (`selectedBusId`)
- **Ne işe yarar?**
  Otobüs marker'larındaki HTML `title` niteliği masaüstünde fareyle çalışıyor ama **telefonda dokunmatik ekranda hiç çalışmıyor**. Özellikle çekmece aşağı çekilmişken haritadaki 2. veya 3. otobüse parmakla dokunup *"Bu büyük mü, kaç dk, hangi durakta?"* diye görmek şu an mümkün değil.
- **Neden MapLibre Popup değil?**
  Popup kullanırsak 60 FPS hareket eden otobüsü takip ettirmek gerekir ve ekran kenarında kırpılır. Bunun yerine çekmecenin hemen üstünde ortalanmış tek satırlık sade bir React hapı (`● 8 dk • Büyük • Hukuk • 22-117  ✕`) hem ~25 satır kod tutar hem 10 sn'de bir otomatik tazelenir.
- **Agent için çözüm (onaylarsan):**
  `busIcon.ts`'te ikonun etrafına görünmez `44×44px` tıklama alanı ekle. `RingMapView.tsx`'te `selectedBusId` state'i tutup tıklandığında üstte tek satırlık özet hapı göster (boş haritaya tıklanınca veya araç kaybolunca kapat).

---

### [ ] OPT-3: Saha Testi İçin Normal Kullanıcılara Görünmez `?debug=1` Kutusu
- **Ne işe yarar?**
  Sen Beytepe Metro (`10620`) durağında canlı saha testi yaparken elinde telefonla aynı anda şunları doğrulaman gerekecek:
  - Kapıdan gelen otobüsün **plakası (`06 CYR 369`)** hangi `busId`?
  - Geri sayım gerçeği tutuyor mu, Vercel CDN `Age` kaç saniye?
  - EGO'nun `konum_tarihi` donuyor mu, `7 → 8` geçişi tam kapı açıldığında mı yoksa 30 sn önce mi oluyor?
  - `doluluk` sensörü camdan gördüğün kalabalıkla uyuşuyor mu ve `snapshotTime` ne kadar güncel?
  İkinci sekmede ham JSON açıp zaman kıyaslamak yerine URL'nin sonuna `?debug=1` yazınca kartların en altında küçük monospace bir özet kutusu açılır.
- **Normal öğrenci görür mü?**
  **Hayır (%0 görünür).** Backend'e tek satır eklemez (tüm alanlar `types/ring.ts`'te zaten geliyor). `useEffect` içinde `window.location.search` okuyarak Next.js 16 statik prerender kuralını da bozmaz. Saha testi bitince istersen tek commit'te kaldırabiliriz.
- **Agent için çözüm (onaylarsan):**
  `useRingData`'da `httpAgeSeconds` değerini de döndür; `RingDashboard`'da yalnızca `?debug=1` varken `BottomSheet` en altına ~40 satırlık `<details open>` monospace özet kutusu (`fetchedAt`, `Age`, her `incoming`/`passed` aracın `busId`, `plate`, `etaSeconds`, `currentStopOrder`, `speedKmh`, `locationUpdatedAt`, `occupancy`) ekle.

---

## Bölüm 5 — Bilinçli Olarak YAPMAYACAĞIMIZ Şeyler (Sadelik Kalkanı)

`AGENTS.md` Kural 4 (No Over-Engineering) gereği Faz 5'te özellikle uzak duracağımız tuzaklar:
- **Service Worker / Offline Cache / "Ana Ekrana Ekle" banner'ı:** Eski sürüm/API kilitlenmesi ve sürtünme yaratır.
- **Dark Mode:** İkinci vektör harita stili + tüm bileşen bakımı 2x karmaşıklık getirir; beyaz harita gece durakta zaten çok net okunur.
- **Çoklu hat / durak seçici, push bildirim, kullanıcı GPS konumu (`geolocation`):** Sıfır sürtünme ve "tek QR = 10620" ürün ruhunu bozar.
- **Pull-to-Refresh jesti:** `BottomSheet` ve MapLibre sürüklemesiyle çakışır (`StopHeader`'a dokunarak manuel yenileme çok daha temiz).
- **Redis, Sentry, Analytics, ağır test framework'leri:** Sıfır maliyetli yalın stack'e gereksiz yük.

---

## Bölüm 6 — Canlı Saha Testi Kontrol Listesi (Deploy Sonrası Durakta)

Uygulamayı Vercel'e (`fra1`) aldıktan sonra Beytepe Metro (`10620`) durağında özellikle şu 5 maddeyi canlı gözlemle:
1. **Vercel `fra1` → EGO hızı ve erişimi:** Mobil veriden pik saatte (08:30 / 17:30) `/api/ring` 502 veriyor mu, yanıt süresi < 2 sn mi, `x-vercel-cache: HIT` çalışıyor mu?
2. **Metro yürüyen merdiven testi:** Yeraltı istasyonundan çıkarken zayıf 4G'de QR okut — 8 sn timeout, `online` olunca anında toparlama ve haritanın beyaz kalmaması sorunsuz mu?
3. **`7 → 8` (`passed`) geofence zamanlaması:** Ring tam durağa yanaşırken `8/8` sinyali kapı açmadan 30 sn önce mi yoksa tam durakta mı geliyor? (Erken kayboluyorsa kuralı ince ayarlarız.)
4. **Doluluk (`FEATURES.showOccupancy`) ve 10620 pin doğruluğu:** EGO'nun yazdığı doluluk camdan gördüğün gerçekle tutarlı mı? Değilse `config.ts`'te tek satırla `showOccupancy: false` yap. 10620 pini gerçek binme cebiyle 10–20m kayıksa koordinatı güncelle.
5. **Direkt güneş ışığı & küçük ekran testi:** Öğle güneşinde kart yazıları ve yol çizgisi rahat okunuyor mu, tek elle `BottomSheet` indirip kaldırmak akıcı mı?
