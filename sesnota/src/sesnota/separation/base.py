from __future__ import annotations

from pathlib import Path
from typing import Protocol

from ..models import Stem
from ..progress import StageProgress


class Separator(Protocol):
    """Bir karışımı parçalara ayırır ve her parçayı ``out_dir`` içine WAV olarak yazar."""

    def separate(self, audio_path: Path, out_dir: Path, progress: StageProgress) -> list[Stem]: ...
