"""libretta (MIT) akor modülü bağdaştırıcısı.

``libretta.chords.guess_chords_per_beat`` her vuruşu kroma şablonlarıyla (maj, min, dim, aug,
7, m7, maj7) eşler; yumuşatma ve "akor yok" sınıfı yoktur. Burada ardışık aynı akorlar
birleştirilir ve etiketler Harte biçimine çevrilir. Kurulum: ``pip install 'sesnota[akor-libretta]'``.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from . import NOTE_NAMES
from ..errors import MissingDependencyError
from ..models import AnalysisInfo, ChordSegment
from ..progress import StageProgress

# libretta nitelik adları → Harte
_QUALITY = {"maj": "maj", "min": "min", "dim": "dim", "aug": "aug", "7": "7", "m7": "min7", "maj7": "maj7"}
_SHARP_TO_NAME = {"C#": "C#", "D#": "Eb", "F#": "F#", "G#": "Ab", "A#": "Bb"}


def to_harte(name: str) -> str:
    """"A#m7" → "Bb:min7", "Cmaj" → "C:maj"; tanınmazsa "N"."""
    root = name[:2] if len(name) > 1 and name[1] == "#" else name[:1]
    quality = _QUALITY.get(name[len(root):])
    root = _SHARP_TO_NAME.get(root, root)
    if quality is None or root not in NOTE_NAMES:
        return "N"
    return f"{root}:{quality}"


class LibrettaChordRecognizer:
    def recognize(self, audio_path: Path, analysis: AnalysisInfo, progress: StageProgress) -> list[ChordSegment]:
        try:
            from libretta.chords import guess_chords_per_beat
        except ImportError as exc:
            raise MissingDependencyError("libretta", "akor-libretta") from exc
        import librosa

        progress.update(0.1, "libretta: ses yükleniyor")
        y, sr = librosa.load(str(audio_path), sr=22050, mono=True)
        beats = np.asarray(analysis.beat_times, dtype=float)
        if beats.size == 0:
            beats = np.arange(0.0, len(y) / sr, analysis.beat_period)
        raw = guess_chords_per_beat(y, sr, beats)
        progress.update(0.9, "libretta: akorlar birleştiriliyor")

        duration = len(y) / sr
        segments: list[ChordSegment] = []
        for i, item in enumerate(raw):
            start = float(item["time"])
            end = float(raw[i + 1]["time"]) if i + 1 < len(raw) else duration
            label = to_harte(item["chord"])
            if segments and segments[-1].label == label:
                segments[-1].end = end
            else:
                segments.append(ChordSegment(start, end, label, float(item.get("conf", 0.0))))
        progress.update(1.0, f"{len(segments)} akor")
        return segments
