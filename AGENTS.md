# AGENTS.md — Çalışma Kuralları ve İlerleme Tarzı

Bu dosya, projede çalışan yapay zeka asistanları ve geliştiriciler için temel çalışma prensiplerini belirler. Projenin amacı, veri yapısı, teknik kısıtlar, mimari ve görev takibi için **önce `ROADMAP.md` dosyası okunmalı** ve aktif fazdan devam edilmelidir.

> Not: Aşağıdaki `nextjs-agent-*` işaretli bloklar `next dev` tarafından otomatik yazılır ve yeniden eklenir. Bu blokların içi elle düzenlenmez; kendi kurallarımız blokların dışında tutulur.

---

## Çalışma Kuralları ve İlerleme Tarzı (KRİTİK)

Bu proje bir **"vibe coding yaparak öğrenme"** projesidir. Amaç hızlıca çalışan bir ürün çıkarıp geçmek değil; yazılan her satırın ve alınan her mimari kararın arkasındaki mantığı anlayarak ilerlemektir.

1. **Asla Tüm Projeyi Tek Seferde Yazma:** Geliştirme süreci `ROADMAP.md` dosyasındaki fazlara göre sırayla ve tek tek ilerletilir.
2. **Her Fazın Sonunda DUR:** Bir faz tamamlandığında bir sonrakine geçilmez. Oluşturulan/güncellenen dosyalar, mimari kararlar ve kritik kod blokları *"Neden böyle yaptık?"* perspektifiyle sade bir Türkçe ile özetlenir. Kullanıcının kod incelemesi (code review) ve onayı beklenir.
3. **Dil Kuralı:**
   - Kod içi tüm isimlendirmeler (değişkenler, fonksiyonlar, tipler, bileşenler, dosya adları): **İngilizce**
   - Kod içi açıklama yorumları, dokümantasyon ve kullanıcıyla iletişim: **Türkçe**
4. **Sadelik (No Over-Engineering):** Gereksiz kütüphane, karmaşık soyutlama katmanları veya süslü boilerplate eklenmez. Temiz, okunabilir, bakımı kolay ve modern kod yazılır.
5. **Git İşlemleri:** Commit ve push işlemleri kullanıcıya sorulmadan yapılmaz.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
