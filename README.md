# Bando Show & Zaffe Show

Bando Show ve Zaffe Show için tanıtım web sitesi. Düğün, gelin alma, nişan, kına, sünnet, kurumsal ve açık hava etkinlikleri için canlı bando, interaktif orkestra ve ışıklı zaffe davul şov.

## Sayfalar

Her bölüm ayrı bir sayfadır (Google her birini ayrı görebilsin diye):

| Sayfa | Adres |
|---|---|
| Ana sayfa | `/` |
| Hizmetler (şehirlere göre hizmetler dahil) | `/hizmetler/` |
| Zaffe Show | `/zaffe-show/` |
| Galeri | `/galeri/` |
| Nasıl çalışıyoruz | `/nasil-calisiyoruz/` |
| Sık sorulan sorular | `/sss/` |
| Teklif al | `/iletisim/` |

Eski `#hizmetler` gibi adresler yeni sayfalara kendiliğinden yönlenir.
Teklif formu, doldurulan bilgilerle WhatsApp'ta hazır bir mesaj açar.

## Dosya Yapısı

```
├── build.py          # Tüm içerik burada; sayfaları bu betik üretir
├── index.html        # Üretilen sayfalar (elle düzenlemeyin)
├── hizmetler/ …      #   "
├── assets/site.css   # Tasarım
├── assets/site.js    # Form, fotoğraf büyütme, tek video kuralı
├── img/              # Fotoğraflar, paylaşım görseli (og.jpg), site simgesi
├── vid/              # Videolar ve kapak görselleri
├── sitemap.xml       # Google için site haritası (üretilir)
└── robots.txt        # (üretilir)
google/
├── teklif-programi.gs  # Otomatik teklif programı (Google Apps Script)
└── KURULUM.md          # Kurulum adımları
```

Teklif formu, `build.py` içindeki `ENDPOINT` adresine (Google Apps Script) talep gönderir.
Fiyatlar yalnızca Google tablosundadır; bu depoda fiyat bulunmaz.

## İçerik Nasıl Güncellenir

1. `build.py` içindeki listeleri düzenleyin:
   - `SVC` — hizmetler ve her hizmetin şehirleri
   - `BANDO`, `ZAFFE`, `DUO`, `ORK`, `IST` — şehir listeleri
   - `FAQ` — sık sorulan sorular
   - `STEPS` — rezervasyon adımları
   - `TYPES` — etkinlik türleri
   - `PH` / `VID` / `GAL` — fotoğraflar, videolar, galeri bölümleri
   - `PHONE`, `IG` — iletişim bilgileri
2. `python3 build.py` çalıştırın.

Alan adı bağlandığında `build.py` içindeki `BASE` adresini değiştirip yeniden çalıştırın.

## SEO: hizmet ve şehir sayfaları

- Her hizmetin kendi sayfası var: `hizmetler/<hizmet>/` (ör. `hizmetler/gelin-alma-bandosu/`).
- Her şehrin kendi sayfası var: `bolgeler/<şehir>/` (ör. `bolgeler/istanbul/`), o şehirdeki hizmetler ve ilçelerle.
- Bu sayfaların metinleri, başlıkları ve Google açıklamaları `seo_icerik.py` dosyasındadır. Metni değiştirip `python3 build.py` çalıştırmanız yeterli.

## Site içi arama

Başlıktaki büyüteç düğmesi arama penceresini açar (bilgisayarda `/` tuşu da açar). `build.py` her derlemede tüm sayfaların ve SSS sorularının metnini `assets/ara.json` dosyasına yazar; arama tarayıcıda bu dosya üzerinden yapılır, Türkçe karakterler olmadan yazılsa da bulur (ör. "dugun" → "düğün").

## Ana sayfa kayan görseller

Sayfa açılırken ve site içi bir bağlantıya tıklanınca ortada logo ve dönen halka olan bir yükleniyor ekranı hemen belirir; yeni sayfa hazır olunca (en az 0,8, en geç 2,5 saniye) kaybolur.

Görseller, sloganlar ve alt başlıklar `build.py` içindeki `SLAYT` listesindedir. Yeni bir görsel eklemek için dosyayı `img/` klasörüne koyup listeye bir satır eklemek yeterlidir. Dikey görseller kırpılmadan tam boy gösterilir: masaüstünde fotoğraf solda, yazı sağda; telefonda iki yanda bulanık zeminle.

## Galeri

`galeri/` sayfasında her hizmet ayrı bir sekmedir (telefonda yana kaydırılır). Her sekmede o hizmetin fotoğraf ve videoları toplu görünür; küçük resme dokununca büyür, videolar büyük pencerede oynar. Müşteri "Bu hizmet için teklif al" düğmesiyle birden fazla hizmeti işaretler; alttaki çubuktan tek WhatsApp mesajıyla teklif ister. Mesajdaki her hizmetin bağlantısı o hizmetin galeri sekmesini açar (`galeri/#zaffe-davul-sov` gibi). Seçimler tarayıcıda saklanır. Fiyat gösterilmez.

İçerik `galeri-liste.json` dosyasındadır. Yeni fotoğraf ya da video eklemek için dosyaları hizmet önekiyle adlandırıp (`gelin-alma-1.jpg`, `zaffe-2.mp4` …) bir klasöre koyun ve çalıştırın:

```
python3 galeri_ekle.py <klasör>
python3 build.py
```

Önekler: `gelin-alma`, `dugun-bandosu`, `kurumsal-bando`, `zaffe`, `orkestra`, `duo-trio`, `dj`, `saksafon`, `perkusyon`, `davul-zurna`, `zeybek`, `horon`. Fotoğraflar küçültülüp webp'ye, videolar hızlı açılan mp4'e çevrilir. Açıklama metinleri (`alt`) `galeri-liste.json` içinde düzenlenebilir.

## Nota Defteri

Nota Defteri uygulaması kendi deposuna taşındı: https://github.com/erenyildirim112-dev/nota-defteri (yayın: https://erenyildirim112-dev.github.io/nota-defteri/). Bu depodaki `nota/` klasöründe yalnızca eski adresi yeni adrese yönlendiren sayfa kaldı.
