from __future__ import annotations

from pathlib import Path

from ..models import Stem
from ..progress import StageProgress


class NoSeparation:
    """Ayırma yapmaz: kaydın tamamını tek bir melodik parça sayar.

    Tek çalgılı kayıtlar (solo piyano, tek ses) için hem daha hızlı hem de
    daha temizdir; ayrıca testlerde Demucs'suz çalışmayı sağlar.
    """

    def separate(self, audio_path: Path, out_dir: Path, progress: StageProgress) -> list[Stem]:
        progress.update(1.0, "Ayırma kapalı: kaydın tamamı kullanılıyor")
        return [Stem(name="mix", path=Path(audio_path))]
