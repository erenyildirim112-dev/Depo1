from __future__ import annotations

from typing import Protocol

from ..models import AnalysisInfo, Stem, Track
from ..progress import StageProgress


class Transcriber(Protocol):
    """Bir parçadan nota olayları çıkarır.

    Liste döner: tek çalgılı tanıyıcılar (Basic Pitch) bir parti, çok enstrümanlı
    tanıyıcılar (MuScriptor) "diğer" parçasından ör. gitar + piyano + synth partileri verir.
    """

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, progress: StageProgress) -> list[Track]: ...
