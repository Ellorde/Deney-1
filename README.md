# MetinAnaliz Lab

Türkçe metinlerin dilsel özelliklerini, özgünlüğünü ve insan / yapay zekâ kaynak olasılıklarını incelemek üzere geliştirilmiş **8 modüllü araştırma ve analiz uygulaması**.

## Çalıştırma

Sıfır bağımlılıkla çalışır — herhangi bir kurulum gerekmez.

1. `index.html` dosyasını tarayıcınızda (Chrome, Edge, Firefox vb.) açın.
2. İsterseniz hemen **Yerel Ön Analiz (Demo)** modunda hazır örneklerle tüm modülleri deneyin.
3. Canlı **Gemini API** özelliklerini etkinleştirmek için sol alttaki **Gemini API Ayarları** düğmesine tıklayıp API anahtarınızı girin.

## Entegre Edilen Gemini API Özellikleri

| Modül | Gemini Modeli / API | Sağladığı Yetenek |
|---|---|---|
| **1. Metin Giriş** | `gemini-4-hydrogen` (Multimodal document input) | Yüklenen **PDF** belgelerinden Türkçe metni paragraf yapısını koruyarak çıkarır. |
| **2–4. Sözcük, Cümle, Anlatım** | `gemini-4-hydrogen` (Interactions API + Structured Output) | Doğru Türkçe sözcük türü (isim/fiil/sıfat/zarf), deyim/atasözü, cümle yapısı çeşitliliği, 5 duyu unsuru, duygu bildiren kelimeler ve söz sanatlarını (benzetme, kişileştirme, mecaz) kesin JSON şemasıyla döndürür. |
| **5. İnsan-YZ Sınıflandırma** | `gemini-decision-2` (Decisions API, `v1beta`) | `noul`, `choice` ve `score` sorularıyla kalibre edilmiş olasılık, kaynak sınıfı, özgünlük/doğallık rubrik puanları ve güven düzeyini 0 çıkış token'ıyla hesaplar. (Erişilemezse seçili modelle otomatik devam eder.) |
| **6. Karşılaştırmalı Analiz** | `gemini-embedding-001` + `gemini-4-hydrogen` | İki metin arası anlamsal kosinüs benzerliğini ve akademik karşılaştırma raporunu üretir. |
| **8. Raporlama & Gerekçe** | `gemini-4-hydrogen` (Structured Output) | Otomatik analiz özetini ve **"Neden bu yüzde verildi?"** ekstra gerekçe paragrafını kullanıcının tahminiyle karşılaştırarak oluşturur. |

## Dosya Yapısı

- `index.html` — 8 modüllü arayüz iskeleti (PWA meta etiketleri, alt menü ve çekmece dahil)
- `styles.css` — Akademik-editoryal tasarım sistemi + mobil alt navigasyon ve masaüstü telefon önizleme çerçevesi
- `manifest.json` — Ana ekrana kurulabilir PWA bildirimi
- `sw.js` — Çevrimdışı önbellekleme sağlayan Service Worker
- `icon.svg` — Mobil uygulama simgesi
- `turkish-nlp.js` — Deterministik Türkçe kelime/cümle/TTR/ritim motoru + örnek veriler
- `gemini-service.js` — Güncel Gemini REST API istemcisi (`v1/interactions`, `v1beta/decisions`, `embedContent`)
- `charts.js` — Sıfır bağımlılıklı vektörel SVG grafik modülü
- `export-excel.js` — Türkçe UTF-8 uyumlu çok sayfalı Excel (`.xls`) ve CSV dışa aktarım modülü
- `app.js` — Uygulama mantığı, mobil alt sekme/çekmece etkileşimleri ve `localStorage` kalıcılığı
- `gemini_backend_example.py` — Uygulamayı genel kullanıma açarken API anahtarını sunucuda korumak için Python (`google-genai`) referans kodu

## Mobil Uygulama Olarak Kullanım (PWA)

- **Bilgisayarda önizleme:** Sağ üstteki **Telefon Görünümü** düğmesine tıklayarak uygulamayı gerçek bir telefon çerçevesi içinde test edebilirsiniz.
- **Android (Chrome):** Sayfayı HTTPS/localhost üzerinden açın → `⋮` menüsü → **Uygulamayı yükle / Ana ekrana ekle**.
- **iPhone / iPad (Safari):** Sayfayı HTTPS üzerinden açın → **Paylaş (□↑)** → **Ana Ekrana Ekle**.
- **Çevrimdışı destek:** Service Worker (`sw.js`) yalnızca `http/https` üzerinde etkinleşir; `file://` açılışında hata vermeden normal çalışır.
