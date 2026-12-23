import { RingDashboard } from "@/components/RingDashboard";

// Ana sayfa Server Component olarak kalır (Mimari Prensip 4):
// Sayfa kabuğu build sırasında statik üretilir ve CDN'den anında gelir;
// canlı EGO verisi tarayıcıda `RingDashboard` içinden çekilir.
export default function HomePage() {
  return (
    <main className="min-h-dvh">
      <RingDashboard />
    </main>
  );
}
