import { LINE_NUMBER, STOP_NAME } from "@/lib/config";

// Faz 1 yer tutucusu. Faz 3'te canlı veriyi gösteren arayüz buraya gelecek.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-3xl font-bold">{LINE_NUMBER} Ring</h1>
      <p className="text-zinc-500">{STOP_NAME}</p>
    </main>
  );
}
