// EGO Cepte sunucusundan dönen ham JSON yanıtının TypeScript tipleri.
// Bu dosya SADECE `src/lib/ego/` klasörü içinde kullanılır; dışarıya asla taşınmaz.
// EGO sunucusu bazı alanları eksik veya null gönderebildiği için çoğu alan opsiyonel (?) tanımlandı.

/** EGO'nun `doluluk` alanında döndüğü ham yapı (eski araçlarda sadece `message: "no data"` gelir). */
export interface RawEgoOccupancy {
  densityLevel?: string | null;
  snapshotTime?: string | null;
  message?: string | null;
}

/**
 * EGO'nun `trafik` alanında döndüğü ham yapı.
 * NOT: `label` alanı EGO tarafında hatalı olabildiği için parser'da kesinlikle kullanılmaz.
 */
export interface RawEgoTraffic {
  label?: string | null;
  trafficLevel?: string | null;
  avgDelayMinutes?: number | string | null;
  avgDelayText?: string | null;
  reason?: string | null;
}

/** EGO `table` dizisindeki tek bir satır (hem planlı kalkış hem canlı/geçmiş araç satırlarını kapsar). */
export interface RawEgoRow {
  arac_no?: string | null;
  plaka_no?: string | null;
  hat_no?: string | null;
  lat?: string | null;
  lng?: string | null;
  hiz?: string | null;
  durak_no?: string | null;
  durak_sira_no?: string | null;
  secili_durak_sira_no?: string | null;
  aci?: string | null;
  doluluk?: RawEgoOccupancy | null;
  detay?: string | null;
  trafik?: RawEgoTraffic | null;
  saniye?: string | null;
  sure?: string | null;
  durum?: string | null;
  konum_tarihi?: string | null;
}

/** EGO uç noktasının en dış JSON zarfı. */
export interface RawEgoResponse {
  table?: RawEgoRow[] | null;
  message?: string | null;
  status?: string | null;
}
