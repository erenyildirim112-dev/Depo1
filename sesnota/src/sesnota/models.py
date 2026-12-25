"""Aşamalar arasında taşınan veri. Araçlara özgü nesneler (torch tensörü, PrettyMIDI…) bu sınırı geçmez;
böylece bir aşamanın aracı değişince diğerleri etkilenmez."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class AnalysisInfo:
    duration: float                 # saniye
    tempo_bpm: float
    beat_times: list[float]         # saniye; akor ve nota ızgarası buna hizalanır
    sample_rate: int
    time_signature: str = "4/4"     # varsayım (ayardan); ölçü vuruşu henüz bulunmuyor

    @property
    def beat_period(self) -> float:
        return 60.0 / self.tempo_bpm

    @property
    def grid_offset(self) -> float:
        """Vuruşları dörtlük ızgarasına oturtmak için bütün zamanlara eklenecek en kısa kayma
        (−½ … +½ vuruş). Notasyonda kullanılır; MIDI kayıtla hizalı kalır."""
        if not self.beat_times:
            return 0.0
        phase = self.beat_times[0] % self.beat_period
        return -phase if phase <= self.beat_period / 2 else self.beat_period - phase


@dataclass
class Stem:
    name: str          # Demucs adı: vocals, drums, bass, other, guitar, piano (ayırma yoksa: mix)
    path: Path
    is_drums: bool = False


@dataclass
class NoteEvent:
    start: float       # saniye
    end: float
    pitch: int         # MIDI perdesi (davulda GM perküsyon numarası)
    velocity: int = 90


@dataclass
class Track:
    name: str          # parti adı, ör. "Vokal"
    stem: str          # kaynağı olan parça
    program: int       # General MIDI çalgı numarası (0–127)
    is_drum: bool = False
    notes: list[NoteEvent] = field(default_factory=list)


@dataclass
class ChordSegment:
    start: float
    end: float
    label: str         # Harte biçimi: "C:maj", "A:min7", "N" (akor yok)
    confidence: float = 0.0


@dataclass
class PipelineResult:
    out_dir: Path
    analysis: AnalysisInfo
    stems: list[Stem]
    tracks: list[Track]
    chords: list[ChordSegment]
    files: dict[str, Path]           # "musicxml", "midi", "pdf", "parca:vocals", "midi:vocals", …
    warnings: list[str] = field(default_factory=list)
