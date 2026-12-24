# Nota Defteri (PWA)

Telefonda (iPhone öncelikli) profesyonel nota yazım programı. Tarif: [`CLAUDE.md`](CLAUDE.md).
Bu klasör, depodaki tanıtım sitesinden bağımsızdır.

## Komutlar

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # birim testleri (Vitest)
npm run e2e        # uçtan uca testler, iPhone görünümü 430×932 (Playwright)
npm run build      # tür denetimi + üretim derlemesi → dist/
node scripts/make-icons.mjs   # public/icon.svg'den PNG simgeleri
./scripts/yayinla.sh         # derleyip sitenin /nota/ klasörüne koyar (GitHub Pages)
```

## Yapı

```
src/model/      Veri modeli (tick tabanlı süreler, perde/ton, usul, ölçüle, geri al/yinele)
src/render/     Model → MEI → Verovio SVG (Web Worker içinde)
src/storage/    IndexedDB (Dexie) deposu ve otomatik kayıt
src/ui/         React arayüzü (Türkçe)
tests/unit/     Vitest
tests/e2e/      Playwright
```

### Önemli kararlar

- **Süre birimi:** birlik = 1920 tick (dörtlük = 480, MIDI 480 PPQ). 2, 3 ve 5'e bölünür; triole/beşleme tam sayı kalır.
- **Model:** eser → porte → ses → ölçü içeriği → olay. Ölçü çizgileri gibi tüm portelerde ortak bilgiler `project.measures` içinde.
- **Perde yazımı** modelde duyulduğu gibi (harf + oktav + değiştirici); armatür ve ölçü içi değiştirici gösterimi çizimde hesaplanır.
- **Satır kesimi:** her N ölçüde MEI `<sb/>`; sayfa genişliği kapsayıcıya eşit, porte taşmaz.
- **Verovio** ≈8 MB (WASM gömülü) → Web Worker'da; Worker açılamazsa (bazı iOS/kum havuzu ortamları) ana iş parçacığında çizer. Kullanılan kopya ilk kullanımda çevrimdışı önbelleğe alınır.
- **Nota girişi** `src/model/edit.ts` (saf fonksiyonlar): üzerine yazma, ölçü taşmasında bağla bölme, esleri usule göre yeniden bölme, anlamsız bağları temizleme.
- **Otomatik kayıt:** 400 ms bekleyip yazar; sayfa gizlenince hemen yazar; hata olursa gösterir ve localStorage'a yedekler.

## Değişiklik notları

### 1. adım — İskelet
- Vite + TypeScript + React + PWA (manifest, simgeler, hizmet çalışanı, `base: './'` ile her alt adreste çalışır).
- Veri modeli, 21 ton, 12 usul (aksak gruplamalar dahil), eslerle dolu boş ölçüler, “ölçüle” (taşan notayı bağla böler).
- Verovio ile örnek ezgi: akor sembolü, söz, bağ, kiriş, değiştirici; açık/koyu tema; satırda 2–8 ölçü.
- IndexedDB'ye otomatik kayıt, sistem klasörleri (Çalışmalarım, Sesten Nota, Fotoğraftan Nota), “Yeni”, eser listesi, geri al/yinele.
- 38 birim + 4 uçtan uca test.

### 2. adım — Nota girişi
- Porteye dokununca kırmızı yarı saydam imleç; dokunulan yükseklik perde. Notaya dokununca seçilir (kırmızı).
- Kısayollar: ▲▼ perde (⇧ oktav), ◀▶ konum (sonda yeni ölçü), Enter yaz, 1–6 süre (1 dörtlük, 2 ikilik, 3 birlik, 4 sekizlik, 5 on altılık, 6 otuz ikilik), `.` nokta, `0` es, A–G en yakın oktavda yaz, `+ - =` diyez/bemol/natürel (az önce yazılan ya da seçili notaya), ⌫ sil, ⌘Z / ⇧⌘Z, Esc.
- Ekran klavyesi (44 px+ hedefler): süreler, Do–Si + ⏎ Yaz, ♯ ♭ ♮, oktav, bağ, sil, geri al, ◀▲▼▶, ölçü ekle, çizgiler (ölçü, çift, tekrar başı/sonu, bitiş), ölçüle.
- Seçili notaya akor sembolü ve söz hecesi.
- “Çizim motoru yüklenemedi” hatası için yedek yol: Worker açılamazsa ana iş parçacığında çizim; hata olursa ayrıntı ve “Yeniden dene”.
- 62 birim + 8 uçtan uca test (imleçle 8 ölçü yazma dahil).

### 3. adım — Görünüm
- Her satır ayrı çizilir: satırda sabit ölçü sayısı (2–8), ölçüler eşit genişlikte (süreyle doğru orantılı aralık), son satır görünmez ölçülerle tamamlanır.
- Kalabalık satır yalnız kendisi küçülür (en kalabalık ölçünün gereksinimine göre); ölçü sayısı değişmez. Okunabilirlik için alt sınır var.
- Değişmeyen satırlar önbellekten gelir: 200 ölçülük eserde bir nota değişince yeniden çizim ≈11 ms (tüm eser ≈190 ms).
- Satır sonuna taşan bağ, satır sonuna kadar çizilir.
- Tema düğmesi: sistem / açık / koyu (cihazda hatırlanır).
- Not: telefonda sözü yoğun eserlerde satırda 2–3 ölçü daha rahat okunur.

### 4. adım — Çalma ve dışa aktarma
- **Çal / Dur** (Boşluk tuşu da): seçili ya da imleçteki yerden başlar; çalınan nota mavi yanar ve ekran onu izler.
- Çalgı sesi: piyano, klavye, yaylılar, flüt, klarnet, alto sax. Akorlar piyanoyla eşlik eder. Metronom ve "1 ölçü say" ayarları hatırlanır. Tekrar işaretleri çalarken açılır, bağlı notalar tek nota çalar.
- Tone.js yerine kendi küçük Web Audio örnekleyicimiz kullanıldı: ~6 KB, iOS'ta sessiz anahtarı aşmak için `audioSession` ayarı. Ses dosyaları ilk çalmada iner, sonra çevrimdışı çalışır.
- **Transpoze** ±½ ton (geri alınabilir; tonun yazımı en az değiştiricili komşu tona göre seçilir, akorlar da kayar).
- **Parti** görünümü: Konser, Si♭, Mi♭, Fa. Parti yalnız gösterim ve dışa aktarmadır, eserin kendisi değişmez.
- **Paylaş / Dışa aktar**: A4 PDF, PNG (WhatsApp), MusicXML 4.0, MIDI. iPhone'da paylaşma menüsü açılır, başka yerlerde dosya iner. **MusicXML aç** ile Finale/MuseScore dosyası yeni eser olarak içe alınır (ilk parti, ilk ses).
- Çalgı sesleri: FluidR3_GM SoundFont (Frank Wen), **CC BY 3.0**; `gleitz/midi-js-soundfonts` derlemesinden.

### 5. adım — Eserler, klasörler, bulut eşitleme
- Üst çubuktaki **📁 Eserler** paneli: Çalışmalarım, Sesten Nota, Fotoğraftan Nota ve kendi klasörleriniz ("＋ Klasör").
- Her eserde **⋯**: başka klasöre taşı, kopyala, sil. Silinen eser **Çöp kutusu**na gider ve 30 gün içinde geri alınabilir. Klasör silinince içindeki eserler Çalışmalarım'a taşınır, hiçbiri silinmez.
- **Arama**: ad, besteci ve **sözlerde** arar; Türkçe harf farkını önemsemez ("aksam ustune" ile "akşam üstüne" bulunur).
- **Bulut eşitleme** (isteğe bağlı, Supabase): `supabase/kurulum.sql` bir kez çalıştırılır. Panelde adres ve herkese açık (anon) anahtar girilir, sonra e-postaya gelen 6 haneli kodla giriş yapılır (ana ekran uygulamasından çıkmadan).
  - Uygulama çevrimdışı çalışır. İnternet gelince, uygulama öne gelince ve her değişiklikten birkaç saniye sonra eşitlenir.
  - Aynı eser iki cihazda birden değişirse hiçbiri kaybolmaz: yeni olan asıl kalır, öbürü "(bu cihazdaki sürüm)" adlı bir kopya olarak eklenir.
  - Sunucu yalnız daha yeni sürümü kabul eder. Satır güvenliği (RLS) ile herkes yalnız kendi verisini görür. Tek seferde en fazla 50 kayıt, kayıt başına en fazla 2 MB.

### 6. adım — Sesten nota
- Üst çubukta **🎤**: mikrofondan kayıt ya da ses/video dosyası (m4a, mp3, wav, mov, mp4), en fazla 5 dakika.
- Seçenekler: tempo (otomatik ya da elle), usul, en kısa nota (on altılık/sekizlik), yazım oktavı (otomatik / duyulduğu gibi / +1 oktav erkek vokal / −1).
- Sonuç "Sesten Nota" klasörüne yeni eser olarak kaydedilir. Eserin üstündeki şeritle **Tempo ½ / ×2**, **◀ Ölçü başı ▶**, en kısa nota, oktav ve ton değiştirilebilir. Bu yeniden ayar kaydı tekrar çözümlemeden aynı eseri günceller ve geri alınabilir.
- **Teknoloji değişikliği:** tarifteki Basic Pitch (TF.js) yerine kendi perde izleyicimiz kullanıldı (önce YIN; sonra baskın ezgi izleyiciyle değişti, aşağıya bakın). Gerekçe: tek sesli şarkıda kesintisiz perde eğrisi akort kayması takibi için gerekli. Ayrıca ~3 MB model indirmesi gerekmiyor, telefonda hızlı çalışıyor ve testler kesin sonuç veriyor. Çok sesli kayıtlar için Basic Pitch ileride eklenebilir.
- İşlem hattı (`src/audio/`), ayrı iş parçacığında çalışır:
  - YIN ile 10 ms'de bir perde; oktav sıçramaları düzeltilir.
  - Notalara ayırma: 0,75 yarım ton eşik, 60 ms süreklilik; aynı perdedeki tekrarlar ses düzeyi çukurlarından ayrılır.
  - **Akort kayması**: nota merkezlerinin yerel dairesel ortalaması, açılarak kesintisiz izlenir.
  - **Vibrato/kayarak giriş**: 90 ms altı, bitişik, ±2 yarım ton içindeki parçacıklar sonraki notaya katılır.
  - **Tempo**: süreleri en basit değerlere oturtan tempo; noktalı ve garip değerler cezalı.
  - **İcracıyı izleyen ızgara**: son 12 notaya doğrusal uydurma.
  - **Ölçü başı**: uzun notaları güçlü vuruşlara oturtan kaydırma.
  - **Ton**: Krumhansl profilleri; tona göre diyez/bemol yazımı (minörde yeden diyezli).
  - Son nota ölçü sonuna uzatılır; ölçüyü aşan notalar bağla bölünür.
- **Test kümesi** (`tests/unit/ses/synth.ts`): sentetik erkek sesi. Vibrato ±0,6 yarım ton, kayarak giriş, +35 sent akort ve +55 sent kayma, nefes araları, ±25 ms ritim oynaması, %4 tempo kayması, gürültü; 4 ezgi × 3 tohum.
  - Sonuç: **perde %100, ritim %97** (hedef %97 / %95).
  - Ayrıca bir yarım tonu aşan kayma, gürültü ile yavaşlayan icra ve öncüllü ezgide ölçü başı test ediliyor. Uçtan uca: dosyadan ve sahte mikrofondan kayıt.

### Sesten nota — iyileştirme (8. adımdan sonra)
- **Perde izleyici yenilendi** (`src/audio/melody.ts`): YIN yerine *baskın ezgi* izleyici (Melodia yaklaşımı).
  - 64 ms'lik spektrumda tepeler bulunur; her tepe, alt harmonik olduğu perdelere oy verir (harmonik toplama, 10 harmonik).
  - Her çerçevede en belirgin 6 aday çıkar. **Viterbi** ile hem belirgin hem kesintisiz yol seçilir; perdesiz durum da yolda yer alır. Böylece eşlik akorlarına, basa ya da davula atlanmaz.
  - **Alt harmonik denetimi:** temel frekansı zayıf seste (pes erkek, telefon mikrofonu, yankı) 2F ve 3F hataları düzeltilir.
- **Sızıntı ayıklama:** nefes aralarına sızan kısa eşlik sesleri ve ezgi yolunun dışında kalan kısa notalar atılır. Üstten çarpmalar (süsleme) asıl notaya katılır.
- **Ritim çözümü yenilendi** (`trackGrid`): nota nota "yerel tempo × ölçü içi konum" üzerinde küresel Viterbi.
  - Maliyetin parçaları: zaman uyumu, tempo değişimi, zayıf zamanlar, senkop ve süre basitliği.
  - Rubato ve hızlanmalar adım adım izlenir. Tek bir yanlış nota sonraki ölçüleri kaydırmaz.
  - Ölçü başı aynı çözümden gelir. Tempo, yarısı ve iki katıyla karşılaştırılarak seçilir: 3/4 valsin yarı tempoda yazılması önlenir.
- **Zor test kümesi** (`tests/unit/ses-zor.test.ts`): 9 koşul × 8 ezgi × 2 tohum = 144 kayıt.
  - Koşullar: yankı, eşlik (akor + bas + davul), güçlü eşlik, zayıf temel frekans, ünsüz + süsleme, rubato, kadın sesi, hepsi birden.
  - Yeni ezgiler: aksak 9/8, 6/8, hızlı on altılıklar, tekrar eden heceler.
  - Konum doğruluğu (doğru perde doğru ölçü yerinde), önce → sonra:

    | Koşul | Önce | Sonra |
    |---|---|---|
    | temel | %94 | %100 |
    | yankı | %86 | %100 |
    | eşlik | %36 | %99 |
    | güçlü eşlik | %10 | %99 |
    | zayıf temel | %94 | %100 |
    | ünsüz + süsleme | %50 | %96 |
    | rubato | %47 | %100 |
    | kadın sesi | %99 | %100 |
    | hepsi birden | %21 | %94 |

  - Genel: nota dizisi %99, süre %96, konum %99. Eski küme: perde %100, ritim %98.
- **Bilinen sınırlar:**
  - Parça boyunca yarım tona yaklaşan akort kayması (ör. +90 sent) gerçekten belirsizdir; her şey bir yarım ton kaymış yazılabilir. Ton seçiciyle düzeltilir.
  - Çok sesli yazım (akorlar) yapılmaz; yalnız ezgi çıkarılır.
  - Hız: masaüstünde 2 dakikalık kayıt ~2,5 s'de çözülür; telefonda birkaç kat uzun sürer (ilerleme çubuğu görünür).

### 7. adım — Fotoğraftan nota
- Üst çubukta **📷**: kamerayla çekim ya da galeriden en fazla 8 sayfa (HEIC dahil; Safari JPEG'e çevirir).
- Her sayfa için bütün görüntü (1600 px) ve **porte aralarındaki boşluklardan kesilmiş şeritler** (yatay mürekkep izdüşümü) gönderilir.
- Sunucu fonksiyonu (`sunucu/fotograf.ts`, Vercel girişi `api/fotograftan-nota.ts`) görüntüleri sıkı bir JSON şemasıyla Claude'a yollar. Dönen alanlar: başlık, besteci, ton, usul, tempo, anahtar, ölçüler (duyulduğu gibi perde, süre, nokta, bağ, triole, akor, söz, çizgiler) ve emin olunamayan yerler.
- İstemci sonucu doğrular, notaları tona göre yazar ve eseri "Fotoğraftan Nota" klasörüne kaydeder.
  - **Süresi tutmayan ölçüler** ve emin olunamayan yerler eserin üstünde listelenir; her satır o ölçüye götürür.
  - Kısa ölçüler eksik kalan süre kadar esle tamamlanır.
- **Güvenlik ve sınırlar:**
  - API anahtarı yalnız sunucuda durur ve hiçbir yanıtta görünmez.
  - **Her sayfa ayrı istekle gider.** Bir istek en fazla 12 görüntü ve ~3 MB'tır (Vercel'in 4,5 MB gövde sınırının altında). Sayfa büyükse çözünürlük kendiliğinden düşürülür. Sonuçlar tek esere birleştirilir.
  - Sınır var: IP başına 10 dakikada 6 istek, günde toplam 300 istek. Sınırlar ortam değişkenleriyle ayarlanır.
  - İsteğe bağlı erişim kodu tanımlanabilir; izinli kaynaklar (CORS) listelenebilir.
  - Model reddederse ya da çıktı yarım kalırsa Türkçe hata gösterilir. Ret durumunda sunucu tarafı yedek model otomatik devreye girer.
- **Yayın (Vercel):**
  1. Depoyu Vercel'e bağlayın, kök klasör `nota-defteri`.
  2. Ortam değişkenleri:
     - `ANTHROPIC_API_KEY` (zorunlu)
     - `NOTA_ERISIM_KODU` (önerilir)
     - `NOTA_IZINLI_KAYNAKLAR` (ör. `https://erenyildirim112-dev.github.io`)
     - `NOTA_IP_SINIRI`, `NOTA_GUNLUK_SINIR` (isteğe bağlı)
  3. GitHub Pages önizlemesinden kullanmak için 📷 → "Sunucu ayarı"na Vercel adresini (`https://…vercel.app/api/fotograftan-nota`) ve erişim kodunu girin.
  - Netlify'ın eşzamanlı fonksiyon süresi (10–26 sn) yoğun bir sayfanın okunması için kısa; bu yüzden Vercel (300 sn) seçildi.
- Testler:
  - Birim: şema doğrulama, sayfaların birleştirilmesi, perde yazımı, triole/bağ/akor/söz, eksik ölçü listesi, şerit bulma, sunucu kontrolleri (yöntem, boyut, oran, erişim kodu, CORS, anahtar sızmaması).
  - Uçtan uca: ekran görüntüsünü fotoğraf olarak yükleyip sahte sunucuyla eser oluşturma ve hata gösterimi.

### 8. adım — Triole, volta, işaretler, piyano portesi, koma
- **Triole:** ekran klavyesinde **³**, klavyede **T**. Açıkken yazılan ilk nota üç notalık bir grup açar (ör. sekizlik triole bir dörtlük yer kaplar). Sonraki notalar grubun yerlerini doldurur, ölçü hep tam kalır.
  - Gruptaki bir nota silinirse grup bozulmaz, yerine es gelir.
  - Grubun üzerine düz nota yazılırsa grup ese döner.
  - Ölçüye sığmayan triole yazılmaz.
- **İşaret** paneli işareti seçili olaya koyar; seçili olay yoksa az önce yazılana, o da yoksa imlecin üstündekine. Aynı düğmeye ikinci kez basmak işareti kaldırır.
  - **Artikülasyon:** staccato, tenuto, aksan, marcato, fermata. Esin üstüne yalnız fermata konur.
  - **Dinamik:** pp…ff, sfz, fp, cresc., dim.
  - **Ölçü işaretleri:** 1. ve 2. son (volta), Segno, Coda; ölçü sonuna D.C., D.C. al Fine, D.C. al Coda, D.S. (al Fine / al Coda), Fine, To Coda.
- **Çalma bunlara uyar:**
  - Volta: 1. geçişte 1. son, 2. geçişte 2. son çalınır.
  - D.C./D.S. dönüşünde tekrarlar yapılmaz ve son volta çalınır. "al Fine" Fine'da biter; "al Coda" To Coda'dan Coda'ya atlar.
  - Dinamikler sesin gücünü değiştirir. Staccato kısa, aksan ve marcato vurgulu çalınır. Fermatalı nota iki kat uzar.
- **Piyano (iki porte):** Eser ayarları → Düzen → Piyano. Sağ el Sol anahtarında, sol el Fa anahtarında.
  - Hangi porteye dokunursanız oraya yazılır; klavyedeki "Sağ el / Sol el" düğmeleriyle de geçilir.
  - Ölçü ekleme, ölçüle, transpoze, çalma, PDF ve MusicXML iki porteye birlikte uygulanır.
  - Tek porteye dönerken sol elde nota varsa onay istenir; geri al ile geri gelir.
- **Türk müziği koma işaretleri (AEU):** Eser ayarları → Nota sistemi → Türk müziği. Klavyeye koma satırı gelir: koma, bakiye, küçük mücennep, büyük mücennep (diyez ve bemol).
  - İşaret seçili ya da az önce yazılan notaya konur. Hiçbiri yoksa sonraki yazılacak notaya geçer.
  - Çalma 53 eşit bölümlü oktavla yapılır (1 koma ≈ 22,6 sent; tam ses 9 koma). MIDI'de koma perdeleri en yakın yarım sese yuvarlanır.
  - MusicXML'de koma işaretleri SMuFL adlarıyla yazılır (MuseScore bunları tanır) ve geri okunur.
  - Transpozede koma işareti en yakın AEU işaretine çevrilir (ör. Si koma bemol + tam ses = Do bakiye diyez).
- **Henüz olmayanlar (sonraki adıma):**
  - Aynı portede iki ses (ör. sağ elde iki bağımsız ses).
  - Makam armatürleri: koma işaretleri şimdilik notanın yanına yazılıyor.
  - Çatal crescendo/diminuendo: şimdilik yazıyla ("cresc.", "dim.").
- Testler:
  - Birim: triole yazma/silme/ölçüleme, işaretler, çalma sırası (volta, D.C. al Fine, D.S. al Coda, dönüşte tekrar yapılmaması), dinamik/staccato/fermata çalımı, koma perdeleri ve transpozesi, iki porte, Verovio çizimi.
  - MusicXML gidiş-dönüş: iki porte + tüm işaretler + koma aynı modele döner.
  - Uçtan uca (iPhone görünümü): triole + işaretler + kayıt/yeniden açma; piyano portesinde sol ele yazma + koma.
