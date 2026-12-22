import type { Metadata, Viewport } from "next";
import { LINE_NUMBER, STOP_NAME } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${LINE_NUMBER} Ring • ${STOP_NAME}`,
  description: `${STOP_NAME} durağına gelen ${LINE_NUMBER} numaralı Hacettepe ringinin canlı varış süresi ve konumu.`,
};

// Mobil öncelikli görünüm: cihaz genişliğine otur, çentikli ekranlarda tam ekranı kullan.
// Zoom kasıtlı olarak kapatılmadı (erişilebilirlik).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="min-h-full bg-white font-sans text-zinc-900">{children}</body>
    </html>
  );
}
