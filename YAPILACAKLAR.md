# STLOgi — yapılacaklar (2026-12-23 taraması)

> **Durum (2026-12-23 00:20):** 1–13 kodlandı, `npm test` (5/5) ve `npm run build` geçti, yerelde commit edildi; **push yapılmadı**.
> **Kalan:** üretim önizlemesinde tarayıcı sınaması (XSS adı, pencere açıkken Del/Esc, 3MF kaydet → aç ve slotlar, yenilemede geri yükleme,
> kütüphanede boyama, Üçgen azalt + Baskı kontrolü, CSP ihlali olmaması). Sonra kutuları işaretle, push et, yayını doğrula.

## A. Güvenlik
- [ ] 1. Model adı HTML olarak çalışıyor (XSS, doğrulandı). Yedek dosyasından gelen küçük resim, renk ve sayılar da kaçışsız.
- [ ] 2. İçerik güvenlik politikası (CSP) yok.

## B. Veri kaybı
- [ ] 3. Sayfa yenilenince / kapanınca sahne kayboluyor: otomatik kayıt ve geri yükleme.
- [ ] 4. Kütüphaneye kaydedilen modelde elle destek boyaması kayboluyor.
- [ ] 5. Pencere (maliyet, kütüphane, filament) açıkken Del arkadaki sahneyi siliyor, Esc pencereyi kapatmıyor (doğrulandı).
- [ ] 6. Baskı kaydı onaysız siliniyor.

## C. Kullanım
- [ ] 7. Çok nesneli 3MF tek nesne olarak açılıyor, AMS slotları kayboluyor.
- [ ] 8. Model değişince eski ölçüm çizgileri ekranda kalıyor.

## D. Performans ve bakım
- [ ] 9. Silinen / değiştirilen modellerin ekran kartı belleği bırakılmıyor.
- [ ] 10. Yeni sürümde çevrimdışı önbellek yenilenmiyor, eski dosyalar birikiyor.
- [ ] 11. Projede otomatik test yok.
- [ ] 12. Yayın iş akışı eski Node 20 kullanıyor.
- [ ] 13. Baslat.bat paket güncellemesini atlıyor; README eskimiş.

## E. Sonraya (şimdi yapılmayacak)
- Kesme, delik, yazı ve 3MF yazmayı arka plana almak: büyük modellerde takılma görülürse.
- main.js'i (2000+ satır) parçalara bölmek: davranışı değiştirmez, hata riski taşır.

## F. Yalnızca senin yapabileceklerin
- GitHub'da Dependabot uyarılarını açmak.
- Lisans kararı.
- Bambu Studio, geçmeli kesim baskısı, telefon, internetsiz açılış, yedek aktarımı denemeleri.
