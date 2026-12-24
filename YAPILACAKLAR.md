# STLOgi — yapılacaklar (2026-12-23 taraması)

> **Durum (2026-12-23):** A–D (1–13) tamamlandı; testler, derleme ve yerel üretim önizlemesinde tarayıcı sınaması geçti.
> Buradan sınanamayanlar: çevrimdışı önbellek (10), Baslat.bat (13), dosyaya çift tıklayarak açılışta geri yükleme.

## A. Güvenlik
- [x] 1. Model adı HTML olarak çalışıyor (XSS, doğrulandı). Yedek dosyasından gelen küçük resim, renk ve sayılar da kaçışsız.
- [x] 2. İçerik güvenlik politikası (CSP) yok.

## B. Veri kaybı
- [x] 3. Sayfa yenilenince / kapanınca sahne kayboluyor: otomatik kayıt ve geri yükleme.
- [x] 4. Kütüphaneye kaydedilen modelde elle destek boyaması kayboluyor.
- [x] 5. Pencere (maliyet, kütüphane, filament) açıkken Del arkadaki sahneyi siliyor, Esc pencereyi kapatmıyor (doğrulandı).
- [x] 6. Baskı kaydı onaysız siliniyor.

## C. Kullanım
- [x] 7. Çok nesneli 3MF tek nesne olarak açılıyor, AMS slotları kayboluyor.
- [x] 8. Model değişince eski ölçüm çizgileri ekranda kalıyor.

## D. Performans ve bakım
- [x] 9. Silinen / değiştirilen modellerin ekran kartı belleği bırakılmıyor.
- [x] 10. Yeni sürümde çevrimdışı önbellek yenilenmiyor, eski dosyalar birikiyor.
- [x] 11. Projede otomatik test yok.
- [x] 12. Yayın iş akışı eski Node 20 kullanıyor.
- [x] 13. Baslat.bat paket güncellemesini atlıyor; README eskimiş.

## E. Sonraya (şimdi yapılmayacak)
- Kesme, delik, yazı ve 3MF yazmayı arka plana almak: büyük modellerde takılma görülürse.
- main.js'i (2000+ satır) parçalara bölmek: davranışı değiştirmez, hata riski taşır.

## F. Yalnızca senin yapabileceklerin
- ~~GitHub'da Dependabot uyarılarını açmak.~~ Açık (2026-12-24'te kontrol edildi, açık uyarı yok).
- Lisans kararı.
- Bambu Studio, geçmeli kesim baskısı, telefon, internetsiz açılış, yedek aktarımı denemeleri.
