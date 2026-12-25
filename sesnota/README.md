# sesnota — sesten notaya

Bir şarkıyı (MP3/WAV/FLAC/OGG/M4A) parçalarına ayırır (vokal, davul, bas, diğer), her parçanın
notalarını ve şarkının akorlarını çıkarır. Sonucu **düzenlenebilir MusicXML**, MIDI ve PDF olarak
verir. Komut satırından ya da tarayıcıdan (FastAPI) kullanılır.

```
MP3/WAV ─► analiz ─► Demucs ─► Basic Pitch ──┐
          (tempo,    (vokal,   (her melodik   ├─► MIDI + MusicXML ─► MuseScore ─► PDF
           vuruş)     bas,      parça)        │
                      diğer,   DrumScript ────┤
                      davul)   (davul)        │
                               akor tanıma ───┘
```

Her aşama ayrı ve değiştirilebilir bir modüldür. Ayrıntılar:
- [docs/MIMARI.md](docs/MIMARI.md): modül şeması, arayüzler, veri akışı, hata ve ilerleme tasarımı.
- [docs/ARACLAR_VE_LISANSLAR.md](docs/ARACLAR_VE_LISANSLAR.md): her aşamada hangi araç neden seçildi, lisanslar ve ticari kullanım.

## Kurulum

Gerekenler:
- **Python 3.10 ya da 3.11.** Basic Pitch 0.4, Linux'ta Python 3.12+ ile kurulmuyor. Bkz. [Bilinen sınırlar](#bilinen-sınırlar).
- **ffmpeg** (MP3/M4A okumak için).
- PDF için **MuseScore** 3 ya da 4.

```bash
# uv ile (önerilen; pyproject'teki TensorFlow dışlama ayarını uygular)
uv venv -p 3.11 && source .venv/bin/activate
uv pip install -e ".[dev]"

# Yalnız CPU'lu makinede torch'u küçük tutmak için önce CPU tekerini kurun:
uv pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
```

Düz `pip` ile de kurulur (`pip install -e ".[dev]"`). Ama Basic Pitch, Linux'ta TensorFlow'u da çeker:
birkaç yüz MB fazladan iner. sesnota modeli ONNX Runtime ile çalıştırır; TensorFlow gerekmez.

İsteğe bağlı araçlar:

| Ek | Ne kurar | Not |
|---|---|---|
| `.[davul]` | DrumScript | Davul notası. torch'u `<2.9` sürümüne sabitler. |
| `.[akor-libretta]` | libretta | Alternatif akor tanıyıcı (gömülü olan varsayılan). |
| `.[muscriptor]` | MuScriptor | Çok çalgılı tanıma. **Ağırlıkları ticari kullanıma kapalı** (CC BY-NC 4.0). |

MuseScore'u [musescore.org](https://musescore.org) adresinden ya da paket yöneticisinden kurun
(`apt install musescore3`, `brew install --cask musescore`). Bulunamazsa yolunu
`SESNOTA_MUSESCORE=/yol/mscore` ile ya da `--musescore` seçeneğiyle verin.

İlk çalıştırmada Demucs modeli (~80 MB) Hugging Face'ten ya da Meta'nın sunucusundan indirilir. İnternetsiz makinede
indirilmiş model klasörünü `--model-klasoru` ile gösterin.

## Kullanım

### Komut satırı

```bash
sesnota donustur sarki.mp3 -o cikti
sesnota donustur sarki.mp3 --model htdemucs_6s        # + gitar ve piyano parçaları
sesnota donustur piyano.wav --ayirma yok --davul yok  # tek çalgı: ayırmasız, daha temiz
sesnota donustur sarki.mp3 --triole --olcu 6/8 --baslik "Eser Adı"
sesnota donustur sarki.mp3 --akor libretta --pdf-yok
```

İlerleme her aşama için ayrı yazılır. Hata olursa hangi aşamada olduğu ve bir öneri gösterilir:

```
[#########...........]  44% ✓ Parçalara ayırma: drums, bass, other, vocals
[###############.....]  76% ✓ Nota tanıma: 312 nota
[#################...]  84% – Davul: kapalı
...
Hata (ayirma): Demucs modeli yüklenemedi: htdemucs (URLError: …)
Öneri: İlk çalıştırmada model Hugging Face'ten (ya da Meta'nın sunucusundan) iner; …
```

### Web arayüzü

```bash
sesnota sunucu                 # http://127.0.0.1:8000
sesnota sunucu --port 9000 --is-klasoru /veri/isler
```

Dosyayı yükleyin ve seçenekleri işaretleyin. İlerleme çubuğu ile aşama listesi canlı güncellenir.
İş bitince dosyaları indirirsiniz. API:

| Yöntem | Yol | Ne yapar |
|---|---|---|
| `POST` | `/api/isler` | `dosya` + `model`, `ayirma`, `davul`, `akor`, `pdf`, `baslik` → iş (202) |
| `GET` | `/api/isler/{id}` | `durum`, `ilerleme`, `asamalar`, `uyarilar`, `hata`, `dosyalar` |
| `GET` | `/api/isler/{id}/dosya/{anahtar}` | `musicxml`, `pdf`, `midi`, `midi:…`, `parca:vocals`, `notalar`, `ozet` |
| `GET` | `/api/durum` | sürüm, kuyruk, erişim kodu gerekli mi / doğru mu |

Varsayılan olarak yalnız 127.0.0.1'de dinler. İnternete açmak (bulut sunucusu) için ortam değişkenleri:

| Değişken | Varsayılan | Ne yapar |
|---|---|---|
| `SESNOTA_ERISIM_KODU` | (yok) | Verilirse her API isteği bu kodu ister: `X-Erisim-Kodu` başlığı ya da `?kod=` |
| `SESNOTA_IZINLI_KOKENLER` | `*` | Tarayıcıdan erişebilecek siteler (CORS), virgülle |
| `SESNOTA_SAATLIK_IS` | 6 | Bir IP adresinin saatte başlatabileceği iş |
| `SESNOTA_AZAMI_KUYRUK` | 3 | Sırada ve çalışan iş sınırı (aşılınca 429) |
| `SESNOTA_IS_OMRU_SAAT` | 6 | Biten işlerin dosyaları bu kadar saat sonra silinir |
| `SESNOTA_AZAMI_MB` | 200 | Yükleme boyutu sınırı |
| `SESNOTA_AZAMI_SURE_SN` | 900 | Kayıt süresi sınırı (15 dk) |
| `HOST`, `PORT` | 127.0.0.1, 8000 | `sesnota sunucu`'nun dinlediği adres |

Erişim kodu tam bir kimlik doğrulama değildir ama kişisel kullanımda sunucuyu yabancılara kapatır.
Buluta kurulum (ücretsiz GitHub Codespaces ya da Hugging Face) ve Nota Defteri bağlantısı:
**[BULUT.md](BULUT.md)**.

### Docker

```bash
docker build -t sesnota .
docker run -p 7860:7860 -e SESNOTA_ERISIM_KODU=gizli-kod sesnota     # http://localhost:7860
```

Kalıp yalnız CPU'ludur (torch CPU tekerleği), ffmpeg ve MuseScore 3 içerir, Demucs `htdemucs` modelini
derleme sırasında indirir. Derleme ayarları: `--build-arg PRELOAD_MODEL=htdemucs_ft`,
`--build-arg APT_PACKAGES="ffmpeg libsndfile1"` (MuseScore'suz, PDF'siz ve daha küçük).

### Kütüphane olarak

```python
from sesnota import Pipeline, PipelineConfig

cfg = PipelineConfig(separator_options={"model": "htdemucs_6s"}, title="Eser")
result = Pipeline(cfg).run("sarki.mp3", "cikti", on_progress=lambda e: print(f"{e.overall:.0%} {e.label}"))
print(result.files["musicxml"], result.warnings)
```

## Çıktılar

```
cikti/
├── eser.musicxml      düzenlenebilir nota: MuseScore, Finale, Sibelius, Dorico'da açın
├── eser.pdf           MuseScore ile basılmış nota
├── eser.mid           bütün partiler (davul dahil), kayıtla aynı zamanlama
├── midi/              her parti ayrı MIDI (vocals-vokal.mid, bass-bas.mid, drums-davul.mid …)
├── parcalar/          Demucs parçaları (vocals.wav, drums.wav, bass.wav, other.wav)
├── sonuc.json         tempo, ölçü, partiler, akorlar (zaman + sembol), dosyalar, uyarılar
├── notalar.json       her partinin notaları (saniye, MIDI perdesi, şiddet), vuruşlar, akorlar: Nota Defteri bunu okur
└── ara/               ara dosyalar (eşlik karışımı, ızgaraya oturtulmuş MIDI)
```

MusicXML'de her melodik parça ayrı bir partidir. Bas partisi Fa anahtarı alır. Akor sembolleri en
üst partinin üstünde yazılır. Notalar on altılık ızgarasına oturtulur (`--triole` ile sekizlik
triole de). Davul yalnız MIDI'de yer alır; MusicXML'e davul portesi henüz yazılmıyor.

## Genişletme

Yeni bir araç üç adımda eklenir. Örnek: [ornekler/yeni_arac.py](ornekler/yeni_arac.py) (pYIN ile tek sesli tanıyıcı).

1. Aşamanın arayüzünü uygulayan bir sınıf yazın (`sesnota/<aşama>/base.py` içindeki `Protocol`):
   ```python
   class BenimTaniyicim:
       def transcribe(self, stem, analysis, progress) -> list[Track]: ...
   ```
2. Ya doğrudan verin: `Pipeline(cfg, transcriber=BenimTaniyicim())`,
3. ya da adla seçilebilir yapın: `registry.BACKENDS["transcriber"]["benim"] = "paket.modul:BenimTaniyicim"`,
   sonra `PipelineConfig(transcriber="benim", transcriber_options={...})`.

| Aşama | Arayüz | Hazır araçlar |
|---|---|---|
| Ayırma | `separate(audio_path, out_dir, progress) -> list[Stem]` | `demucs`, `yok` |
| Nota | `transcribe(stem, analysis, progress) -> list[Track]` | `basic-pitch`, `muscriptor` |
| Davul | `transcribe(stem, analysis, work_dir, progress) -> Track` | `drumscript` |
| Akor | `recognize(audio_path, analysis, progress) -> list[ChordSegment]` | `sablon`, `libretta` |

MusicXML ve PDF adımları tek başına: [ornekler/musicxml_ve_pdf.py](ornekler/musicxml_ve_pdf.py).

## Testler

```bash
pytest                 # hepsi (~15 sn)
pytest -m "not agir"   # model çalıştırmayanlar (~5 sn)
```

Testler, yapay bir şarkının (C–Am–F–G, ezgi, bas, davul) ayrı ayrı sentezlenmiş parçalarıyla
çalışır. Bu parçalar "kusursuz ayırma" yerine geçer: ezgi notaları, bas kökleri ve akorlar
tek tek doğrulanır. Demucs testi, indirme gerektirmeyen eğitilmemiş `demucs_unittest` modelini
kullanır. Bu test entegrasyonu sınar, ayırma kalitesini değil. Web testleri hattı sahte bir
işlevle değiştirir.

## Bilinen sınırlar

- **Otomatik transkripsiyon elle düzeltme ister.** Yoğun miksajda Demucs parçalarında sızıntı olur.
  Basic Pitch armonikleri ayrı nota sanabilir (bas ve vokalde bunlar ayıklanır, "diğer" partisinde
  kalabilir). Ritim nicemlemesi vuruş izleyicinin doğruluğuna bağlıdır.
- **Tempo sabit kabul edilir** (rubato ya da hızlanan kayıtlarda ölçüler kayar). Ölçü, tahmin
  edilmez; varsayılan 4/4, `--olcu` ile değişir. Ton (anahtar işareti) yazılmaz, notalar
  arızalarla yazılır.
- **Akor tanıyıcı** 4 nitelik bilir: majör, minör, 7, m7. Akor her vuruşta değişebilir ama
  çevrimleri (C/E) ayırt etmez.
- **Python 3.12+**: Basic Pitch 0.4 kurulmuyor. Seçenekler: Python 3.11 kullanmak ya da Basic
  Pitch'in ONNX modelini doğrudan çalıştıran bir tanıyıcı yazmak (arayüz aynı).
- Demucs CPU'da yavaştır: 4 dakikalık bir şarkı birkaç dakika sürebilir. NVIDIA GPU varsa
  otomatik kullanılır (`--cihaz cuda`), Apple Silicon için `--cihaz mps`.
