"""Demucs v4 (Hybrid Transformer Demucs) ile parçalara ayırma.

Modeller (ilk kullanımda Hugging Face'ten iner, ~80 MB / model):
  - ``htdemucs``     4 parça: drums, bass, other, vocals (varsayılan)
  - ``htdemucs_ft``  aynı 4 parça, daha temiz, ~4 kat yavaş
  - ``htdemucs_6s``  + guitar, piano (piyano parçası zayıf, yazarlarının da notu)
  - ``demucs_unittest`` eğitilmemiş, indirme gerektirmeyen test modeli (yalnız sınama için)

Kurumsal / çevrimdışı kurulum: modeller bir klasöre konup ``model_repo`` ile verilebilir.
"""

from __future__ import annotations

import functools
from pathlib import Path

from ..errors import InputError, MissingDependencyError, ModelLoadError
from ..models import Stem
from ..progress import StageProgress


@functools.lru_cache(maxsize=2)
def _load_separator(model: str, device: str | None, repo: str | None, shifts: int, overlap: float):
    """Model bir kez yüklenir; web sunucusunda işler arasında paylaşılır (tek işçi)."""
    try:
        from demucs.api import Separator
    except ImportError as exc:
        raise MissingDependencyError("demucs") from exc
    kwargs: dict = {"model": model, "shifts": shifts, "overlap": overlap}
    if device:
        kwargs["device"] = device
    if repo:
        kwargs["repo"] = Path(repo)
    try:
        return Separator(**kwargs)
    except Exception as exc:
        raise ModelLoadError(
            f"Demucs modeli yüklenemedi: {model} ({exc.__class__.__name__}: {exc})",
            hint="İlk çalıştırmada model Hugging Face'ten (ya da Meta'nın sunucusundan) iner; internet bağlantısını "
            "denetleyin ya da indirilmiş modelleri gösterin (komut satırında --model-klasoru, kütüphanede model_repo).",
        ) from exc


class DemucsSeparator:
    def __init__(
        self,
        model: str = "htdemucs",
        device: str | None = None,
        shifts: int = 1,
        overlap: float = 0.25,
        model_repo: str | None = None,
    ):
        self.model = model
        self.device = device
        self.shifts = shifts
        self.overlap = overlap
        self.model_repo = model_repo

    def separate(self, audio_path: Path, out_dir: Path, progress: StageProgress) -> list[Stem]:
        progress.update(0.0, f"Demucs modeli yükleniyor ({self.model})")
        separator = _load_separator(self.model, self.device, self.model_repo, self.shifts, self.overlap)
        from demucs.api import LoadAudioError, save_audio

        def on_chunk(info: dict) -> None:
            # Demucs her ses diliminin başında ve sonunda çağırır. Torba modellerde (htdemucs_ft)
            # alt model sırası da gelir: ilerleme = (alt model + dilim konumu) / alt model sayısı.
            if info.get("state") != "end":
                return
            models = max(1, int(info.get("models", 1)))
            length = max(1, int(info.get("audio_length", 1)))
            within = min(1.0, (int(info.get("segment_offset", 0)) + 1) / length)
            done = (int(info.get("model_idx_in_bag", 0)) + within) / models
            progress.update(0.05 + 0.85 * done, "Parçalar ayrılıyor")

        separator.update_parameter(callback=on_chunk)
        try:
            _, stems = separator.separate_audio_file(Path(audio_path))
        except LoadAudioError as exc:
            raise InputError(
                "Demucs ses dosyasını okuyamadı.", hint="MP3/M4A için ffmpeg kurulu olmalı."
            ) from exc
        finally:
            separator.update_parameter(callback=None)

        out_dir.mkdir(parents=True, exist_ok=True)
        result: list[Stem] = []
        for i, (name, wav) in enumerate(stems.items()):
            path = out_dir / f"{name}.wav"
            save_audio(wav.cpu(), path, samplerate=separator.samplerate)
            result.append(Stem(name=name, path=path, is_drums=(name == "drums")))
            progress.update(0.9 + 0.1 * (i + 1) / len(stems), f"{name}.wav yazıldı")
        return result
