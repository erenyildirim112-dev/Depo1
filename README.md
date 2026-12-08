# Bando Show & Zaffe Show

Bando Show ve Zaffe Show için tanıtım web sitesi. Düğün, gelin alma, nişan, kına, sünnet, kurumsal ve açık hava etkinlikleri için canlı bando, interaktif orkestra ve ışıklı zaffe davul şov.

## Sayfalar

Site tek bir `index.html` dosyasıdır; sayfalar adres çubuğundaki `#` ile açılır:

| Sayfa | Adres |
|---|---|
| Ana sayfa | `#ana-sayfa` |
| Hizmetler | `#hizmetler` |
| Zaffe Show | `#zaffe-show` |
| Galeri | `#galeri` |
| Nasıl çalışıyoruz | `#nasil-calisiyoruz` |
| Sık sorulan sorular | `#sss` |
| Teklif al | `#iletisim` |

Teklif formu, doldurulan bilgilerle WhatsApp'ta hazır bir mesaj açar.

## Dosya Yapısı

```
├── index.html     # Sitenin tamamı (HTML, CSS, JavaScript)
├── img/           # Galeri fotoğrafları (duo-1 … duo-7.webp)
└── vid/           # Videolar ve kapak görselleri (.mp4 / .jpg)
```

## İçerik Nasıl Güncellenir

Metinlerin çoğu `index.html` içindeki `<script>` bölümünde, listeler hâlinde durur:

- `SVC` — hizmetler
- `FAQ` — sık sorulan sorular
- `STEPS` — rezervasyon adımları
- `TYPES` — etkinlik türleri
- `PH` / `VID` — galeri fotoğrafları ve videolar
- `WA` — WhatsApp numarası

## Bilgisayarda Açma

Depoyu indirip `index.html` dosyasını tarayıcıda açmanız yeterli:

```bash
git clone https://github.com/erenyildirim112-dev/Depo1.git
```
