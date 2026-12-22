# Nota Defteri — Proje Tarifi (Claude Code için)

> Bu dosyayı Claude Code'daki yeni projenin köküne `CLAUDE.md` olarak koy ya da ilk mesaj olarak yapıştır. En alttaki "İlk mesaj" bölümüyle başla.

## 1. Amaç

Etkinliklerde sahne alan bir orkestra müzisyeni için **telefonda (iPhone öncelikli) profesyonel nota yazım programı**. Finale/Sibelius mantığında hızlı nota girişi; sesten ve fotoğraftan notaya çevirme; müzisyenlere PDF/MusicXML gönderme.

- Kullanıcı: Türkçe konuşan, sahnede çalan müzisyen (erkek vokal repertuvarı: türkü, arabesk, pop, roman havası, yabancı parçalar).
- Arayüz dili: **Türkçe**. Nota adları Do–Re–Mi (yanında C–D–E küçük harfle).
- Ana cihaz: iPhone 17 Pro Max (Safari / ana ekrana eklenmiş uygulama). Tablet ve masaüstü de düzgün çalışmalı.

Bu proje, claude.ai'de tek HTML sayfası olarak yapılmış "Nota Defteri"nin profesyonel sürümüdür. Oradaki tüm özellikler korunacak, eksikleri giderilecek.

## 2. Platform ve teknoloji (öneri — gerekirse gerekçeyle değiştir)

| Konu | Seçim |
|---|---|
| Uygulama tipi | **PWA** (ana ekrana eklenir, çevrimdışı çalışır). App Store sürümü daha sonra Capacitor ile. |
| Dil / çatı | TypeScript + Vite + React (veya Svelte). Mobil öncelikli. |
| Nota çizimi | **Verovio** (WASM). İç modelden MEI üretilir, Verovio SVG çizer. |
| Ses çalma | Tone.js + örneklenmiş enstrümanlar (piyano, klavye, yaylı, flüt, klarnet, saksafon). |
| Sesten nota | **Spotify Basic Pitch** (TF.js) — Web Worker içinde. Ardından kendi ritim/ton işleme katmanımız (bölüm 5.7). |
| Fotoğraftan nota | Sunucu tarafı fonksiyon üzerinden **Claude API (görsel)**. API anahtarı asla istemcide durmaz. |
| Depolama | IndexedDB (Dexie) — çevrimdışı. `navigator.storage.persist()` iste. |
| Bulut ve giriş | Supabase (Auth + Postgres) veya eşdeğeri: cihazlar arası eşitleme. |
| Dışa aktarma | PDF (Verovio SVG → svg2pdf/jsPDF), PNG, **MusicXML**, MIDI. |
| Yayın | Vercel veya Netlify (sunucu fonksiyonları dahil). |
| Test | Vitest (birim) + Playwright (iPhone görünümünde uçtan uca). |

## 3. Veri modeli

- **Proje (eser):** id, başlık, besteci, ton, usul, anahtar (Sol/Fa), tempo, transpoze, enstrüman sesi, klasör, oluşturma/güncelleme zamanı, porteler.
- **Porte → ses (voice) → ölçüler → olaylar.** İlk sürümde tek porte tek ses yeterli; model çok porte ve çok sesi baştan desteklesin.
- **Olay:** nota (harf, oktav, değiştirici ♯/♭/♮, süre, nokta, bağ, akor sembolü, söz hecesi), es, triole grubu.
- Süre birimi tam sayı olsun (ör. 1/32 = 1 birim; triole için 1/96 tabanı düşün).
- Tonlar: Do, Sol, Re, La, Mi, Si, Fa, Si♭, Mi♭, La♭, Re♭ majör; La, Mi, Si, Fa♯, Do♯, Re, Sol, Do, Fa, Si♭ minör.
- Usuller: 4/4, 3/4, 2/4, 2/2, 6/8, 12/8 ve aksak usuller **9/8 (2+2+2+3), 7/8 (2+2+3 / 3+2+2), 5/8, 10/8**. Gruplama seçilebilmeli (bağlama ve vuruş için).
- Her değişiklik geri alınabilir (geri al / yinele yığını).

## 4. Korunacak özellikler (claude.ai sürümünde olanlar)

### 4.1 İmleçle nota girişi (en önemli kısım)
- Porteye dokununca **yazma imleci** (yarı saydam kırmızı nota) çıkar. **Dokunulan yükseklik = perde.**
- Var olan notaya dokununca nota **seçilir**. Seçiliyken ▲▼ perdesini, rakamlar süresini değiştirir.
- **▲ ▼**: imleç perdesi bir basamak (Shift ile oktav). **◀ ▶**: imleç konumu. **En sonda ▶ → yeni ölçü ekler.**
- **Enter / ⏎ Yaz**: imlecin perdesine nota yazar, imleç ilerler.
- **Süre tuşları:** 1 dörtlük · 2 ikilik · 3 birlik · 4 sekizlik · 5 on altılık · 6 otuz ikilik · `.` noktalı · `0` es.
- **A–G** harfleri o notayı imlece en yakın oktavda yazar. `+` diyez, `-` bemol, `=` natürel. ⌫ sil, ⌘/Ctrl+Z geri al, ⇧⌘Z yinele, Boşluk çal/durdur, Esc imleci kapat.
- Boş ölçüler es ile dolu gelir; yazılan nota esin yerine geçer, kalan süre es olarak kalır (**ölçü hep tam**, Finale gibi).
- Otomatik ölçü çizgisi; "ölçüle" komutu tüm eseri usule göre yeniden böler, taşan notayı **bağla böler**.
- Ekran klavyesi (telefon için): süre satırı, Do–Si + ⏎ Yaz, ♯ ♭ ♮ oktav bağ sil geri-al, ◀ ▲ ▼ ▶ ölçü-ekle çizgiler ölçüle. Dokunma hedefleri en az 44 px.

### 4.2 Görünüm
- **Satırda sabit ölçü sayısı** (ayar: 2–8, varsayılan 4). Her satırda aynı sayıda ölçü.
- **Ölçüler eşit genişlikte** (zaman orantılı yerleşim). Kalabalık ölçüde satır küçülür, ölçü sayısı değişmez.
- Porte asla ekrandan taşmaz. Açık ve koyu tema.

### 4.3 Akor, söz, tekrar
- Seçili notaya akor sembolü (Am, D7, Fmaj7…) ve söz hecesi (sonu `-` ise hece devam eder).
- Çizgiler: ölçü, çift çizgi, tekrar başı/sonu, bitiş.

### 4.4 Ton ve partiler
- Yarım ton transpoze (±11), yeni tonun adını gösterir.
- Hazır partiler: Konser (Do), **Si♭** (klarnet, trompet, soprano sax), **Mi♭** (alto sax), **Fa** (korno). Akor sembolleri de transpoze olur.
- Sol ve Fa anahtarı.

### 4.5 Çalma
- Seçilebilir enstrüman sesi, tempo, notaları ve akorları birlikte çalar, çalınan notayı vurgular.
- Seçili notadan başlayarak çalma. Metronom ve 1 ölçü sayma (yeni).
- iOS: ses ilk dokunuşta açılır; sessiz mod uyarısı.

### 4.6 Projeler ve klasörler
- **Her değişiklik otomatik kaydedilir** (kullanıcıya hiç sorulmaz), durum göstergesi "Kaydediliyor… / ✓ Kaydedildi".
- "Yeni" mevcut çalışmayı kaydedip yeni proje açar. Hiçbir şey kaybolmaz.
- Klasörler: **Çalışmalarım**, **Sesten Nota**, **Fotoğraftan Nota** + kullanıcı klasörleri (ör. "Düğün Repertuvarı"). Taşı, sil (onaylı), ara, kopyala.
- Çevrimdışı çalışır, internet gelince eşitler.

### 4.7 Dışa aktarma
- A4 **PDF** (sayfa kesimleri porte aralarından), **PNG** (WhatsApp için), **MusicXML** (Finale/Sibelius/MuseScore), **MIDI**.
- Paylaşma menüsü (Web Share API) ile doğrudan WhatsApp'a gönderme.

## 5. Sesten nota (yeniden, profesyonel)

- Kaynak: **canlı mikrofon kaydı** (PWA'da getUserMedia) + ses/video dosyası (m4a, mp3, wav, mov/mp4). En fazla 2–5 dk.
- Seçenekler: tempo (otomatik/elle), usul, en kısa nota (on altılık/sekizlik), yazım oktavı (otomatik / duyulduğu gibi / +1 oktav erkek vokal / −1).
- İşlem hattı:
  1. Basic Pitch ile nota olayları (başlangıç, bitiş, perde).
  2. **Akort kayması takibi** (şarkıcı yavaşça tizleşir/pesleşir): notaların sent sapmasının yerel dairesel ortalaması, kesintisiz izlenmeli. Aksi halde parçanın ikinci yarısı yarım ton kayar.
  3. **Vibrato ve kayarak girişler** tek nota sayılır; 90 ms altı, sonraki notaya bitişik, ±2 yarım ton içindeki parçacıklar sonraki notaya katılır.
  4. **Tempo:** notalar arası sürelerin en basit nota değerlerine oturduğu tempo (noktalı/garip değerlere ceza). Sonuçta "Tempo ½ / ×2" düğmeleri.
  5. **İcracıyı takip eden ritim ızgarası:** son ~12 notaya doğrusal uydurma ile ızgara sürekli yeniden ayarlanır; küçük kaymalar birikmez.
  6. **Ölçü başı tespiti:** uzun notaları güçlü vuruşlara oturtan kaydırma; sonuçta "◀ Ölçü başı ▶" düğmeleri.
  7. Ton tespiti (Krumhansl profilleri), tona göre doğru diyez/bemol yazımı, ölçü içi değiştirici takibi.
  8. Son nota ölçü sonuna uzatılır; ölçüyü aşan notalar bağla bölünür.
- Sonuç ayrı proje olarak "Sesten Nota" klasörüne; yeniden ayar aynı projeyi günceller.
- **Test:** sentetik "insan sesi" kayıtları üret (vibrato ±0,6 yarım ton, kayarak giriş, +35 sent akort, zamanla kayma, nefes araları, ±25 ms ritim oynaması, gürültü, erkek sesi). Hedef: perde ≥ %97, ritim ≥ %95. Gerçek kullanıcı kayıtlarıyla da regresyon testi.

## 6. Fotoğraftan nota

- Galeriden çoklu sayfa seçimi veya kamera. HEIC → JPEG dönüştür.
- Sayfa: bütün görüntü + **porte aralarındaki boşluklardan kesilmiş** yüksek çözünürlüklü şeritler (yatay mürekkep yoğunluğu izdüşümü).
- Sunucu fonksiyonu Claude API'ye görselleri ve sıkı bir JSON şeması gönderir: başlık, besteci, ton, usul, tempo, anahtar, ölçüler (başlangıç/bitiş çizgisi, notalar: perde "F#4" biçiminde **duyulduğu gibi**, süre w/h/q/e/s/t + nokta, bağ, akor, söz), emin olunamayan yerler.
- İstemci: JSON doğrulama, perdeleri tona ve ölçü içi değiştiricilere göre yazma, **süresi tutmayan ölçüleri listeleme**.
- İlk sürüm: ana melodi (en üst porte). Sonra: piyano (iki porte), çok ses.
- İleride alternatif: Audiveris (açık kaynak OMR) sunucuda.

## 7. Yeni profesyonel özellikler (öncelik sırasıyla)

1. **Triole** (ve genel tuplet) girişi ve çizimi.
2. Yinele (redo), ölçü kopyala/yapıştır/sil, çoklu seçim.
3. Volta (1., 2. son), D.C./D.S./Coda, dinamikler, artikülasyonlar.
4. İki porte (piyano) ve çok ses.
5. **Türk müziği koma işaretleri** (isteğe bağlı nota sistemi: AEU), makam aralıklarıyla çalma.
6. Söz kütüphanesiyle bağlantı (kullanıcının "Söz Trafiği" sayfasıyla aynı mantık), set listesi PDF'i.

## 8. Kalite kuralları

- Her özellik için birim test; nota girişi, ölçüleme, transpoze, MusicXML gidiş-dönüş (yaz → oku → aynı model) testleri zorunlu.
- Playwright ile iPhone görünümünde (430×932) uçtan uca senaryolar: imleçle 8 ölçü yazma, sesten nota, PDF çıktısı.
- 200 ölçülük eserde yazma gecikmesi < 50 ms (gerekirse yalnız değişen satırı yeniden çiz).
- Erişilebilirlik: görünür odak, ekran okuyucu etiketleri, renk dışında da durum göstergesi.
- Hiçbir veri sessizce kaybolmaz: kaydetme hatası kullanıcıya gösterilir, yerel kopya tutulur.

## 9. Bilinen tuzaklar

- iOS Safari: ses bağlamı yalnız dokunuşla açılır; sessiz anahtar Web Audio'yu susturabilir.
- iOS fotoğrafları HEIC olabilir; m4a/mov çözme her tarayıcıda aynı değil.
- IndexedDB tarayıcı tarafından silinebilir → `persist()` + bulut eşitleme.
- Web MIDI iOS Safari'de yok (MIDI klavye girişi yalnız masaüstü).
- Claude API anahtarı yalnız sunucu fonksiyonunda; istemciye asla gömülmez. İstek başına boyut ve oran sınırı koy.

## 10. Çalışma sırası

1. **İskelet:** Vite + TS + PWA, Verovio çizimi, veri modeli, otomatik kayıt (IndexedDB).
2. **Nota girişi:** imleç, klavye kısayolları, ekran klavyesi, ölçü ekleme/esin yerine yazma, geri al/yinele.
3. **Görünüm:** sabit ölçü sayılı eşit genişlikli satırlar, tema.
4. **Çalma ve dışa aktarma:** Tone.js, PDF/PNG/MusicXML/MIDI, paylaşma.
5. **Projeler ve klasörler**, sonra bulut girişi ve eşitleme.
6. **Sesten nota** (dosya + mikrofon) ve test kümesi.
7. **Fotoğraftan nota** (sunucu fonksiyonu).
8. Triole, volta, piyano portesi, koma işaretleri.

Her adım sonunda: testler geçsin, telefonda denenebilir bir önizleme yayını olsun, kısa Türkçe değişiklik notu yazılsın.

## 11. İlk mesaj (Claude Code'a yapıştır)

> Bu depoda yukarıdaki tarife göre "Nota Defteri" PWA'sını kuracağız. Önce tarifi oku, belirsiz gördüğün noktaları ve teknoloji seçimlerinde önerdiğin değişiklikleri kısaca listele. Sonra **1. adımı** (iskelet: Vite + TypeScript + PWA, Verovio ile örnek bir melodiyi çizme, veri modeli, IndexedDB otomatik kayıt) uygula, testleri yaz ve çalıştır, telefonda açabileceğim bir önizleme yayını hazırla. Arayüz dili Türkçe.
