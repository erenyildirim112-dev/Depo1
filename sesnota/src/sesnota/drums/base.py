from __future__ import annotations

from pathlib import Path
from typing import Protocol

from ..models import AnalysisInfo, Stem, Track
from ..progress import StageProgress


class DrumTranscriber(Protocol):
    """Ayrılmış davul parçasından GM perküsyon notaları (kick 36, snare 38, hi-hat 42…) çıkarır.
    Araç kendi ara dosyalarını ``work_dir`` içine yazabilir."""

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, work_dir: Path, progress: StageProgress) -> Track: ...
