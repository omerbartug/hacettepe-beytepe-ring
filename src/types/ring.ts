// API (/api/ring) ile arayüz (UI) arasındaki tip sözleşmesi.
// EGO'nun ham/kirli veri yapısı bu dosyaya asla sızmaz;
// buradaki tüm tipler temiz, İngilizce ve doğru veri tiplerindedir.

/** Harita üzerinde bir aracın veya durağın coğrafi konumu. */
export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Araç gövde tipi.
 * - articulated: Körüklü otobüs (yüksek kapasite)
 * - solo: Standart tek gövde otobüs
 * - unknown: EGO verisinde tip bilgisi gelmediyse
 */
export type VehicleType = "articulated" | "solo" | "unknown";

/**
 * Güzergah trafik yoğunluğu.
 * EGO'nun hatalı `trafik.label` alanı yerine doğrudan `trafficLevel` alanından dönüştürülür.
 */
export type TrafficLevel = "normal" | "busy" | "very_busy";

/** Bir ringin güzergahındaki trafik ve gecikme özeti. */
export interface BusTraffic {
  /** Temizlenmiş trafik seviyesi. */
  level: TrafficLevel;
  /** Yuvarlanmış pozitif gecikme (dakika). Anlamlı gecikme yoksa (<= 0.5 dk) null olur. */
  delayMinutes: number | null;
}

/**
 * Araç içi doluluk bilgisi.
 * EGO eski araçlarda `{ message: "no data" }` döndüğü için bu alan yoksa tamamen null olur.
 */
export interface BusOccupancy {
  /** EGO'dan gelen doluluk seviyesi metni (yapay olarak değiştirilmez, örn. "boş"). */
  level: string;
  /** Doluluk ölçümünün zaman damgası (ISO string, yoksa null). */
  snapshotTime: string | null;
}

/** Temizlenmiş tek bir ring (otobüs) kaydı. */
export interface RingBus {
  /** EGO araç kapı numarası (örn. "22-117"). */
  busId: string;
  /** Araç plakası (yoksa null). */
  plate: string | null;
  /** Durağa tahmini varış süresi (saniye). Durağı geçmiş araçlarda null olur. */
  etaSeconds: number | null;
  /** Durağa tahmini varış süresi (dakika, yukarı yuvarlanmış). Durağı geçmiş araçlarda null olur. */
  etaMinutes: number | null;
  /** Araç tipi (Körüklü / Solo / Bilinmiyor). */
  vehicleType: VehicleType;
  /** Engelli erişimine uygunluk bilgisi. */
  isAccessible: boolean;
  /** Canlı GPS konumu (harita için; geçersizse null). */
  coordinates: Coordinates | null;
  /** Aracın gidiş açısı (0-359 derece; haritadaki otobüs ikonunu döndürmek için). */
  heading: number | null;
  /** Anlık hız (km/saat; yoksa null). */
  speedKmh: number | null;
  /** Aracın güzergah üzerindeki mevcut durak sıra numarası (`durak_sira_no`, örn. 1..8; yoksa null). */
  currentStopOrder: number | null;
  /** Seçili durağa kalan durak sayısı (hesaplanamazsa veya geçtiyse null). */
  stopsAway: number | null;
  /** Araç doluluk bilgisi (veri yoksa null; arayüzde gizlenir). */
  occupancy: BusOccupancy | null;
  /** Güzergah trafik bilgisi (veri yoksa null). */
  traffic: BusTraffic | null;
  /** EGO'nun bildirdiği son konum güncelleme zamanı (örn. "20.12.2026 16:26:37"). */
  locationUpdatedAt: string | null;
  /**
   * EGO GPS konumunun `fetchedAt` anına göre kaç saniye eski olduğu (hesaplanamazsa null).
   * Sunucuda Ankara (UTC+3) saatine göre hesaplanır; telefon saatinden etkilenmez.
   */
  gpsAgeSeconds: number | null;
}

/**
 * İlk duraktan henüz kalkmamış bir sonraki planlı sefer.
 * EGO bu bilgiyi tek bir serbest metin olarak verir; parser onu bu iki temiz alana ayırır.
 */
export interface ScheduledDeparture {
  /** İlk duraktan kalkış saati ("HH:MM", örn. "16:30"). Metinden çıkarılamazsa null. */
  departureTime: string | null;
  /** İlk duraktan kalkışa kalan süre (dakika). Metinden çıkarılamazsa null. */
  minutesUntilDeparture: number | null;
}

/** `/api/ring` uç noktasının başarılı (200) JSON yanıt sözleşmesi. */
export interface RingResponse {
  /** Hat numarası (örn. "130"). */
  lineNumber: string;
  /** Durak numarası (örn. "10620"). */
  stopId: string;
  /** Durak adı (örn. "Beytepe Metro"). */
  stopName: string;
  /** Durağa yaklaşan aktif ringler (durağa en yakın araç ilk sırada). */
  incoming: RingBus[];
  /** Durağı geçmiş olan ringler. */
  passed: RingBus[];
  /** İlk duraktan kalkacak bir sonraki planlı sefer (yoksa veya ayrıştırılamazsa null). */
  nextScheduled: ScheduledDeparture | null;
  /** EGO'nun günün tüm seferlerinin bittiğini ("Başka Servisi Yok") bildirdiği durum. */
  isServiceEnded: boolean;
  /** Bu verinin sunucu tarafından EGO'dan çekildiği an (ISO-8601). */
  fetchedAt: string;
}

/** `/api/ring` hata durumunda (5xx) döneceği standart JSON gövdesi. */
export interface RingApiError {
  /** Kullanıcıya gösterilebilecek Türkçe hata mesajı. */
  error: string;
}
