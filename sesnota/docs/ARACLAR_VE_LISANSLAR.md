# Araç seçimi ve lisanslar

Bu belge 2026 Aralık itibarıyla PyPI meta verilerine, paketlerin kaynak koduna ve proje
sayfalarına dayanır. **Hukuki danışmanlık değildir.** Ticari bir ürün çıkarmadan önce son
sürümlerin lisanslarını yeniden okuyun ve gerekirse bir hukukçuya danışın.

## Her aşamada seçilen araç ve gerekçesi

### 1. Parçalara ayırma: Demucs 4.1 (htdemucs)

- **Neden:** Açık kaynak ayırıcılar arasında kalite ölçütü hâlâ odur. Dört parça verir (vokal,
  davul, bas, diğer); `htdemucs_6s` ile gitar ve piyano da ayrılır. Python API'si (`demucs.api.Separator`)
  ilerleme bildirimi (`callback`) verir; ilerleme çubuğu buna bağlanır.
- **Durum:** Meta'nın deposu 2025'te arşivlendi. Bakım, özgün yazarın çatalında
  (`adefossez/demucs`) sürüyor; 4.1.0 bu çataldan, Python ≥3.10 ve torch ≥2.1 ister.
- **Seçenekler:** `htdemucs_ft` (daha temiz, 4 kat yavaş), `--ayirma yok` (tek çalgılı kayıtta
  daha iyi sonuç verir: ayırma sızıntısı olmaz).
- **Alternatif yuvası:** `separation/` — örneğin bir bulut ayırma API'si ya da başka bir ayırıcı
  aynı arayüzle eklenir.

### 2. Melodik nota tanıma: Basic Pitch 0.4 (varsayılan), MuScriptor 0.4 (isteğe bağlı)

- **Basic Pitch — neden varsayılan:** Apache-2.0, **model ağırlıkları dahil**. Paketle gelir,
  indirme istemez. Hafiftir (bu ortamda CPU'da 16 sn'lik üç parça, analiz ve notasyonla birlikte ~5 sn) ve çalgıdan bağımsızdır. Ayrılmış
  her parçaya ayrı ön ayarla (perde aralığı, eşikler) uygulanır. Bas ve vokalde tek sesli
  temizleme yapılır: aynı anda başlayan notalardan biri tutulur, sürmekte olan pes notanın
  oktav/on ikili hayaletleri atılır.
- **MuScriptor — neden isteğe bağlı:** Ölçümlerde açık ara daha iyidir (yayımlanan onset F1:
  large 60,4; YourMT3+ 32,5). Çalgıları kendisi ayırır ve davulu da yazar. Ama **ağırlıkları
  CC BY-NC 4.0**'dır (ticari kullanım yok) ve Hugging Face'te lisans onayıyla dağıtılır. Bu yüzden
  bağdaştırıcı `allow_noncommercial=True` verilmeden çalışmaz.
- **Neden ikisi birden:** Ticari kullanım için Basic Pitch, kişisel ya da araştırma kullanımında
  en iyi kalite için MuScriptor (`--tanima muscriptor --muscriptor-ticari-degil --ayirma yok`).

### 3. Davul: DrumScript 0.4

- **Neden:** Apache-2.0. Makine öğrenmesi modeli yoktur (vuruş başı bulma ve öznitelik tabanlı
  sınıflandırma); bu yüzden model lisansı sorunu da yoktur. Doğrudan MIDI ve MusicXML üretir.
  Davul parçası Demucs'tan geldiği için `full_song=False` ile çağrılır.
- **Dikkat:** torch'u `<2.9` sürümüne sabitler; bu yüzden ayrı bir ektir (`.[davul]`). Kuruluysa
  hat kullanır, değilse davul aşaması bir uyarıyla atlanır. Bağdaştırıcı, DrumScript'in bazen
  çift yazdığı vuruşları ayıklar.

### 4. Akor tanıma: gömülü şablon tanıyıcı (varsayılan), libretta (isteğe bağlı)

- **Gömülü "Chordify benzeri" tanıyıcı (`sablon`):** Harmonik bileşen ayrılır (HPSS), sonra
  CQT kromagramı çıkarılır ve vuruşlara eşlenir. Her vuruş majör/minör/7/m7 şablonlarıyla ve
  "akor yok" sınıfıyla karşılaştırılır. Sonuç Viterbi ile yumuşatılır, böylece akor her vuruşta
  titremez. Yalnız librosa kullanır (ISC); ek model ve lisans yükü yoktur.
- **libretta (`libretta`):** MIT. PyPI'de var (0.1.2) ama genç bir paket. Akor modülü vuruş
  başına basit şablon eşleme yapar; yumuşatma ve "akor yok" sınıfı yoktur. Bağdaştırıcısı hazır.
  Temel bağımlılıkları arasında torch ve matplotlib vardır; `transcribe` eki ise basic-pitch'i
  `==0.3.3` sürümüne sabitler. Bu yüzden varsayılan yapılmadı.
- **Kalite yükseltmesi için aday:** `lv-chordia` (MIT, ISMIR 2019 geniş akor sözlüğü modeli).
  `madmom`'un akor modelleri CC BY-NC-SA'dır (ticari değil). Chordino/NNLS ise GPL'dir.

### 5. Notasyon ve PDF: pretty_midi + music21 → MuseScore

- **pretty_midi (MIT):** Partileri saniye cinsinden MIDI'ye yazar. `eser.mid` kayıtla hizalı kalır.
- **music21 (BSD-3):** MIDI'yi nicemler, ölçülere böler, anahtar seçer, akor sembollerini ekler ve
  MusicXML yazar. MusicXML, bütün nota yazılımlarının (MuseScore, Finale, Sibelius, Dorico)
  okuduğu ortak, **düzenlenebilir** biçimdir.
- **MuseScore (GPL-3.0):** PDF için en iyi açık kaynak dizgi motorudur. Kod ile bağlanmaz,
  **ayrı bir süreç olarak** çağrılır (`mscore -o eser.pdf eser.musicxml`). Bu yüzden sesnota'nın
  lisansını etkilemez. Kurulu değilse PDF aşaması bir uyarıyla atlanır; MusicXML yine üretilir.

### Başvuru: audio2midi-python

`a2m` (MIT) adıyla PyPI'de yayımlanan proje, Demucs + Basic Pitch'i tek komutta birleştirir.
Mimari için başvuru alındı; doğrudan bağımlılık yapılmadı. Nedenleri: notasyon, akor ve
davul aşamaları yok; Python <3.12 ister.

## Lisans tablosu

| Bileşen | Kod lisansı | Model / veri | Ticari kullanım | Nasıl kullanılıyor |
|---|---|---|---|---|
| Demucs 4.1 | MIT | htdemucs ağırlıkları: **açık bir lisans metni yok**; eğitimde araştırma amaçlı MUSDB18 de kullanıldı | **Belirsiz** — aşağıya bakın | Python kütüphanesi |
| Basic Pitch 0.4 | Apache-2.0 | Ağırlıklar pakette, Apache-2.0 | Evet | Python kütüphanesi |
| ONNX Runtime | MIT | — | Evet | Basic Pitch modelini çalıştırır |
| MuScriptor 0.4 | MIT | **CC BY-NC 4.0** | **Hayır** | İsteğe bağlı ek, onay kilidiyle |
| DrumScript 0.4 | Apache-2.0 | model yok | Evet | İsteğe bağlı ek |
| libretta 0.1 | MIT | model yok | Evet | İsteğe bağlı ek |
| librosa | ISC | — | Evet | Analiz, akor tanıma |
| music21 | BSD-3 | — | Evet | MusicXML |
| pretty_midi / mido | MIT | — | Evet | MIDI |
| PyTorch | BSD-3 | — | Evet | Demucs |
| FastAPI / Uvicorn | MIT / BSD-3 | — | Evet | Web |
| MuseScore 3/4 | GPL-3.0 | — | Evet (ayrı süreç olarak) | Komut satırı, alt süreç |
| ffmpeg | LGPL-2.1 (GPL derlemeleri de var) | — | Evet (ayrı program olarak) | Ses çözme |

### Demucs ağırlıkları hakkında

Demucs'un kodu MIT'tir; ancak önceden eğitilmiş ağırlıklar için ayrı ve açık bir lisans metni
yayımlanmamıştır. Hugging Face'teki model sayfasının "mit" etiketi tartışma konusudur. Eğitim
verisinin bir bölümü (MUSDB18) yalnız araştırma amaçlıdır. Ticari üründe seçenekler:

1. Meta / yazarla açık yazılı izin ya da lisans netleşmesi,
2. ticari kullanıma açık veriyle kendi Demucs modelini eğitmek (kod MIT, eğitim betikleri açık),
3. lisansı açık bir ticari ayırma hizmeti ya da modeli kullanmak (`separation/` altına yeni bir
   bağdaştırıcı),
4. ayırmasız çalışmak (`--ayirma yok`): tek çalgılı kayıtlarda kalite zaten daha iyidir.

## Ticari kullanım denetim listesi

- [ ] `muscriptor` eki kurulmadı ya da `allow_noncommercial` kapalı.
- [ ] Demucs ağırlıklarının durumu netleştirildi (yukarıdaki 4 yoldan biri).
- [ ] `madmom` ve diğer NC lisanslı modeller eklenmedi.
- [ ] MuseScore yalnız alt süreç olarak çağrılıyor; MuseScore kodu dağıtılan pakete gömülmedi.
  MuseScore'u kurulumla birlikte dağıtıyorsanız GPL kaynak kodu sunma yükümlülüğü doğar.
- [ ] ffmpeg'i siz dağıtıyorsanız LGPL derlemesi seçildi ve lisans metni eklendi.
- [ ] Bütün Apache-2.0 bileşenlerin NOTICE dosyaları dağıtıma kondu.
- [ ] Kullanıcıların yüklediği eserler için telif sorumluluğu kullanım koşullarında yazıldı
  (transkripsiyon da bir çoğaltmadır).
- [ ] sesnota'nın kendi lisansı seçildi. `pyproject.toml`'da henüz lisans alanı yok; tablodaki
  bağımlılıkların hepsi MIT veya Apache-2.0 ile uyumludur.

## Kaynaklar

- Demucs (bakımlı çatal): https://github.com/adefossez/demucs — arşivlenen depo: https://github.com/facebookresearch/demucs
- Demucs ağırlık lisansı tartışması: https://huggingface.co/adefossez/HTDemucs/discussions/1
- Basic Pitch: https://github.com/spotify/basic-pitch
- MuScriptor makalesi: https://huggingface.co/papers/2607.08168 — model kartı: https://huggingface.co/MuScriptor/muscriptor-large
- DrumScript: https://drumscript.github.io/DrumScript/
- libretta: https://pypi.org/project/libretta/
- audio2midi-python (a2m): https://pypi.org/project/a2m/
- lv-chordia: https://pypi.org/project/lv-chordia/ — autochord: https://pypi.org/project/autochord/
- music21: https://github.com/cuthbertLab/music21 — MuseScore: https://musescore.org
