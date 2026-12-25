# Mimari

## Modül şeması

```mermaid
flowchart LR
    subgraph Giris[Giriş katmanı]
        CLI[cli.py<br/>sesnota donustur / sunucu]
        WEB[web/app.py<br/>FastAPI + static/index.html]
        JOBS[web/jobs.py<br/>JobManager — tek işçi]
    end

    subgraph Cekirdek[Çekirdek]
        CFG[config.py<br/>PipelineConfig]
        PIPE[pipeline.py<br/>Pipeline.run]
        REG[registry.py<br/>ad → modül:sınıf]
        PROG[progress.py<br/>ProgressTracker]
        ERR[errors.py<br/>SesNotaError + öneri]
        MOD[models.py<br/>Stem, Track, NoteEvent,<br/>ChordSegment, AnalysisInfo]
        AUD[audio.py<br/>denetim, tempo, vuruş]
    end

    subgraph Araclar[Değiştirilebilir araçlar — her biri bir Protocol uygular]
        SEP[separation/<br/>demucs · yok]
        TR[transcription/<br/>basic-pitch · muscriptor]
        DR[drums/<br/>drumscript]
        CH[chords/<br/>sablon · libretta]
    end

    subgraph Notasyon[notation/]
        MIDI[midi_export.py<br/>pretty_midi]
        XML[musicxml.py<br/>music21: nicemleme, anahtar, akor]
        MS[musescore.py<br/>mscore -o eser.pdf]
    end

    CLI --> CFG --> PIPE
    WEB --> JOBS --> PIPE
    PIPE --> AUD
    PIPE -. adla seçer .-> REG
    REG -.-> SEP & TR & DR & CH
    PIPE --> SEP --> TR
    SEP --> DR
    SEP --> CH
    TR & DR & CH --> MIDI --> XML --> MS
    PIPE --> PROG
    PIPE --> ERR
```

## Veri akışı

| # | Aşama | Girdi | Çıktı | Zorunlu mu | Ağırlık |
|---|---|---|---|---|---|
| 1 | `analiz` | ses dosyası | `AnalysisInfo` (süre, tempo, vuruş zamanları, ölçü) | evet | 4 |
| 2 | `ayirma` | ses dosyası | `list[Stem]`: vocals, drums, bass, other (6s: + guitar, piano) | evet | 40 |
| 3 | `nota` | her melodik `Stem` | `list[Track]`: `NoteEvent(start, end, pitch, velocity)`, saniye | evet | 32 |
| 4 | `davul` | davul `Stem` | `Track(is_drum=True)` (GM davul perdeleri) | hayır | 8 |
| 5 | `akor` | eşlik karışımı (bas + diğer [+ gitar + piyano]) | `list[ChordSegment]` (Harte etiketi: `A:min7`) | hayır | 6 |
| 6 | `notasyon` | partiler + akorlar + vuruşlar | `eser.mid`, `midi/*.mid`, `eser.musicxml` | evet | 6 |
| 7 | `pdf` | `eser.musicxml` | `eser.pdf` | hayır | 4 |

Ağırlıklar genel ilerleme çubuğunun payıdır. Ayırma ile nota tanıma sürenin çoğunu alır.

**Zamanlar.** Bütün araçlar saniyeyle konuşur; ölçü ve vuruş kavramı yalnız notasyonda girer.
`eser.mid` kayıtla birebir hizalıdır, böylece sesle üst üste çalınabilir. MusicXML için notalar
`grid_offset` kadar kaydırılır (−½…+½ vuruş). Böylece bulunan vuruşlar dörtlük ızgarasına oturur.
Ardından music21 `quantizePost` ile on altılığa (isteğe bağlı triole) nicemler.

**Akorlar neden eşlikten?** Vokal ezgisi kromagramda akor dışı notalar getirir. Davul ise
gürültü ekler. Ayırma yapıldıysa akor, bas + diğer (+ gitar + piyano) karışımından aranır; yapılmadıysa
kaydın kendisinden.

## Arayüzler

Her aşamanın arayüzü bir `typing.Protocol`'dür. Kalıtım gerekmez; yöntemi uygulayan her nesne olur.

```python
# separation/base.py
class Separator(Protocol):
    def separate(self, audio_path: Path, out_dir: Path, progress: StageProgress) -> list[Stem]: ...

# transcription/base.py
class Transcriber(Protocol):
    def transcribe(self, stem: Stem, analysis: AnalysisInfo, progress: StageProgress) -> list[Track]: ...

# drums/base.py
class DrumTranscriber(Protocol):
    def transcribe(self, stem: Stem, analysis: AnalysisInfo, work_dir: Path, progress: StageProgress) -> Track: ...

# chords/base.py
class ChordRecognizer(Protocol):
    def recognize(self, audio_path: Path, analysis: AnalysisInfo, progress: StageProgress) -> list[ChordSegment]: ...
```

Araç seçimi iki yoldan yapılır:
- **Adla:** `PipelineConfig(transcriber="muscriptor", transcriber_options={...})` →
  `registry.create(...)`. İçe aktarma tembeldir: kurulu olmayan bir araç yalnız seçilirse
  `MissingDependencyError` verir; bu hata hangi ekin kurulacağını da söyler.
- **Nesneyle:** `Pipeline(config, separator=..., transcriber=...)`. Testler bu yolla sahte
  araç takar.

## Hata tasarımı

```
SesNotaError(message, hint, stage)       → kullanıcıya: ne oldu, ne yapmalı, hangi aşamada
├── InputError                           desteklenmeyen biçim, okunamayan/kısa/uzun dosya
├── MissingDependencyError(package, extra) "Kurmak için: pip install 'sesnota[davul]'"
├── ModelLoadError                       model indirilemedi / yüklenemedi
├── LicenseError                         CC BY-NC ağırlık, onay verilmeden
├── StageError                           araçta beklenmeyen hata (sarmalanmış)
└── MuseScoreError                       bulunamadı, zaman aşımı, çıkış kodu (stderr ipucunda)
```

- **Zorunlu aşama** başarısız olursa iş durur. Araçtan gelen beklenmeyen istisna
  `StageError` olarak sarmalanır; aşama adı eklenir ve özgün istisna `__cause__` içinde kalır.
- **İsteğe bağlı aşama** (davul, akor, PDF) başarısız olursa iş sürer. Neden
  `PipelineResult.warnings` içine yazılır; aynı metin web arayüzünde ve `sonuc.json`'da görünür.
- **Sessiz parça** (−50 dBFS altı) tanıyıcıya gönderilmez; bunun yerine uyarı yazılır.
- Web tarafında beklenmeyen hatanın ayrıntısı sunucu kaydına gider. İstemciye kısa ileti, tür ve
  aşama gider.

## İlerleme tasarımı

`ProgressTracker` aşama ağırlıklarından genel oranı hesaplar ve her değişimde bir `ProgressEvent`
yayar: aşama, ad, aşama içi oran, genel oran, ileti, durum (`running/done/skipped/failed`).

- Oranlar **tekdüzedir**: geri gitmez. Araçların kendi ilerleme bildirimleri düzensiz olsa da
  çubuk geri sıçramaz.
- `StageProgress.sub(i, n)`, bir aşamayı alt parçalara böler. Örneğin nota tanımada her parça
  aşamanın 1/n'idir.
- Demucs'un `callback`'i (segment ofseti / ses uzunluğu, model sırası) ve MuScriptor'ın
  `ProgressEvent`'leri bu yapıya bağlanır. Basic Pitch ilerleme bildirmez; parça başına ilerler.
- Komut satırı olayları metin çubuğuna, web ise iş durumuna yazar. Tarayıcı durumu yaklaşık
  0,8 saniyede bir sorar.

## Bulutta çalışma ve Nota Defteri

- `create_app` ortam değişkenlerinden okur: erişim kodu (`X-Erisim-Kodu`, sabit zamanlı karşılaştırma),
  CORS kökenleri, IP başına saatlik iş sınırı, kuyruk sınırı (429), biten işlerin silinmesi. Ayrıntı:
  README ve [BULUT.md](../BULUT.md).
- `notalar.json` (biçim `sesnota-notalar/1`) istemciye ham sonucu verir: her partinin notaları saniye
  cinsinden (`[başlangıç, bitiş, MIDI, şiddet]`), tempo, vuruşlar ve akorlar. Nicemleme ve yazım
  istemcide yapılır: Nota Defteri kendi ritim ızgarası, ton, trafik (röpriz) ve çalgı yazımıyla
  partisyonu kurar; ayarlar sunucuya yeniden gitmeden değiştirilebilir.
- `Dockerfile` yalnız CPU'lu kalıp üretir (torch CPU tekerleği, ffmpeg, MuseScore 3, önceden indirilmiş
  `htdemucs`). Kalıp, bağlamda `pyproject.toml` yoksa kaynağı GitHub'dan indirir; Hugging Face Space'e
  yalnız `bulut/huggingface/` içindeki iki dosya konur (Docker Space artık ücretli PRO üyelik ister).
- Ücretsiz yol GitHub Codespaces'tir: depo kökündeki `.devcontainer/devcontainer.json` Microsoft'un
  Python 3.11 kalıbını kullanır; `bulut/codespaces/` betikleri yaşam döngüsüne bağlanır:
  `kur.sh` (oluşturulunca bir kez: ffmpeg, CPU torch, sesnota, `htdemucs`), `baslat.sh` (her açılışta:
  `git pull`, bağımlılık parmak izi değiştiyse yeniden kurulum, sunucu), `bekci.sh` (arka planda: 7860
  portunu `gh codespace ports visibility` ile herkese açık tutar, sunucu çökerse yeniden başlatır).
  Durum, Codespace silinene dek kalan `/workspaces/.sesnota`'dadır (erişim kodu, kayıtlar). Kullanıcıya
  dönük her şey git'e girmeyen `BAGLANTI.md`'de: kurulum aşaması, hata kaydı ve Nota Defteri'nin
  okuduğu bağlantı `…/nota-defteri/#sesnota=<adres>&kod=<kod>`; Nota Defteri onu onayla kaydeder.

## Ölçekleme notları

- `JobManager` tek işçi iş parçacığı kullanır. Modeller bir kez yüklenir (`lru_cache`) ve iki iş
  aynı GPU'yu paylaşmaz. Daha fazla eşzamanlılık için bunu bir iş kuyruğuyla (RQ, Celery, Arq)
  ve ayrı işçi süreçleriyle değiştirin; API sözleşmesi (`/api/isler`) aynı kalır.
- İş durumu bellektedir. Sunucu yeniden başlarsa durumlar kaybolur ama dosyalar
  `sesnota-isler/<id>/cikti` altında kalır. Kalıcılık için durum SQLite ya da Redis'e yazılabilir.
- Uzun süren yoklama yerine Server-Sent Events kolayca eklenir: `on_progress` zaten olay akışıdır.
