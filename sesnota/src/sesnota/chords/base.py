from __future__ import annotations

from pathlib import Path
from typing import Protocol

from ..models import AnalysisInfo, ChordSegment
from ..progress import StageProgress


class ChordRecognizer(Protocol):
    """Ses dosyasından zaman damgalı akorlar çıkarır.

    Hat, mümkünse vokal ve davulu çıkarılmış eşlik karışımını (bas + diğer + gitar + piyano)
    verir; bu, akor tanımayı belirgin biçimde iyileştirir.
    """

    def recognize(self, audio_path: Path, analysis: AnalysisInfo, progress: StageProgress) -> list[ChordSegment]: ...
