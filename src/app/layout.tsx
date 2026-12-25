import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { LINE_NUMBER, STOP_NAME } from "@/lib/config";
import "./globals.css";

// next/font fontu build sırasında indirip kendi sunucumuzdan servis eder:
// tarayıcı Google'a istek atmaz (gizlilik + hız) ve font yüklenirken sayfa kaymaz.
// `latin-ext` alt kümesi Türkçe'ye özgü ş, ğ, ı, İ karakterleri için zorunlu.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${LINE_NUMBER} Ring • ${STOP_NAME}`,
  description: `${STOP_NAME} durağına gelen ${LINE_NUMBER} numaralı Hacettepe ringinin canlı varış süresi ve konumu.`,
};

// Mobil öncelikli görünüm: cihaz genişliğine otur, çentikli ekranlarda tam ekranı kullan.
// Zoom kasıtlı olarak kapatılmadı (erişilebilirlik).
// `themeColor`: Tarayıcının adres çubuğu üstteki açık renkli harita zeminiyle bütünleşir.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f6f9",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full bg-surface font-sans text-ink">{children}</body>
    </html>
  );
}
