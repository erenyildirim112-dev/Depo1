"""Örnek: hatta yeni bir araç takmak.

Her aşamanın arayüzü bir ``Protocol``'dür (``sesnota/*/base.py``). Bir sınıf o yöntemi
uygularsa yeterlidir; kalıtım gerekmez. İki yol vardır:

1. Doğrudan nesne vermek (deneme, test, tek seferlik kullanım):
       Pipeline(config, transcriber=TekSesTaniyici())
2. Kalıcı olarak adla seçilebilir yapmak (komut satırı, web, ayar dosyası):
       registry.BACKENDS["transcriber"]["pyin"] = "paketim.modul:TekSesTaniyici"
       PipelineConfig(transcriber="pyin")

Aşağıdaki tanıyıcı librosa'nın pYIN perde izleyicisini kullanır: yalnız tek sesli kayıtlar
(ses, flüt, keman ezgisi) içindir, ek model indirmez.

    python ornekler/yeni_arac.py ezgi.wav
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

from sesnota import Pipeline, PipelineConfig
from sesnota.models import AnalysisInfo, NoteEvent, Stem, Track
from sesnota.progress import StageProgress


class TekSesTaniyici:
    """``transcription.base.Transcriber`` arayüzü: transcribe(stem, analysis, progress) -> list[Track]."""

    def __init__(self, fmin: float = 65.0, fmax: float = 2100.0, min_sure: float = 0.08):
        self.fmin, self.fmax, self.min_sure = fmin, fmax, min_sure

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, progress: StageProgress) -> list[Track]:
        import librosa

        progress.update(0.1, f"{stem.name}: perde izleniyor (pYIN)")
        y, sr = librosa.load(str(stem.path), sr=22050, mono=True)
        f0, voiced, _ = librosa.pyin(y, fmin=self.fmin, fmax=self.fmax, sr=sr)
        times = librosa.times_like(f0, sr=sr)
        midi = np.where(voiced, np.round(librosa.hz_to_midi(np.nan_to_num(f0, nan=1.0))), -1)

        notes, start = [], None
        for i in range(1, len(midi) + 1):
            changed = i == len(midi) or midi[i] != midi[i - 1]
            if changed and midi[i - 1] >= 0 and start is not None and times[i - 1] - times[start] >= self.min_sure:
                notes.append(NoteEvent(float(times[start]), float(times[i - 1]), int(midi[i - 1])))
            if changed:
                start = i
        progress.update(1.0, f"{stem.name}: {len(notes)} nota")
        return [Track(name="Ezgi", stem=stem.name, program=73, notes=notes)]


if __name__ == "__main__":
    cfg = PipelineConfig(separator="yok", drums=None, chords=None, pdf=False)
    result = Pipeline(cfg, transcriber=TekSesTaniyici()).run(Path(sys.argv[1]), Path("pyin-cikti"))
    print({k: str(v) for k, v in result.files.items()})
