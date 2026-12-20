# AGENT.md — Çalışma Kuralları ve İlerleme Tarzı

Bu dosya, projede çalışan yapay zeka asistanları ve geliştiriciler için temel çalışma prensiplerini belirler. Projenin amacı, veri yapısı, teknik kısıtlar ve görev takibi için `ROADMAP.md` dosyası okunup oradan devam edilmelidir.

---

## Çalışma Kuralları ve İlerleme Tarzı (KRİTİK)

Bu proje bir **"vibe coding yaparak öğrenme"** projesidir. Amaç hızlıca çalışan bir ürün çıkarıp geçmek değil; yazılan her satırın ve alınan her mimari kararın arkasındaki mantığı anlayarak ilerlemektir.

1. **Asla Tüm Projeyi Tek Seferde Yazma:** Geliştirme süreci `ROADMAP.md` dosyasındaki fazlara göre sırayla ve tek tek ilerletilir.
2. **Her Fazın Sonunda DUR:** Bir faz tamamlandığında bir sonrakine geçilmez. Oluşturulan/güncellenen dosyalar, mimari kararlar ve kritik kod blokları *"Neden böyle yaptık?"* perspektifiyle sade bir Türkçe ile özetlenir. Kullanıcının kod incelemesi (code review) ve onayı beklenir.
3. **Dil Kuralı:**
   - Kod içi tüm isimlendirmeler (değişkenler, fonksiyonlar, tipler, bileşenler, dosya adları): **İngilizce**
   - Kod içi açıklama yorumları, dokümantasyon ve kullanıcıyla iletişim: **Türkçe**
4. **Sadelik (No Over-Engineering):** Gereksiz kütüphane, karmaşık soyutlama katmanları veya süslü boilerplate eklenmez. Temiz, okunabilir, bakımı kolay ve modern kod yazılır.
