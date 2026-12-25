"""Testler için yapay şarkı: 4/4, akorlar C Am F G, ezgi, bas, davul. Her parça ayrı dosyaya da
yazılır; böylece "kusursuz ayrılmış" parçalarla hattın geri kalanı Demucs'suz sınanır."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
CHORDS = {"C": [60, 64, 67], "Am": [57, 60, 64], "F": [53, 57, 60], "G": [55, 59, 62]}
PROGRESSION = ["C", "Am", "F", "G"]
MELODY = [[72, 74, 76, 79], [76, 74, 72, 69], [69, 72, 77, 76], [74, 71, 67, 71]]


def _tone(buf: np.ndarray, midi: int, start: float, dur: float, amp: float, harmonics=(1.0, 0.5, 0.25)) -> None:
    i0, i1 = int(start * SR), min(len(buf), int((start + dur) * SR))
    t = np.arange(i1 - i0) / SR
    f = 440.0 * 2 ** ((midi - 69) / 12)
    env = np.minimum(1.0, t / 0.01) * np.exp(-t * 1.5)
    buf[i0:i1] += amp * env * sum(h * np.sin(2 * np.pi * f * (k + 1) * t) for k, h in enumerate(harmonics))


def make_song(directory: Path, bpm: float = 120.0, repeats: int = 2) -> dict[str, Path]:
    """Parçaları (vocals, bass, other, drums) ve karışımı (mix) WAV olarak yazar."""
    beat = 60.0 / bpm
    bars = len(PROGRESSION) * repeats
    n = int(SR * beat * 4 * bars) + SR // 2
    stems = {name: np.zeros(n) for name in ("vocals", "bass", "other", "drums")}
    rng = np.random.default_rng(7)
    for b in range(bars):
        name = PROGRESSION[b % len(PROGRESSION)]
        s = b * 4 * beat
        for p in CHORDS[name]:
            _tone(stems["other"], p, s, 4 * beat, 0.12)
        root = CHORDS[name][0] - 12
        _tone(stems["bass"], root, s, 2 * beat * 0.95, 0.3, (1.0, 0.3))
        _tone(stems["bass"], root, s + 2 * beat, 2 * beat * 0.95, 0.3, (1.0, 0.3))
        for k, p in enumerate(MELODY[b % len(MELODY)]):
            _tone(stems["vocals"], p, s + k * beat, beat * 0.9, 0.25)
        d = stems["drums"]
        for k in range(8):  # hi-hat sekizlik
            i0, m = int((s + k * beat / 2) * SR), int(0.03 * SR)
            d[i0 : i0 + m] += 0.08 * rng.standard_normal(m) * np.exp(-np.arange(m) / (0.008 * SR))
        for k in (0, 2):  # kick
            i0, m = int((s + k * beat) * SR), int(0.15 * SR)
            t = np.arange(m) / SR
            d[i0 : i0 + m] += 0.6 * np.sin(2 * np.pi * (50 + 80 * np.exp(-t * 30)) * t) * np.exp(-t * 20)
        for k in (1, 3):  # snare
            i0, m = int((s + k * beat) * SR), int(0.12 * SR)
            d[i0 : i0 + m] += 0.25 * rng.standard_normal(m) * np.exp(-np.arange(m) / (0.03 * SR))
    stems["mix"] = sum(stems.values())
    peak = np.abs(stems["mix"]).max()
    directory.mkdir(parents=True, exist_ok=True)
    paths = {}
    for name, y in stems.items():
        paths[name] = directory / f"{name}.wav"
        sf.write(str(paths[name]), np.stack([y, y], 1).astype("float32") * (0.9 / peak), SR)
    return paths


def expected_chords(repeats: int = 2) -> list[str]:
    return PROGRESSION * repeats
