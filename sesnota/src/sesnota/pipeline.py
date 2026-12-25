"""Hat: aşamaları sırayla çalıştırır, ilerlemeyi bildirir, hataları yönetir.

Zorunlu aşamalar (analiz, ayırma, nota tanıma, notasyon) başarısız olursa iş durur ve
hatanın oluştuğu aşamayı taşıyan bir ``SesNotaError`` yükselir. İsteğe bağlı aşamalar
(davul, akor, PDF) başarısız olursa iş sürer; neden ``PipelineResult.warnings``'e yazılır.

Her aşamanın aracı ``registry`` üzerinden adla seçilir ya da (test, deneme, yeni araç)
doğrudan nesne olarak verilir: ``Pipeline(config, transcriber=BenimTaniyicim())``.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any, TypeVar

from . import registry
from .audio import analyze, rms_dbfs, validate_input
from .chords import chord_symbol
from .config import PipelineConfig
from .errors import SesNotaError, StageError
from .models import AnalysisInfo, ChordSegment, PipelineResult, Stem, Track
from .notation.midi_export import shift_tracks, tracks_to_midi
from .notation.musescore import musicxml_to_pdf
from .notation.musicxml import build_score, write_musicxml
from .progress import ProgressCallback, ProgressTracker, Stage

log = logging.getLogger("sesnota")
T = TypeVar("T")

STAGES = (
    Stage("analiz", "Ses analizi", 4),
    Stage("ayirma", "Parçalara ayırma", 40),
    Stage("nota", "Nota tanıma", 32),
    Stage("davul", "Davul", 8),
    Stage("akor", "Akor tanıma", 6),
    Stage("notasyon", "MIDI ve MusicXML", 6),
    Stage("pdf", "PDF (MuseScore)", 4),
)
LABELS = {s.key: s.label for s in STAGES}
SILENCE_DBFS = -50.0
ACCOMPANIMENT = ("bass", "other", "guitar", "piano")


class Pipeline:
    def __init__(self, config: PipelineConfig | None = None, *, separator=None, transcriber=None, drums=None, chords=None):
        self.config = config or PipelineConfig()
        self._injected = {"separator": separator, "transcriber": transcriber, "drums": drums, "chords": chords}

    # -- araç seçimi -------------------------------------------------------
    def _backend(self, kind: str, name: str, options: dict[str, Any]):
        injected = self._injected.get(kind)
        return injected if injected is not None else registry.create(kind, name, **options)

    # -- hata yönetimi -----------------------------------------------------
    @staticmethod
    def _required(stage: str, fn: Callable[[], T]) -> T:
        try:
            return fn()
        except SesNotaError as exc:
            exc.stage = exc.stage or stage
            raise
        except Exception as exc:
            log.exception("%s aşamasında beklenmeyen hata", stage)
            raise StageError(f"{LABELS[stage]}: beklenmeyen hata ({exc.__class__.__name__}: {exc})", stage=stage) from exc

    @staticmethod
    def _optional(stage: str, warnings: list[str], fn: Callable[[], T]) -> T | None:
        try:
            return fn()
        except Exception as exc:
            if isinstance(exc, SesNotaError):
                text = exc.message + (f" {exc.hint}" if exc.hint else "")
            else:
                log.exception("%s aşamasında beklenmeyen hata", stage)
                text = f"{exc.__class__.__name__}: {exc}"
            warnings.append(f"{LABELS[stage]} atlandı: {text}")
            return None

    # -- çalıştırma --------------------------------------------------------
    def run(self, audio_path: Path, out_dir: Path, on_progress: ProgressCallback | None = None) -> PipelineResult:
        cfg = self.config
        audio_path, out_dir = Path(audio_path).resolve(), Path(out_dir).resolve()
        out_dir.mkdir(parents=True, exist_ok=True)
        work_dir = out_dir / "ara"
        tracker = ProgressTracker(STAGES, on_progress)
        warnings: list[str] = []
        files: dict[str, Path] = {}

        # 1. Analiz
        sp = tracker.begin("analiz", "Dosya denetleniyor")
        self._required("analiz", lambda: validate_input(audio_path, cfg.max_duration_s))
        analysis: AnalysisInfo = self._required("analiz", lambda: analyze(audio_path))
        analysis.time_signature = cfg.time_signature
        sp.finish("done", f"♩ = {analysis.tempo_bpm:.0f}, {analysis.duration:.0f} sn")

        # 2. Parçalara ayırma
        sp = tracker.begin("ayirma")
        separator = self._required("ayirma", lambda: self._backend("separator", cfg.separator, cfg.separator_options))
        stems: list[Stem] = self._required("ayirma", lambda: separator.separate(audio_path, out_dir / "parcalar", sp))
        for s in stems:
            if out_dir in s.path.parents:
                files[f"parca:{s.name}"] = s.path
        unseparated = [s.path for s in stems] == [audio_path]  # "yok": kayıt tek parça olarak sürer
        sp.finish("skipped" if unseparated else "done", "ayırma kapalı" if unseparated else ", ".join(s.name for s in stems))

        # 3. Nota tanıma (melodik parçalar)
        sp = tracker.begin("nota")
        transcriber = self._required("nota", lambda: self._backend("transcriber", cfg.transcriber, cfg.transcriber_options))
        melodic = [s for s in stems if not s.is_drums]
        tracks: list[Track] = []
        for i, stem in enumerate(melodic):
            sub = sp.sub(i, len(melodic))
            if _is_silent(stem.path):
                warnings.append(f"'{stem.name}' parçası neredeyse sessiz; nota aranmadı.")
                sub.update(1.0, f"{stem.name}: sessiz")
                continue
            tracks += self._required("nota", lambda: transcriber.transcribe(stem, analysis, sub))
        sp.finish("done", f"{sum(len(t.notes) for t in tracks)} nota")

        # 4. Davul (isteğe bağlı)
        drum_stems = [s for s in stems if s.is_drums]
        if cfg.drums and drum_stems and not _is_silent(drum_stems[0].path):
            sp = tracker.begin("davul")
            track = self._optional(
                "davul",
                warnings,
                lambda: self._backend("drums", cfg.drums, cfg.drums_options).transcribe(drum_stems[0], analysis, work_dir, sp),
            )
            if track is not None:
                tracks.append(track)
            sp.finish("done" if track else "failed", f"{len(track.notes)} vuruş" if track else "yazılamadı")
        else:
            tracker.skip("davul", "kapalı" if not cfg.drums else "davul parçası yok")

        if not any(t.notes for t in tracks):
            raise SesNotaError(
                "Kayıtta nota bulunamadı.", hint="Kayıt çok sessiz ya da gürültülü olabilir.", stage="nota"
            )

        # 5. Akor (isteğe bağlı)
        chords: list[ChordSegment] = []
        if cfg.chords:
            sp = tracker.begin("akor")
            found = self._optional(
                "akor",
                warnings,
                lambda: self._backend("chords", cfg.chords, cfg.chords_options).recognize(
                    _accompaniment(stems, audio_path, work_dir), analysis, sp
                ),
            )
            chords = found or []
            sp.finish("done" if found is not None else "failed", f"{len(chords)} bölüm")
        else:
            tracker.skip("akor", "kapalı")

        # 6. MIDI + MusicXML
        sp = tracker.begin("notasyon", "MIDI yazılıyor")

        def notation() -> None:
            ts = analysis.time_signature
            for track in tracks:
                if track.notes:
                    files[f"midi:{_slug(track.stem)}-{_slug(track.name)}"] = tracks_to_midi(
                        [track], analysis.tempo_bpm, out_dir / "midi" / f"{_slug(track.stem)}-{_slug(track.name)}.mid", ts
                    )
            files["midi"] = tracks_to_midi(tracks, analysis.tempo_bpm, out_dir / "eser.mid", ts)
            sp.update(0.3, "MusicXML hazırlanıyor (nicemleme, ölçüler, akorlar)")
            # Notasyon için ilk vuruş dörtlük ızgarasına oturtulur; MIDI ise kayıtla hizalı kalır.
            melodic_tracks = [t for t in tracks if not t.is_drum and t.notes]
            if not melodic_tracks:
                warnings.append("Melodik nota yok; MusicXML yazılmadı (davul yalnız MIDI'de).")
                return
            grid_midi = tracks_to_midi(
                shift_tracks(melodic_tracks, analysis.grid_offset), analysis.tempo_bpm, work_dir / "notasyon.mid", ts
            )
            score = build_score(
                grid_midi, chords, analysis.tempo_bpm, cfg.title or audio_path.stem, analysis.grid_offset,
                parts_meta=[(t.name, t.program) for t in melodic_tracks], triplets=cfg.triplets,
            )
            files["musicxml"] = write_musicxml(score, out_dir / "eser.musicxml")

        self._required("notasyon", notation)
        sp.finish("done", "eser.musicxml, eser.mid")

        # 7. PDF (isteğe bağlı)
        if cfg.pdf and "musicxml" in files:
            sp = tracker.begin("pdf", "MuseScore çalışıyor")
            pdf = self._optional(
                "pdf", warnings, lambda: musicxml_to_pdf(files["musicxml"], out_dir / "eser.pdf", cfg.musescore_path)
            )
            if pdf is not None:
                files["pdf"] = pdf
            sp.finish("done" if pdf else "failed", "eser.pdf" if pdf else "üretilemedi")
        else:
            tracker.skip("pdf", "kapalı")

        result = PipelineResult(out_dir, analysis, stems, tracks, chords, files, warnings)
        files["notalar"] = write_notes(result, out_dir / "notalar.json")
        files["ozet"] = write_summary(result, out_dir / "sonuc.json")
        return result


def _is_silent(path: Path) -> bool:
    try:
        return rms_dbfs(path) < SILENCE_DBFS
    except Exception:  # okunamayan biçim (ör. MP3 girdi): sessiz sayma, tanıyıcı karar versin
        return False


def _accompaniment(stems: list[Stem], audio_path: Path, work_dir: Path) -> Path:
    """Akor için vokal ve davulsuz eşlik karışımı; ayırma yoksa kaydın kendisi."""
    parts = [s for s in stems if s.name in ACCOMPANIMENT]
    if not parts:
        return audio_path
    import numpy as np
    import soundfile as sf

    mix, sr = None, None
    for s in parts:
        data, sr = sf.read(str(s.path), dtype="float32", always_2d=True)
        mix = data if mix is None else mix[: len(data)] + data[: len(mix)]
    work_dir.mkdir(parents=True, exist_ok=True)
    out = work_dir / "eslik.wav"
    sf.write(str(out), np.clip(mix, -1, 1), sr)
    return out


def _slug(text: str) -> str:
    table = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    return re.sub(r"[^a-z0-9]+", "-", text.translate(table).lower()).strip("-") or "parti"


NOTES_FORMAT = "sesnota-notalar/1"


def write_notes(result: PipelineResult, path: Path) -> Path:
    """Nota yazan istemciler (Nota Defteri) için ham sonuç: her partinin notaları saniye cinsinden,
    kayıtla hizalı ([başlangıç, bitiş, MIDI perdesi, şiddet 1–127]); tempo, vuruşlar ve akorlar.
    Nicemleme ve yazım istemciye kalır; böylece istemci kendi nota motorunu (ton, trafik…) kullanır."""
    a = result.analysis
    data = {
        "bicim": NOTES_FORMAT,
        "tempo_bpm": a.tempo_bpm,
        "olcu": a.time_signature,
        "sure_sn": round(a.duration, 3),
        "vuruslar": [round(t, 3) for t in a.beat_times],
        "partiler": [
            {
                "ad": t.name,
                "parca": t.stem,
                "program": t.program,
                "davul": t.is_drum,
                "notalar": [[round(n.start, 3), round(n.end, 3), n.pitch, n.velocity] for n in t.notes],
            }
            for t in result.tracks
            if t.notes
        ],
        "akorlar": [
            {"bas": round(c.start, 3), "son": round(c.end, 3), "etiket": c.label, "sembol": chord_symbol(c.label)}
            for c in result.chords
            if chord_symbol(c.label)
        ],
        "uyarilar": result.warnings,
    }
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


def write_summary(result: PipelineResult, path: Path) -> Path:
    data = {
        "tempo_bpm": result.analysis.tempo_bpm,
        "sure_sn": round(result.analysis.duration, 2),
        "olcu": result.analysis.time_signature,
        "izgara_kaymasi_sn": round(result.analysis.grid_offset, 3),
        "parcalar": [s.name for s in result.stems],
        "partiler": [
            {"ad": t.name, "parca": t.stem, "program": t.program, "davul": t.is_drum, "nota_sayisi": len(t.notes)}
            for t in result.tracks
        ],
        "akorlar": [
            {"bas": round(c.start, 3), "son": round(c.end, 3), "etiket": c.label, "sembol": chord_symbol(c.label)}
            for c in result.chords
        ],
        "dosyalar": {k: str(v.relative_to(result.out_dir)) for k, v in result.files.items() if result.out_dir in v.parents},
        "uyarilar": result.warnings,
    }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return path
