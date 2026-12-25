"""Spotify Basic Pitch ile nota tanıma (Apache-2.0; model paketin içinde gelir, indirme yok).

Basic Pitch çalgıdan bağımsız, çok sesli bir modeldir. Parçaya göre perde aralığı ve
eşikler ayarlanır (ön ayarlar aşağıda). Model ONNX çalışma zamanıyla çalıştırılır; ONNX
kurulu değilse paketin kendi seçtiği arka uç (TensorFlow / CoreML / TFLite) kullanılır.
"""

from __future__ import annotations

import contextlib
import io
from dataclasses import dataclass, replace
from pathlib import Path

from ..errors import MissingDependencyError, ModelLoadError
from ..models import AnalysisInfo, NoteEvent, Stem, Track
from ..progress import StageProgress


@dataclass(frozen=True)
class StemPreset:
    display: str
    program: int                      # General MIDI çalgısı
    min_hz: float | None = None
    max_hz: float | None = None
    onset_threshold: float = 0.5
    frame_threshold: float = 0.3
    min_note_ms: float = 127.7
    melodia_trick: bool = True
    monophonic: str | None = None     # "loudest" (vokal) | "lowest" (bas) | None (çok sesli)


PRESETS: dict[str, StemPreset] = {
    "vocals": StemPreset("Vokal", program=53, min_hz=80, max_hz=1100, onset_threshold=0.55, frame_threshold=0.35, min_note_ms=90, monophonic="loudest"),
    "bass": StemPreset("Bas", program=33, min_hz=30, max_hz=400, min_note_ms=110, monophonic="lowest"),
    "guitar": StemPreset("Gitar", program=25, min_hz=75, max_hz=1400),
    "piano": StemPreset("Piyano", program=0, min_hz=27, max_hz=4200),
    "other": StemPreset("Diğer (gitar, klavye, synth)", program=0, min_hz=40, max_hz=4200),
    "mix": StemPreset("Kayıt", program=0, min_hz=27, max_hz=4200),
}


GHOST_INTERVALS = (12, 19, 24)  # oktav, on ikili, iki oktav: güçlü harmonikler


def monophonic(notes: list[NoteEvent], keep: str = "loudest", window_s: float = 0.06) -> list[NoteEvent]:
    """Tek sesli parti: aynı anda başlayan notalardan birini tutar (bas: en pes — üstündekiler çoğu kez
    oktav/harmonik hayaletidir; vokal: en güçlü), sonra üst üste binenleri kısaltır. Bas için ayrıca,
    pes bir nota hâlâ çalarken onun harmoniğinde başlayan nota hayalet sayılıp atılır."""
    if keep == "lowest":
        notes = [
            n for n in notes
            if not any(
                m.start < n.start < m.end and n.pitch - m.pitch in GHOST_INTERVALS for m in notes
            )
        ]
    groups: list[list[NoteEvent]] = []
    for n in sorted(notes, key=lambda n: n.start):
        if groups and n.start - groups[-1][0].start <= window_s:
            groups[-1].append(n)
        else:
            groups.append([n])
    pick = (lambda g: min(g, key=lambda n: n.pitch)) if keep == "lowest" else (lambda g: max(g, key=lambda n: n.velocity))
    kept = [pick(g) for g in groups]
    out: list[NoteEvent] = []
    for i, n in enumerate(kept):
        end = min(n.end, kept[i + 1].start) if i + 1 < len(kept) else n.end
        if end - n.start >= 0.03:
            out.append(NoteEvent(n.start, end, n.pitch, n.velocity))
    return out


_SHARED: dict[str, object] = {}  # yüklenen model süreç boyunca paylaşılır (web: her iş yeniden yüklemez)


class BasicPitchTranscriber:
    def __init__(self, presets: dict[str, dict] | None = None):
        # presets: parça adına göre ön ayar değişiklikleri, ör. {"vocals": {"onset_threshold": 0.6}}
        self.presets = dict(PRESETS)
        for name, changes in (presets or {}).items():
            self.presets[name] = replace(self.presets.get(name, PRESETS["other"]), **changes)
        self._model = None

    def _load_model(self):
        if self._model is not None:
            return self._model
        if "model" in _SHARED:
            self._model = _SHARED["model"]
            return self._model
        try:
            import basic_pitch
            from basic_pitch.inference import Model
        except ImportError as exc:
            raise MissingDependencyError("basic-pitch") from exc
        try:
            import onnxruntime  # noqa: F401

            path = basic_pitch.build_icassp_2022_model_path(basic_pitch.FilenameSuffix.onnx)
        except ImportError:
            path = basic_pitch.ICASSP_2022_MODEL_PATH
        try:
            self._model = _SHARED["model"] = Model(path)
        except Exception as exc:
            raise ModelLoadError(
                f"Basic Pitch modeli yüklenemedi ({exc.__class__.__name__}).",
                hint="pip install 'basic-pitch[onnx]' ile ONNX çalışma zamanını kurun.",
            ) from exc
        return self._model

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, progress: StageProgress) -> list[Track]:
        from basic_pitch.inference import predict

        preset = self.presets.get(stem.name, PRESETS["other"])
        progress.update(0.05, f"{preset.display}: model hazırlanıyor")
        model = self._load_model()
        progress.update(0.15, f"{preset.display}: notalar çıkarılıyor")
        with contextlib.redirect_stdout(io.StringIO()):  # basic-pitch "Predicting MIDI…" yazar
            _, _, note_events = predict(
                str(Path(stem.path)),
                model,
                onset_threshold=preset.onset_threshold,
                frame_threshold=preset.frame_threshold,
                minimum_note_length=preset.min_note_ms,
                minimum_frequency=preset.min_hz,
                maximum_frequency=preset.max_hz,
                melodia_trick=preset.melodia_trick,
                midi_tempo=analysis.tempo_bpm,
            )
        notes = [
            NoteEvent(
                start=float(start),
                end=float(end),
                pitch=int(pitch),
                velocity=max(1, min(127, int(round(127 * float(amplitude))))),
            )
            for start, end, pitch, amplitude, _bends in note_events
        ]
        notes.sort(key=lambda n: (n.start, n.pitch))
        if preset.monophonic:
            notes = monophonic(notes, preset.monophonic)
        progress.update(1.0, f"{preset.display}: {len(notes)} nota")
        return [Track(name=preset.display, stem=stem.name, program=preset.program, notes=notes)]
